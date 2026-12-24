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
import json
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

MODEL = os.getenv("NEO_DEMO_HYBRID_MODEL", "gemini-3.8-flash")  # the ElevenLabs agent's brain too
THINKING = os.getenv("NEO_DEMO_HYBRID_THINKING", "low")          # 3.8 Flash thinks at "low" at least
AZURE_VOICE = os.getenv("NEO_DEMO_AZURE_VOICE", "en-US-AndrewMultilingualNeural")
QUICK_MODEL = os.getenv("NEO_DEMO_QUICK_MODEL", "gemini-3.6-flash")  # answers about a second sooner than 3.8 Flash
SILENCE_SECONDS = 0.7   # a beginner pauses inside a sentence
SHORT_SPEECH_SECONDS = 1.0  # less sound than this is a word or two: "Il...", "Elle est..."
SHORT_SILENCE_SECONDS = 1.3  # after so little, wait longer: they are usually still looking for the next word
EARLY_SECONDS = 0.3     # start thinking this soon; throw it away if they go on talking
HEDGE_SECONDS = 2.2     # no word from the model after this long: ask once more alongside
UNFINISHED_SECONDS = 1.5  # Neo himself found the sentence unfinished ("Yes, she is...?"): give them this much longer
RESUME_SECONDS = 0.2    # this much new sound while Neo is still thinking means the learner was not done
BYTES_PER_SECOND = 32000  # 16 kHz, 16-bit, mono

RULES = """HOW THIS CALL WORKS (this replaces the photo-changing lines above):
- You get a recording of what the learner just said and a note saying which photo is on their screen.
- To change the photo, write the marker [NEXT] inside your reply at the moment the screen should change. Before the marker: only your praise and the repeated answer for the photo on screen. After the marker: a few lively words for the new photo and ONE question about the next photo in the list. Never skip a photo and never go back. Never write [NEXT] in a turn in which you ask a question about the photo that is still on screen.
- Announce a new photo with a few lively words, different each time: "Look at this one!", "Okay, a new photo!", "Another one!", "Mira esta."
- LANGUAGE MARKS: wrap EVERY stretch of Spanish, even one word, in <es> and </es>, and keep English outside: "<es>Te pregunto: ¿qué está haciendo él? Empieza con:</es> He is... What is he doing?" English words quoted inside a Spanish sentence stay outside the marks: "<es>Hoy practicaste:</es> She is writing <es>y</es> They are running." The voice needs the marks to pronounce each language correctly.
- The Spanish meaning of your classroom phrases is added to your words automatically the first times: never add it yourself (this replaces the rule above that tells you to say it).
- After the last photo there is no [NEXT]: give the Spanish closing, end with "{goodbye}" and then write the marker [END], which hangs up the call.
- Your words are read aloud by a voice. Write them as lively speech: short sentences, exclamation marks where you are glad, no lists, no emoji, no brackets other than [NEXT] and [END].

Answer in exactly this shape, two lines and nothing else:
HEARD: the learner's exact words in the language they used, slips included (never tidy them up), or (unclear) if you cannot make them out; when it is (unclear), ask them kindly to say it once more and never praise
SAY: what you say out loud"""


def instructions(variables: dict, deck: list[dict], course: str = "en") -> str:
    config = courses.COURSES[course]
    base = "\n".join(line for line in neo.PHOTO_RULES.splitlines() if not line.startswith("- The ONLY way to change")) + "\n"
    template = neo.PROMPT.replace(neo.NO_PICTURES_RULE + "\n", "") + "\n\n" + base + neo.VOICE_STYLE + "\n\n" + RULES
    prompt = courses.rewritten(template, course)  # the other courses get the same rules in their own languages
    phrases = ", ".join(f'"{phrase}!"' for phrase in config["glossary"])
    if course != "en":  # English keeps the shared list word for word, so every voice gets the same rules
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


NOT_WRITTEN = "(heard, not written down)"
MARKUP = re.compile(r"</?(?!es>)[a-zA-Z][^<>]{0,20}>|[*]+")


