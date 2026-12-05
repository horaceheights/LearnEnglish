"""The middle option for the Neo demo: a fast text model thinks, a separate voice speaks.

Gemini Live is cheap but stiff; an ElevenLabs agent is lively but costs about four times as much.
Here the call is assembled from parts: this process hears when the learner stops talking, a fast
Gemini text model listens to that recording and writes Neo's reply, and a text-to-speech voice
(Azure, or ElevenLabs Flash for comparison) says it. Local evaluation only; keys never leave this process.
"""
from __future__ import annotations

import asyncio
import base64
import io
import math
import os
import re
import time
import wave
from array import array
from collections import deque
from xml.sax.saxutils import escape

import httpx

import courses
import neo_common as neo

MODEL = os.getenv("NEO_DEMO_HYBRID_MODEL", "gemini-3.6-flash")
AZURE_VOICE = os.getenv("NEO_DEMO_AZURE_VOICE", "en-US-AndrewMultilingualNeural")
ELEVEN_MODEL = os.getenv("NEO_DEMO_HYBRID_ELEVEN_MODEL", "eleven_flash_v2_5")
SILENCE_SECONDS = 0.7   # a beginner pauses inside a sentence
EARLY_SECONDS = 0.3     # start thinking this soon; throw it away if they go on talking
BYTES_PER_SECOND = 32000  # 16 kHz, 16-bit, mono

RULES = """HOW THIS CALL WORKS (this replaces the photo-changing lines above):
- You get a recording of what the learner just said and a note saying which photo is on their screen.
- To change the photo, write the marker [NEXT] inside your reply at the moment the screen should change. Before the marker: only your praise and the repeated answer for the photo on screen. After the marker: a few lively words for the new photo and ONE question about the next photo in the list. Never skip a photo and never go back. Never write [NEXT] in a turn in which you ask a question about the photo that is still on screen.
- Never say a photo number ("photo two", "photo 4") and never "first", "second" or "last photo". Announce a new photo with a few lively words, different each time: "Look at this one!", "Okay, a new photo!", "Another one!", "Mira esta."
- On every photo whose list names an action, ask BOTH questions, one per turn: first who it is (Who is he? Who are they?), then what they are doing. Skip one only if the learner already said it.
- Help comes in steps, one step per turn, never two in the same turn. Step 1, an unfinished sentence: only "Yes, they are...?". Step 2, still stuck: say in Spanish what the question means and give only the BEGINNING of the answer ("Empieza con: They are..."). Step 3, still stuck: give the whole answer and ask them to repeat it.
- LANGUAGE MARKS: wrap EVERY stretch of Spanish, even one word, in <es> and </es>, and keep English outside: "<es>Te pregunto: ¿qué está haciendo él? Empieza con:</es> He is... What is he doing?" English words quoted inside a Spanish sentence stay outside the marks: "<es>Hoy practicaste:</es> She is writing <es>y</es> They are running." The voice needs the marks to pronounce each language correctly.
- THE LEARNER IS A TRUE BEGINNER. They know ONLY the words and sentences in the unit list. Your questions use only those (Who is he? What is she doing?). Everything else you say in English is new to them: classroom phrases ("Look at this one!", "A new photo!", "Now you", "Say it with me", "One more time", "Are you ready?") and any comment of your own. Use ONLY these classroom phrases, exactly: "Look at this one!", "Look at this photo.", "A new photo!", "Another one!", "Now you!", "Say it with me:", "One more time!", "Try again!". Their Spanish is added for you the first times, so do not translate them yourself. If a comment needs words outside the unit, make it in Spanish instead. Praise words (Yes! Right! Perfect!) need no translation.
- Family words are also true for adults: if the list says adults and the learner says grandparents, parents, a mother and a father or a family, that is a TRUE answer. Praise it and add the lesson word ("Right! They are the grandparents. They are also adults."). Never answer it with "Almost".
- After the last photo there is no [NEXT]: give the Spanish closing, end with "{goodbye}" and then write the marker [END], which hangs up the call.
- Your words are read aloud by a voice. Write them as lively speech: short sentences, exclamation marks where you are glad, no lists, no emoji, no brackets other than [NEXT] and [END].

Answer in exactly this shape, two lines and nothing else:
HEARD: the learner's exact words in the language they used, or (unclear) if you cannot make them out; when it is (unclear), ask them kindly to say it once more and never praise
SAY: what you say out loud"""


