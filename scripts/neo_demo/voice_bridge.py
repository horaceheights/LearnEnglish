"""Cheaper voices for the Neo demo: Gemini Live and OpenAI Realtime behind the page's own protocol.

The demo page talks to an ElevenLabs agent over a WebSocket. Each bridge here speaks that same
small protocol to the page and the provider's protocol upstream, so the same face (Simli, 16 kHz
audio) can be compared with three voices. Local evaluation only; keys never leave this process.
"""
from __future__ import annotations

import asyncio
import base64
import json
import math
import os
from array import array

import websockets

import re

import courses
import hybrid_voice
import neo_common as neo

GEMINI_MODEL = os.getenv("NEO_DEMO_GEMINI_MODEL", "gemini-3.8-live")
GEMINI_VOICE = os.getenv("NEO_DEMO_GEMINI_VOICE", "Puck")
OPENAI_MODEL = os.getenv("NEO_DEMO_OPENAI_MODEL", "gpt-realtime-2.1-mini")
OPENAI_VOICE = os.getenv("NEO_DEMO_OPENAI_VOICE", "cedar")
OPENAI_TRANSCRIBE = os.getenv("NEO_DEMO_OPENAI_TRANSCRIBE", "gpt-4o-mini-transcribe")
ENGINES = {
    "gemini": {"name": f"Gemini Live ({GEMINI_MODEL})", "key": "GEMINI_API_KEY"},
    # The middle option: a fast text model writes the reply and a separate voice says it.
    "hybrid": {"name": "Hybrid: Gemini 3.8 Flash brain + Azure voice", "key": "AZURE_SPEECH_KEY"},
    # The same with the earlier brain, which answers about a second sooner.
    "hybridquick": {"name": "Quick hybrid: Gemini 3.6 Flash brain + Azure voice", "key": "AZURE_SPEECH_KEY"},
    "hybridhd": {"name": "Quick hybrid, expressive: HD voice", "key": "AZURE_SPEECH_KEY"},
    "hybridduo": {"name": "Quick hybrid, expressive + native voice for the help language", "key": "AZURE_SPEECH_KEY"},
}