def said(text: str) -> tuple[str, str]:
    """What the model heard and what Neo says, from its answer so far.

    Now and then the model skips the two-line shape and writes only Neo's words. It did hear the learner,
    so that is not "(unclear)": the words are the reply, and what it heard is simply not written down.
    """
    text = MARKUP.sub("", text)  # bold or emphasis marks around a corrected word would be read aloud
    heard = re.search(r"HEARD:[ \t]*(.*)", text)
    say = re.search(r"SAY:\s*(.*)", text, re.S)
    if say:
        reply = say.group(1)
    else:  # still writing the HEARD line, or no shape at all
        reply = "" if "HEARD:".startswith(text.lstrip()[:6]) else text.lstrip()
    if heard:
        words = heard.group(1).strip()
        return (NOT_WRITTEN if words == "(see your reply)" else words or "(unclear)"), reply
    return (NOT_WRITTEN if reply.strip() else "(unclear)"), reply


def opening_words(text: str, barriers: list[str]) -> str | None:
    """The first finished sentences of a reply that is still being written, or None while there are none yet.

    They are spoken at once, so they stop before anything the rest of the call still has to handle as a whole:
    a photo change, the end of the call, the help language or a classroom phrase that gets its translation.
    """
    reply, taken = said(text)[1], 0
    for sentence in re.finditer(r"[^.!?]*[.!?]+(?=\s)", reply):
        if any(mark in sentence.group(0).lower() for mark in barriers):
            return reply[:taken]
        taken = sentence.end()
        if taken >= 15:
            return reply[:taken]
    return None


class Thought:
    """One call that both hears the learner and writes Neo's reply; its first words are ready before the rest.

    Now and then the model takes five to ten seconds to start. If nothing has come after HEDGE_SECONDS the
    same request is sent once more, and whichever starts writing first is the reply.
    """

    def __init__(self, client: httpx.AsyncClient, system: str, history: list[dict], pcm: bytes, note: str, barriers: list[str],
                 model: str = MODEL):
        self.first = asyncio.get_running_loop().create_future()  # (heard, the words to speak at once; may be empty)
        self.winner = None
        self.task = asyncio.ensure_future(self.write(client, system, history, pcm, note, barriers, model))

    def cancel(self):
        self.task.cancel()

    async def write(self, client, system, history, pcm, note, barriers, model) -> tuple[str, str]:
        turn = {"role": "user", "parts": [{"inlineData": {"mimeType": "audio/wav", "data": base64.b64encode(wav(pcm)).decode()}},
                                          {"text": note}]}
        body = {"systemInstruction": {"parts": [{"text": system}]}, "contents": history + [turn], "generationConfig": generation(model)}
        tries = [asyncio.ensure_future(self.attempt(client, body, barriers, model, 0))]
        try:
            await asyncio.wait(tries, timeout=HEDGE_SECONDS)
            if self.winner is None and not tries[0].done():
                tries.append(asyncio.ensure_future(self.attempt(client, body, barriers, model, 1)))
            results = await asyncio.gather(*tries, return_exceptions=True)
        finally:
            for attempt in tries:
                attempt.cancel()
            if not self.first.done():
                self.first.set_result(("(unclear)", ""))
        texts = [result for result in results if isinstance(result, str)]
        if not texts:
            raise next(result for result in results if isinstance(result, BaseException))
        heard, reply = said(texts[0])
        return heard, (reply.strip() or texts[0].strip())

    async def attempt(self, client, body, barriers, model, number) -> str | None:
        """One request; None when the other one started writing first."""
        text = ""
        async with client.stream(
                "POST", f"https://generativelanguage.googleapis.com/v1beta/models/{model}:streamGenerateContent?alt=sse",
                headers={"x-goog-api-key": os.environ["GEMINI_API_KEY"]}, json=body) as answer:
            if answer.status_code != 200:
                problem = (await answer.aread()).decode(errors="replace")
                raise RuntimeError(f"Gemini text model answered {answer.status_code}: {problem[:200]}")
            async for line in answer.aiter_lines():
                if not line.startswith("data:"):
                    continue
                parts = (json.loads(line[5:]).get("candidates") or [{}])[0].get("content", {}).get("parts") or []
                more = "".join(part.get("text", "") for part in parts)
                if more and self.winner is None:
                    self.winner = number
                if self.winner != number and self.winner is not None:
                    return None
                text += more
                if not self.first.done():
                    opening = opening_words(text, barriers)
                    if opening is not None:
                        self.first.set_result((said(text)[0], opening))
        if not self.first.done():
            self.first.set_result((said(text)[0], ""))
        return text if self.winner in (None, number) else None