def instructions(variables: dict, deck: list[dict], course: str = "en") -> str:
    config = courses.COURSES[course]
    base = "\n".join(line for line in neo.PHOTO_RULES.splitlines() if not line.startswith("- The ONLY way to change")) + "\n"
    template = neo.PROMPT.replace(neo.NO_PICTURES_RULE + "\n", "") + "\n\n" + base + RULES
    prompt = courses.rewritten(template, course)  # the other courses get the same rules in their own languages
    phrases = ", ".join(f'"{phrase}!"' for phrase in config["glossary"])
    prompt = re.sub(r"Use ONLY these classroom phrases, exactly: .*?(?= Their )",
                    lambda _: "Use ONLY these classroom phrases, exactly: " + phrases + ".", prompt)
    prompt = prompt.replace("{goodbye}", config["goodbye"]) + "\n" + neo.photo_rules(deck)[len(neo.PHOTO_RULES):]
    for name, value in variables.items():
        prompt = prompt.replace("{{" + name + "}}", str(value))
    return prompt


def wav(pcm: bytes) -> bytes:
    out = io.BytesIO()
    with wave.open(out, "wb") as file:
        file.setnchannels(1)
        file.setsampwidth(2)
        file.setframerate(16000)
        file.writeframes(pcm)
    return out.getvalue()


