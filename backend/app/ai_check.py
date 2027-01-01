"""Send one tiny paid request to each postpaid connection (well under a cent in total).

Run from backend/: python -m app.ai_check
It ignores the switches, so every connection can be proven before any learner uses it. It prints
timings and setting names only, never a key.
"""
from __future__ import annotations

import asyncio
import base64
import io
import time
import wave
from pathlib import Path

from dotenv import load_dotenv
from fastapi import HTTPException
from PIL import Image, ImageDraw

from . import ai_providers

LINE = "She is reading a book."
SCHEMA = {"type": "object", "properties": {"text": {"type": "string"}}, "required": ["text"], "additionalProperties": False}


def chat_body(content, **extra) -> dict:
    return {"messages": [{"role": "system", "content": "Answer briefly in plain text."}, {"role": "user", "content": content}],
            "temperature": 0, "max_tokens": 200, **extra}


def photo() -> str:
    # The small built-in font, enlarged: this proves the connection, not how well handwriting is read.
    image = Image.new("RGB", (160, 24), "white")
    ImageDraw.Draw(image).text((8, 6), LINE, fill="black")
    stream = io.BytesIO()
    image.resize((1280, 192)).save(stream, "JPEG", quality=85)
    return "data:image/jpeg;base64," + base64.b64encode(stream.getvalue()).decode()


def as_wav(pcm: bytes) -> bytes:
    stream = io.BytesIO()
    with wave.open(stream, "wb") as output:
        output.setnchannels(1)
        output.setsampwidth(2)
        output.setframerate(24_000)
        output.writeframes(pcm)
    return stream.getvalue()


async def chat(feature: str) -> str:
    data = await ai_providers.azure_chat(feature, chat_body("In Spanish, one sentence: when do we use 'is'?"))
    text = data["choices"][0]["message"]["content"]
    if not (text or "").strip():
        raise ValueError("empty reply; check AZURE_OPENAI_REASONING_EFFORT")
    return text.strip()


async def dictation() -> str:
    data = await ai_providers.google_chat("dictation", chat_body(
        [{"type": "text", "text": "Transcribe the text in this photo."}, {"type": "image_url", "image_url": {"url": photo()}}],
        response_format={"type": "json_schema", "json_schema": {"schema": SCHEMA}}))
    return data["choices"][0]["message"]["content"]


async def run() -> bool:
    spoken: list[bytes] = []

    async def speech() -> str:
        spoken.append(await ai_providers.google_cloud_speech(
            LINE, ai_providers.setting("OPENROUTER_TUTOR_TTS_MODEL", "google/gemini-3.8-flash-tts"), "Sulafat",
            "Warm, clear American English."))
        return f"{len(spoken[0]) / 48_000:.1f} s of audio"

    async def transcription() -> str:
        # Listens to the voice made just before, or to a second of silence without one.
        data = await ai_providers.azure_transcription(as_wav(spoken[0] if spoken else bytes(48_000)), "wav")
        return data["text"].strip() if spoken else "connected (silent test clip)"

    checks = {"speech": speech, "dictation": dictation, "transcription": transcription,
              "tutor": lambda: chat("tutor"), "coach": lambda: chat("coach")}
    passed = True
    for feature, check in checks.items():
        name = f"{feature} ({ai_providers.FEATURES[feature][0]})"
        missing = ai_providers.missing_settings(feature)
        if missing:
            passed = False
            print(f"NOT SET  {name}: add {', '.join(missing)}")
            continue
        started = time.monotonic()
        try:
            result = await check()
            print(f"OK       {name}: {time.monotonic() - started:.1f} s, {result}")
        except (HTTPException, KeyError, IndexError, TypeError, ValueError) as error:
            passed = False
            print(f"FAILED   {name}: {getattr(error, 'detail', error)} (the line above has the provider's status)")
        print(f"         learners use: {ai_providers.route(feature)}")
    return passed


if __name__ == "__main__":
    load_dotenv(Path(__file__).resolve().parents[1] / ".env")
    raise SystemExit(0 if asyncio.run(run()) else 1)