def generation(model: str) -> dict:
    """3.8 Flash always thinks ("low" at least) and its limit counts the thinking; the earlier model can skip it."""
    if model.startswith("gemini-3.8"):
        return {"temperature": 0.9, "maxOutputTokens": 2000, "thinkingConfig": {"thinkingLevel": THINKING}}
    return {"temperature": 0.9, "maxOutputTokens": 400, "thinkingConfig": {"thinkingBudget": 0}}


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


# The newer "HD" voices carry feeling from the words themselves and take a style on English text.
HD_VOICES = {"en-US": "en-US-Andrew:DragonHDLatestNeural", "de-DE": "de-DE-Florian:DragonHDLatestNeural",
             "fr-FR": "fr-FR-Remy:DragonHDLatestNeural"}
HD_SETTINGS = " parameters='temperature=1.0;enhancePronunciation=true'"
NATIVE_VOICES = {"es-MX": "es-MX-JorgeMultilingualNeural", "en-US": "en-US-Andrew:DragonHDLatestNeural"}
# Each voice came with its own silence before and after, so a change of voice paused about 0.4 s: twice a normal
# pause between sentences. With these edges the change takes about as long as a full stop.
VOICE_EDGES = "<mstts:silence type='Leading-exact' value='60ms'/><mstts:silence type='Tailing-exact' value='60ms'/>"
# Measured against Andrew HD: Jorge was about 3 dB louder and lower in pitch.
NATIVE_LEVEL = ("-30%", "+8%")


def speech_markup(text: str, course: str, mode: str = "azure") -> str:
    """The SSML for one stretch of Neo's words.

    azure: one multilingual voice, as before. azurehd: the HD version of the course voice, excited on glad English.
    azureduo: like azurehd, but every stretch of the other language is spoken by a native voice of that language,
    because one voice kept its own accent on short phrases of the other language ("Mira esta.").
    """
    config = courses.COURSES[course]
    target, helper = config["target"][2], config["help"][2]
    voice = AZURE_VOICE if course == "en" else config["azure_voice"]
    settings = ""
    if mode != "azure" and target in HD_VOICES:
        voice, settings = HD_VOICES[target], HD_SETTINGS

    def words(chunk: str, locale: str) -> str:
        out = escape(chunk)
        if locale.startswith("es"):
            # Alone between two sentences, Spanish "y" (and) was read as the letter's name, "i griega".
            out = re.sub(r"(?<!\w)[yY](?!\w)", "<sub alias='i'>y</sub>", out)
        return out

    def glad(chunk: str, locale: str, inner: str) -> str:
        # Styles exist for English on the HD voices only; a glad sentence gets the lively one.
        if settings and locale == "en-US" and "!" in chunk:
            return f"<mstts:express-as style='excited'>{inner}</mstts:express-as>"
        return inner

    parts, stretches = [], pieces(text)
    for index, (kind, chunk) in enumerate(stretches):
        locale = helper if kind == "help" else target
        inner = words(chunk, locale)
        tagged = f"<lang xml:lang='{locale}'>{inner}</lang>" if kind == "help" or course != "en" else inner
        other = NATIVE_VOICES.get(locale) if mode == "azureduo" and locale != target else None
        # "He is studying <es>y</es> They are talking": a joining word between two quoted phrases stays with
        # the main voice; handing one word to the other voice and back sounded chopped.
        if other and 0 < index < len(stretches) - 1 and len(chunk.split()) == 1 and len(chunk) <= 3:
            other = None
        if other:
            extra = HD_SETTINGS if "DragonHD" in other else ""
            if "DragonHD" not in other:  # the plain voices take a level and pitch; this one was louder and deeper
                inner = f"<prosody volume='{NATIVE_LEVEL[0]}' pitch='{NATIVE_LEVEL[1]}'>{inner}</prosody>"
            parts.append(f"<voice name='{other}'{extra}>{VOICE_EDGES}{glad(chunk, locale, f'<lang xml:lang={chr(39)}{locale}{chr(39)}>{inner}</lang>')}</voice>")
        else:
            edges = VOICE_EDGES if mode == "azureduo" else ""
            parts.append(f"<voice name='{voice}'{settings}>{edges}{glad(chunk, locale, tagged)}</voice>")
    # Neighbouring stretches of the same voice share one voice element, so they are spoken as one flow.
    body = " ".join(parts)
    body = re.sub(r"</voice> <voice name='([^']+)'([^>]*)>(?:<mstts:silence[^>]*/>)*", lambda m: " " if body_prev(body, m) == (m.group(1), m.group(2)) else m.group(0), body)
    return f"<speak version='1.0' xmlns:mstts='https://www.w3.org/2001/mstts' xml:lang='{target}'>{body}</speak>"