def loudness(pcm: bytes) -> float:
    samples = array("h")
    samples.frombytes(pcm[:len(pcm) // 2 * 2])
    return math.sqrt(sum(sample * sample for sample in samples) / len(samples)) if samples else 0.0


async def think(client: httpx.AsyncClient, system: str, history: list[dict], pcm: bytes, note: str) -> tuple[str, str]:
    """One call that both hears the learner and writes Neo's reply."""
    turn = {"role": "user", "parts": [{"inlineData": {"mimeType": "audio/wav", "data": base64.b64encode(wav(pcm)).decode()}},
                                      {"text": note}]}
    answer = await client.post(
        f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent",
        headers={"x-goog-api-key": os.environ["GEMINI_API_KEY"]},
        json={"systemInstruction": {"parts": [{"text": system}]}, "contents": history + [turn],
              "generationConfig": {"temperature": 0.9, "maxOutputTokens": 400, "thinkingConfig": {"thinkingBudget": 0}}})
    if answer.status_code != 200:
        raise RuntimeError(f"Gemini text model answered {answer.status_code}: {answer.text[:200]}")
    parts = (answer.json().get("candidates") or [{}])[0].get("content", {}).get("parts") or []
    text = "".join(part.get("text", "") for part in parts)
    heard = re.search(r"HEARD:\s*(.*)", text)
    say = re.search(r"SAY:\s*(.*)", text, re.S)
    return (heard.group(1).strip() if heard else "(unclear)"), (say.group(1).strip() if say else text.strip())


def gloss(reply: str, used: dict, glossary: dict) -> str:
    """Put the help language after a classroom phrase the first two times it is used in a call.

    The model sometimes adds its own translation ("Un nuevo foto"); the glossary's wording replaces it.
    """
    for phrase, helped in glossary.items():
        found = re.search(r"((?:Okay, |Now, |And )?[¡]?" + re.escape(phrase) + r"[^.!?:<\[]*[.!?:]+)(\s*<es>[^<]{0,40}</es>)?", reply, re.I)
        if not found:
            continue
        used[phrase] = used.get(phrase, 0) + 1
        own = f" <es>{helped}</es>" if used[phrase] <= 2 else ""
        reply = reply[:found.end(1)] + own + reply[found.end():]
    return reply


def pieces(text: str) -> list[tuple[str, str]]:
    """Split Neo's words into stretches of the taught language and of the help language (inside <es>...</es>)."""
    parts = []
    for index, chunk in enumerate(re.split(r"<es>(.*?)</es>", text, flags=re.S)):
        chunk = re.sub(r"</?es>", " ", chunk).strip()
        if chunk:
            parts.append(("help" if index % 2 else "target", chunk))
    return parts


def plain(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"</?es>|\[END\]", " ", text)).strip()


async def azure_speech(client: httpx.AsyncClient, text: str, course: str = "en"):
    config = courses.COURSES[course]
    region = os.environ["AZURE_SPEECH_REGION"]
    voice = AZURE_VOICE if course == "en" else config["azure_voice"]

    def marked(kind: str, chunk: str) -> str:
        # Each stretch is told its language: unmarked, the voice reads the other language with its own sounds.
        words, locale = escape(chunk), config[kind][2]
        if locale.startswith("es"):
            # Alone between two sentences, Spanish "y" (and) was read as the letter's name, "i griega".
            words = re.sub(r"(?<!\w)[yY](?!\w)", "<sub alias='i'>y</sub>", words)
        return f"<lang xml:lang='{locale}'>{words}</lang>" if kind == "help" or course != "en" else words

    body = " ".join(marked(kind, chunk) for kind, chunk in pieces(text))
    ssml = f"<speak version='1.0' xml:lang='{config['target'][2]}'><voice name='{voice}'>{body}</voice></speak>"
    async with client.stream("POST", f"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1", content=ssml.encode(),
                             headers={"Ocp-Apim-Subscription-Key": os.environ["AZURE_SPEECH_KEY"],
                                      "Content-Type": "application/ssml+xml", "User-Agent": "neo-demo",
                                      "X-Microsoft-OutputFormat": "raw-16khz-16bit-mono-pcm"}) as answer:
        if answer.status_code != 200:
            raise RuntimeError(f"Azure voice answered {answer.status_code}")
        async for chunk in answer.aiter_bytes():
            yield chunk


async def eleven_speech(client: httpx.AsyncClient, text: str, course: str = "en"):
    config = courses.COURSES[course]
    voice = os.getenv("NEO_DEMO_VOICE_ID") or neo.voices()[0]["id"]
    # One request per language: told which language it is, the model stops guessing from the first words.
    for kind, chunk in pieces(text):
        language = config[kind][1]
        async with client.stream("POST", f"{neo.ELEVENLABS_API}/v1/text-to-speech/{voice}/stream", params={"output_format": "pcm_16000"},
                                 headers={"xi-api-key": os.getenv("ELEVENLABS_API_KEY") or neo.elevenlabs_key()},
                                 json={"text": "i" if language == "es" and chunk.strip().lower() == "y" else chunk,
                                       "model_id": ELEVEN_MODEL, "language_code": language}) as answer:
            if answer.status_code != 200:
                raise RuntimeError(f"ElevenLabs voice answered {answer.status_code}")
            async for sound in answer.aiter_bytes():
                yield sound


SPEECH = {"azure": azure_speech, "eleven": eleven_speech}


async def call(receive, send, variables: dict, deck: list[dict], voice: str = "azure", stats: dict | None = None,
               course: str = "en"):
    """receive() yields the page's messages; send(dict) answers in the ElevenLabs shape."""
    config = courses.COURSES[course]
    system, history, shown = instructions(variables, deck, course), [], 0
    stats = stats if stats is not None else {}
    stats.update(characters=0, turns=0, voice_seconds=0.0)
    quiet_until = 0.0  # Neo's own voice must not be taken for the learner's
    glossed: dict = {}

    async with httpx.AsyncClient(timeout=40) as client:
        async def say(text: str):
            """Speak one stretch of text; return when its sound has been sent."""
            nonlocal quiet_until
            rest, started = b"", time.monotonic()
            async for chunk in SPEECH[voice](client, text, course):
                if not stats.get("first_sound"):
                    stats["first_sound"] = time.monotonic()
                data = rest + chunk
                rest = data[len(data) // 2 * 2:]
                data = data[:len(data) // 2 * 2]
                if data:
                    quiet_until = max(quiet_until, time.monotonic()) + len(data) / BYTES_PER_SECOND
                    await send({"type": "audio", "audio_event": {"audio_base_64": base64.b64encode(data).decode()}})
            stats["characters"] += len(plain(text))
            stats["voice_seconds"] += time.monotonic() - started

        async def speak(reply: str):
            nonlocal shown
            ended = "[END]" in reply
            reply = gloss(reply.replace("[END]", " "), glossed, config["glossary"])
            before, marker, after = reply.partition("[NEXT]")
            before, after = before.strip(), after.replace("[NEXT]", " ").strip()
            if before:
                await say(before)
            if marker and shown < len(deck) - 1:
                shown += 1
                await send({"type": "photo_goto", "index": shown})
            if after:
                await say(after)
            await send({"type": "agent_response", "agent_response_event": {"agent_response": plain(" ".join(filter(None, [before, after])))}})
            if ended:  # the page hangs up once this sound has been heard
                await send({"type": "hangup"})

        await send({"type": "conversation_initiation_metadata", "conversation_initiation_metadata_event": {
            "agent_output_audio_format": "pcm_16000", "user_input_audio_format": "pcm_16000"}})
        await speak(config["opening"])
        history.append({"role": "model", "parts": [{"text": "HEARD: (call start)\nSAY: " + config["opening"]}]})

        recent, words, talking, silence, floor = deque(maxlen=5), bytearray(), False, 0.0, 300.0
        early = None
        # The microphone keeps arriving while Neo thinks and speaks; stamp each piece so old sound is dropped.
        arrived: asyncio.Queue = asyncio.Queue()

        async def listen():
            try:
                while True:
                    message = await receive()
                    if message.get("user_audio_chunk"):
                        arrived.put_nowait((time.monotonic(), base64.b64decode(message["user_audio_chunk"])))
            except BaseException as error:  # the page left: end the call loop too
                arrived.put_nowait((0.0, error))

        listener = asyncio.ensure_future(listen())
        while True:
            at, pcm = await arrived.get()
            if isinstance(pcm, BaseException):
                raise pcm
            if at < quiet_until + 0.5:
                recent.clear()
                continue
            level, seconds = loudness(pcm), len(pcm) / BYTES_PER_SECOND
            limit = max(500.0, floor * 3.5)
            if not talking:
                if level > limit:
                    talking, silence = True, 0.0
                    words = bytearray(b"".join(recent) + pcm)
                else:
                    floor = floor * 0.95 + level * 0.05
                    recent.append(pcm)
                continue
            words += pcm
            if level > limit * 0.6:
                silence = 0.0
                if early:  # they went on talking: the early guess is thrown away
                    early.cancel()
                    early = None
            else:
                silence += seconds
            note = (f"(Photo on screen now: {shown + 1} of {len(deck)}. "
                    f"{'It is the last photo.' if shown == len(deck) - 1 else ''} The recording is the learner's answer.)")
            long_enough = len(words) >= (silence + 0.25) * BYTES_PER_SECOND
            if silence >= EARLY_SECONDS and not early and long_enough:
                # Start thinking before the pause is long enough to be sure; saves about half a second.
                early = asyncio.ensure_future(think(client, system, history, bytes(words), note))
            if silence < SILENCE_SECONDS and len(words) < 20 * BYTES_PER_SECOND:
                continue
            talking, stopped_at = False, at - silence
            recent.clear()
            if not long_enough:
                continue  # a click or a cough, not speech
            stats["first_sound"] = 0
            job, early = early or asyncio.ensure_future(think(client, system, history, bytes(words), note)), None
            heard, reply = await job
            await send({"type": "user_transcript", "user_transcription_event": {"user_transcript": heard}})
            history.append({"role": "user", "parts": [{"text": f"{note} The learner said: {heard}"}]})
            history.append({"role": "model", "parts": [{"text": "HEARD: " + heard + chr(10) + "SAY: " + reply}]})
            await speak(reply)
            stats["turns"] += 1
            stats.setdefault("delays", []).append(round((stats.get("first_sound") or time.monotonic()) - stopped_at, 2))