class Resampler:
    """Streaming linear resampling of 16-bit mono PCM; keeps its place between chunks."""

    def __init__(self, source: int, target: int):
        self.step, self.position, self.last, self.rest = source / target, 0.0, 0, b""

    def feed(self, pcm: bytes) -> bytes:
        data = self.rest + pcm
        self.rest = data[len(data) // 2 * 2:]
        samples = array("h")
        samples.frombytes(data[:len(data) // 2 * 2])
        count, position, out = len(samples), self.position, array("h")
        if not count:
            return b""
        while position < count - 1:
            index = math.floor(position)
            before = self.last if index < 0 else samples[index]
            out.append(int(before + (samples[index + 1] - before) * (position - index)))
            position += self.step
        self.position, self.last = position - count, samples[-1]
        return out.tobytes()


def instructions(variables: dict, photos: str = "") -> str:
    prompt = neo.PROMPT
    if photos:
        prompt = prompt.replace(neo.NO_PICTURES_RULE + "\n", "") + "\n\n" + photos
    for name, value in variables.items():
        prompt = prompt.replace("{{" + name + "}}", str(value))
    first = neo.FIRST_MESSAGE.replace("{{unit_title}}", str(variables.get("unit_title", "your unit")))
    if photos:  # the photo call for Unit 1 opens in the learner's language, as on every voice
        first = courses.spoken(courses.COURSES["en"]["opening"])
    return prompt + "\n\n" + neo.VOICE_STYLE + f'\n\nStart the call yourself by saying exactly: "{first}"'


def course_instructions(variables: dict, deck: list, course: str) -> str:
    """Gemini Live's rules for a course other than English: rewritten once in that course's languages."""
    config = courses.COURSES[course]
    body, on_screen = neo.photo_tool_rules(deck).rsplit("\n", 1)
    template = neo.PROMPT.replace(neo.NO_PICTURES_RULE + "\n", "") + "\n\n" + body + "\n\n" + neo.VOICE_STYLE
    prompt = courses.rewritten(template, course, needed=("{{unit_content}}", "next_photo"))
    prompt = prompt.replace("<es>", "").replace("</es>", "")  # this voice would read the marks aloud
    for name, value in variables.items():
        prompt = prompt.replace("{{" + name + "}}", str(value))
    return prompt + "\n" + on_screen + f'\n\nStart the call yourself by saying exactly: "{courses.spoken(config["opening"])}"'


def audio_event(pcm16k: bytes) -> dict:
    return {"type": "audio", "audio_event": {"audio_base_64": base64.b64encode(pcm16k).decode()}}


READY = {"type": "conversation_initiation_metadata", "conversation_initiation_metadata_event": {
    "agent_output_audio_format": "pcm_16000", "user_input_audio_format": "pcm_16000"}}


NEXT_PHOTO_TOOL = {"functionDeclarations": [{
    "name": "next_photo",
    "description": "Show the learner the next lesson photo. Returns what the new photo shows, or says that there are no more photos.",
}]}


async def gemini(receive, send, variables: dict, photos: str = "", deck: list | None = None, course: str = "en"):
    """receive() yields the page's messages; send(dict) answers in the ElevenLabs shape."""
    url = ("wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta."
           "GenerativeService.BidiGenerateContent?key=" + os.environ["GEMINI_API_KEY"])
    if course != "en" and deck:
        system = await asyncio.to_thread(course_instructions, variables, deck, course)
    else:
        system = instructions(variables, neo.photo_tool_rules(deck) if deck else photos)
    goodbye = re.sub(r"\W", "", courses.COURSES[course]["goodbye"]).lower()
    async with websockets.connect(url, max_size=None) as upstream:
        await upstream.send(json.dumps({"setup": {
            "model": "models/" + GEMINI_MODEL,
            "generationConfig": {"responseModalities": ["AUDIO"], "speechConfig": {
                "voiceConfig": {"prebuiltVoiceConfig": {"voiceName": GEMINI_VOICE}}}},
            # With photos, Neo changes the screen through a function and learns each photo only then.
            "systemInstruction": {"parts": [{"text": system}]},
            "inputAudioTranscription": {}, "outputAudioTranscription": {},
            # A beginner pauses inside a sentence; wait a little longer before deciding the turn is over.
            "realtimeInputConfig": {"automaticActivityDetection": {"endOfSpeechSensitivity": "END_SENSITIVITY_LOW", "silenceDurationMs": 700}},
            **({"tools": [NEXT_PHOTO_TOOL]} if deck else {}),
        }}))
        first = json.loads(await upstream.recv())
        if "setupComplete" not in first:
            raise RuntimeError("Gemini Live refused the setup: " + json.dumps(first)[:300])
        await send(READY)
        await upstream.send(json.dumps({"realtimeInput": {"text": "The call has started. Greet the learner now."}}))
        down = Resampler(24000, 16000)

        async def to_page():
            heard, said, shown, answered = "", "", 0, False
            async for raw in upstream:
                message = json.loads(raw)
                for call in (message.get("toolCall") or {}).get("functionCalls") or []:
                    if deck and not answered:
                        # One photo per answer: a second call in a row would skip a photo the learner never saw.
                        result = {"photo_on_screen": f"{shown + 1} of {len(deck)}", "shows": deck[shown]["shows"],
                                  "note": "The photo did not change: the learner has not answered your last question yet. If you have already asked a question, say nothing more and wait for the answer; otherwise ask ONE question about this photo, without saying its answer."}
                    elif deck and shown < len(deck) - 1:
                        shown, answered = shown + 1, False
                        await send({"type": "photo_goto", "index": shown})
                        result = {"photo_on_screen": f"{shown + 1} of {len(deck)}", "shows": deck[shown]["shows"]}
                    else:
                        result = {"result": "There are no more photos. Finish the call now as the Ending section says."}
                    await upstream.send(json.dumps({"toolResponse": {"functionResponses": [
                        {"id": call.get("id"), "name": call.get("name"), "response": result}]}}))
                content = message.get("serverContent") or {}
                if (content.get("inputTranscription") or {}).get("text"):
                    heard += content["inputTranscription"]["text"]
                    answered = True
                parts = (content.get("modelTurn") or {}).get("parts") or []
                if parts and heard.strip():
                    await send({"type": "user_transcript", "user_transcription_event": {"user_transcript": heard.strip()}})
                    heard = ""
                for part in parts:
                    data = (part.get("inlineData") or {}).get("data")
                    if data:
                        await send(audio_event(down.feed(base64.b64decode(data))))
                if (content.get("outputTranscription") or {}).get("text"):
                    said += content["outputTranscription"]["text"]
                    if "?" in content["outputTranscription"]["text"]:
                        answered = False  # he just asked something: the photo stays until the learner answers
                    if photos and not deck:  # the page moves the photo as soon as Neo names the next one
                        await send({"type": "agent_partial", "text": said})
                if content.get("interrupted"):
                    await send({"type": "interruption"})
                if (content.get("turnComplete") or content.get("interrupted")) and said.strip():
                    await send({"type": "agent_response", "agent_response_event": {"agent_response": said.strip()}})
                    if deck and shown >= len(deck) - 1 and content.get("turnComplete") and goodbye in re.sub(r"\W", "", said).lower():
                        await send({"type": "hangup"})  # this voice cannot hang up by itself
                    said = ""

        async def to_provider():
            while True:
                message = await receive()
                if message.get("user_audio_chunk"):
                    await upstream.send(json.dumps({"realtimeInput": {"audio": {
                        "data": message["user_audio_chunk"], "mimeType": "audio/pcm;rate=16000"}}}))

        await first_done(to_page(), to_provider())


async def openai(receive, send, variables: dict, photos: str = ""):
    url = "wss://api.openai.com/v1/realtime?model=" + OPENAI_MODEL
    headers = {"Authorization": "Bearer " + os.environ["OPENAI_API_KEY"]}
    async with websockets.connect(url, additional_headers=headers, max_size=None) as upstream:
        pcm = {"type": "audio/pcm", "rate": 24000}
        await upstream.send(json.dumps({"type": "session.update", "session": {
            "type": "realtime", "instructions": instructions(variables, photos), "output_modalities": ["audio"],
            "audio": {"input": {"format": pcm, "transcription": {"model": OPENAI_TRANSCRIBE, "language": "en"},
                                "turn_detection": {"type": "server_vad", "silence_duration_ms": 700}},
                      "output": {"format": pcm, "voice": OPENAI_VOICE}},
        }}))
        await send(READY)
        await upstream.send(json.dumps({"type": "response.create"}))
        down, up = Resampler(24000, 16000), Resampler(16000, 24000)

        async def to_page():
            said = ""
            async for raw in upstream:
                event = json.loads(raw)
                kind = event.get("type", "")
                if kind == "response.output_audio.delta":
                    await send(audio_event(down.feed(base64.b64decode(event["delta"]))))
                elif kind == "response.output_audio_transcript.delta":
                    said += event.get("delta", "")
                    if photos:  # the page moves the photo as soon as Neo names the next one
                        await send({"type": "agent_partial", "text": said})
                elif kind == "response.created":
                    said = ""
                elif kind == "response.output_audio_transcript.done":
                    await send({"type": "agent_response", "agent_response_event": {"agent_response": event.get("transcript", "")}})
                elif kind == "conversation.item.input_audio_transcription.completed":
                    await send({"type": "user_transcript", "user_transcription_event": {"user_transcript": event.get("transcript", "")}})
                elif kind == "input_audio_buffer.speech_started":
                    await send({"type": "interruption"})
                elif kind == "error":
                    await send({"type": "client_error", "message": json.dumps(event.get("error"))[:300]})

        async def to_provider():
            while True:
                message = await receive()
                if message.get("user_audio_chunk"):
                    audio = up.feed(base64.b64decode(message["user_audio_chunk"]))
                    await upstream.send(json.dumps({"type": "input_audio_buffer.append",
                                                    "audio": base64.b64encode(audio).decode()}))

        await first_done(to_page(), to_provider())


async def first_done(*jobs):
    """Run both directions until either side ends, then stop the other."""
    tasks = [asyncio.ensure_future(job) for job in jobs]
    try:
        done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        for task in done:
            task.result()
    finally:
        for task in tasks:
            task.cancel()


# The OpenAI bridge below is not offered for now: it was never tested with a paid account.
async def hybrid_azure(receive, send, variables: dict, photos: str = "", deck: list | None = None, course: str = "en"):
    await hybrid_voice.call(receive, send, variables, deck or [], "azure", course=course)


async def hybrid_quick(receive, send, variables: dict, photos: str = "", deck: list | None = None, course: str = "en"):
    await hybrid_voice.call(receive, send, variables, deck or [], "azure", course=course, model=hybrid_voice.QUICK_MODEL)


def hybrid_with(voice: str):
    async def run(receive, send, variables: dict, photos: str = "", deck: list | None = None, course: str = "en"):
        await hybrid_voice.call(receive, send, variables, deck or [], voice, course=course, model=hybrid_voice.QUICK_MODEL)
    return run


BRIDGES = {"gemini": gemini, "hybrid": hybrid_azure, "hybridquick": hybrid_quick,
           "hybridhd": hybrid_with("azurehd"), "hybridduo": hybrid_with("azureduo")}