def body_prev(body: str, match) -> tuple[str, str]:
    """The voice element that is open just before this match."""
    opened = re.findall(r"<voice name='([^']+)'([^>]*)>", body[:match.start()])
    return opened[-1] if opened else ("", "")


def azure_voice(mode: str):
    async def speak(client: httpx.AsyncClient, text: str, course: str = "en"):
        region = os.environ["AZURE_SPEECH_REGION"]
        async with client.stream("POST", f"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1",
                                 content=speech_markup(text, course, mode).encode(),
                                 headers={"Ocp-Apim-Subscription-Key": os.environ["AZURE_SPEECH_KEY"],
                                          "Content-Type": "application/ssml+xml", "User-Agent": "neo-demo",
                                          "X-Microsoft-OutputFormat": "raw-16khz-16bit-mono-pcm"}) as answer:
            if answer.status_code != 200:
                raise RuntimeError(f"Azure voice answered {answer.status_code}")
            async for chunk in answer.aiter_bytes():
                yield chunk
    return speak


azure_speech = azure_voice("azure")
SPEECH = {"azure": azure_speech, "azurehd": azure_voice("azurehd"), "azureduo": azure_voice("azureduo")}


async def call(receive, send, variables: dict, deck: list[dict], voice: str = "azure", stats: dict | None = None,
               course: str = "en", model: str = MODEL):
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

        async def speak(reply: str, already: str = ""):
            """Speak a reply; `already` is its opening, spoken while the rest was still being written."""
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
            await send({"type": "agent_response", "agent_response_event": {"agent_response": plain(" ".join(filter(None, [already.strip(), before, after])))}})
            if ended:  # the page hangs up once this sound has been heard
                await send({"type": "hangup"})

        await send({"type": "conversation_initiation_metadata", "conversation_initiation_metadata_event": {
            "agent_output_audio_format": "pcm_16000", "user_input_audio_format": "pcm_16000"}})
        await speak(config["opening"])
        history.append({"role": "model", "parts": [{"text": "HEARD: (call start)\nSAY: " + config["opening"]}]})

        barriers = ["[next]", "[end]", "<es>", "</es>"] + [phrase.lower() for phrase in config["glossary"]]
        recent, words, talking, silence, floor, voiced = deque(maxlen=5), bytearray(), False, 0.0, 300.0, 0.0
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
                    talking, silence, voiced = True, 0.0, seconds
                    words = bytearray(b"".join(recent) + pcm)
                else:
                    floor = floor * 0.95 + level * 0.05
                    recent.append(pcm)
                continue
            words += pcm
            if level > limit * 0.6:
                silence = 0.0
                voiced += seconds
                if early:  # they went on talking: the early guess is thrown away
                    early.cancel()
                    early = None
            else:
                silence += seconds
            note = (f"(Photo on screen now: {shown + 1} of {len(deck)}. "
                    f"{'It is the last photo.' if shown == len(deck) - 1 else ''} The recording is the learner's answer. "
                    f"Answer in the two lines HEARD: and SAY:.)")
            long_enough = len(words) >= (silence + 0.25) * BYTES_PER_SECOND
            if silence >= EARLY_SECONDS and not early and long_enough:
                # Start thinking before the pause is long enough to be sure; saves about half a second.
                early = Thought(client, system, history, bytes(words), note, barriers, model)
            patience = SILENCE_SECONDS if voiced >= SHORT_SPEECH_SECONDS else SHORT_SILENCE_SECONDS
            if silence < patience and len(words) < 20 * BYTES_PER_SECOND:
                continue
            talking, stopped_at = False, at - silence
            recent.clear()
            if not long_enough:
                continue  # a click or a cough, not speech
            stats["first_sound"] = 0
            job, early = early or Thought(client, system, history, bytes(words), note, barriers, model), None
            # A beginner who stopped after "Sie ist..." often carries on while Neo is still thinking. Until Neo
            # has made a sound, that is the same answer: the reply is dropped and Neo keeps listening.
            gap, loud, until = bytearray(), 0.0, None
            while loud < RESUME_SECONDS:
                if job.first.done() and until is None:
                    # "Yes, she is...?" is Neo's reply to half a sentence; before saying it, wait a little more.
                    unfinished = "..." in job.first.result()[1] or "…" in job.first.result()[1]
                    until = time.monotonic() + (UNFINISHED_SECONDS if unfinished else 0.0)
                if until is not None and time.monotonic() >= until:
                    break
                waiting = asyncio.ensure_future(arrived.get())
                await asyncio.wait([waiting] + ([] if job.first.done() else [job.first]), return_when=asyncio.FIRST_COMPLETED,
                                   timeout=None if until is None else max(0.0, until - time.monotonic()))
                if not waiting.done():
                    waiting.cancel()
                    continue
                at, more = waiting.result()
                if isinstance(more, BaseException):
                    raise more
                gap += more
                loud = loud + len(more) / BYTES_PER_SECOND if loudness(more) > limit else 0.0
            if loud >= RESUME_SECONDS:
                job.cancel()
                words += gap
                talking, silence, voiced = True, 0.0, voiced + loud
                continue
            heard, opening = await job.first
            if opening.strip():  # the first words go out now; the rest is still being written
                await send({"type": "user_transcript", "user_transcription_event": {"user_transcript": heard}})
                await say(opening.strip())
            heard, reply = await job.task
            if not opening.strip():
                await send({"type": "user_transcript", "user_transcription_event": {"user_transcript": heard}})
            if not reply.startswith(opening):
                opening = ""
            if heard == NOT_WRITTEN:  # keep the placeholder out of the history, or the model would copy it
                history.append({"role": "user", "parts": [{"text": f"{note} The learner answered; you replied to it."}]})
                history.append({"role": "model", "parts": [{"text": "HEARD: (see your reply)" + chr(10) + "SAY: " + reply}]})
            else:
                history.append({"role": "user", "parts": [{"text": f"{note} The learner said: {heard}"}]})
                history.append({"role": "model", "parts": [{"text": "HEARD: " + heard + chr(10) + "SAY: " + reply}]})
            await speak(reply[len(opening):], opening)
            stats["turns"] += 1
            stats.setdefault("delays", []).append(round((stats.get("first_sound") or time.monotonic()) - stopped_at, 2))
