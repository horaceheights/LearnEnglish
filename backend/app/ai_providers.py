"""Postpaid homes for the live AI features: Azure OpenAI and Google Cloud (user go-ahead 2026-12-31).

OpenRouter is prepaid, so one empty balance stops every feature at once. Each feature has its
own switch and stays on OpenRouter until that switch is set and every setting it needs exists.
There is no automatic retry or cross-provider fallback after a request has been sent.
Setup steps: docs/operations/postpaid-ai-providers.md. This module never imports the lessons, so
`python -m app.ai_check` can test the connections on their own.
"""
from __future__ import annotations

import base64
import json
import logging
import os
import re
import subprocess
import threading

import httpx
import imageio_ffmpeg
from fastapi import HTTPException
from starlette.concurrency import run_in_threadpool

logger = logging.getLogger("ai_providers")
UNAVAILABLE = "El tutor no está disponible ahora. Puedes continuar con la ayuda de la lección."
CONNECT_FAILED = "No pudimos conectar con el tutor. Inténtalo otra vez."
TIMEOUT = httpx.Timeout(40, connect=10)
MAX_PCM_BYTES = 24_000 * 2 * 180

AZURE = ("AZURE_OPENAI_ENDPOINT", "AZURE_OPENAI_API_KEY")
GOOGLE = ("GOOGLE_CLOUD_PROJECT", "GOOGLE_CLOUD_SERVICE_ACCOUNT_JSON")
# feature: (its postpaid home, the settings that home needs). The switch is AI_<FEATURE>_PROVIDER.
FEATURES = {
    "tutor": ("azure", (*AZURE, "AZURE_OPENAI_TUTOR_DEPLOYMENT")),
    "coach": ("azure", (*AZURE, "AZURE_OPENAI_COACH_DEPLOYMENT")),
    "transcription": ("azure", (*AZURE, "AZURE_OPENAI_TRANSCRIPTION_DEPLOYMENT")),
    "speech": ("google", GOOGLE),
    "dictation": ("google", GOOGLE),
}
# Azure transcription refuses the other formats the clients may record (Firefox sends ogg).
AZURE_AUDIO_FORMATS = {"mp3", "mp4", "m4a", "wav", "webm"}


def setting(name: str, default: str = "") -> str:
    return os.getenv(name, "").strip() or default


def missing_settings(feature: str) -> list[str]:
    return [name for name in FEATURES[feature][1] if not setting(name)]


def route(feature: str) -> str:
    """Where this feature's next request goes. An unfinished or misspelled switch changes nothing for learners."""
    home = FEATURES[feature][0]
    wanted = setting(f"AI_{feature.upper()}_PROVIDER", "openrouter").lower()
    if wanted == "openrouter":
        return wanted
    missing = missing_settings(feature)
    if wanted == home and not missing:
        return home
    logger.warning("%s stays on openrouter: %s", feature,
                   f"missing {', '.join(missing)}" if wanted == home else f"its switch only accepts openrouter or {home}")
    return "openrouter"


def require_enabled() -> None:
    if os.getenv("LESSON_TUTOR_ENABLED", "true").lower() != "true":
        raise HTTPException(503, UNAVAILABLE)


def provider_status(code: int) -> None:
    if code == 429:
        raise HTTPException(429, "El tutor está ocupado. Espera un momento e inténtalo otra vez.")
    if code != 200:
        raise HTTPException(503, CONNECT_FAILED)


def check_status(feature: str, code: int) -> None:
    if code != 200:
        # Status only: provider bodies can echo learner text or credentials.
        logger.warning("%s failed on %s: status=%s", feature, FEATURES[feature][0], code)
    provider_status(code)


async def post(feature: str, url: str, headers: dict, **content) -> dict:
    require_enabled()
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            response = await client.post(url, headers=headers, **content)
        check_status(feature, response.status_code)
        data = response.json()
        if not isinstance(data, dict) or data.get("error"):
            raise ValueError("Provider returned an error")
        return data
    except (httpx.HTTPError, ValueError):
        raise HTTPException(503, CONNECT_FAILED) from None


async def chat(feature: str, body: dict, openrouter) -> dict:
    """One chat completion in OpenRouter's shape, from wherever the feature lives."""
    home = route(feature)
    if home == "azure":
        return await azure_chat(feature, body)
    if home == "google":
        return await google_chat(feature, body)
    return await openrouter("chat/completions", body)


# --- Azure OpenAI -----------------------------------------------------------

def azure_endpoint() -> str:
    endpoint = setting("AZURE_OPENAI_ENDPOINT").rstrip("/")
    if not endpoint.startswith("https://"):
        logger.warning("AZURE_OPENAI_ENDPOINT must start with https://")
        raise HTTPException(503, UNAVAILABLE)
    return endpoint


def openrouter_model(model: str, temperature: float) -> dict:
    """The model and the one setting it accepts: reasoning models refuse a temperature."""
    if re.match(r"openai/(gpt-[5-9]|o\d)", model):
        return {"model": model, "reasoning": {"effort": "none"}}
    return {"model": model, "temperature": temperature}


def azure_chat_request(feature: str, body: dict) -> tuple[str, dict, dict]:
    """URL, headers and body. Azure takes the deployment's name where OpenRouter takes a model."""
    effort = setting("AZURE_OPENAI_REASONING_EFFORT", "none").lower()
    request = {"model": setting(f"AZURE_OPENAI_{feature.upper()}_DEPLOYMENT"), "messages": body["messages"],
               "max_completion_tokens": body["max_tokens"]}
    if effort == "off":  # A model without reasoning, such as GPT-4.1.
        request.update({"temperature": body["temperature"]} if "temperature" in body else {})
    else:  # Reasoning models refuse a temperature, and their thinking counts against the limit.
        request["reasoning_effort"] = effort
        request["max_completion_tokens"] += 0 if effort == "none" else 2048
    if "response_format" in body:
        request["response_format"] = body["response_format"]
    return f"{azure_endpoint()}/openai/v1/chat/completions", {"api-key": setting("AZURE_OPENAI_API_KEY")}, request


async def azure_chat(feature: str, body: dict) -> dict:
    url, headers, request = azure_chat_request(feature, body)
    return await post(feature, url, headers, json=request)


def as_mp3(audio: bytes) -> bytes:
    try:
        result = subprocess.run(
            [imageio_ffmpeg.get_ffmpeg_exe(), "-hide_banner", "-loglevel", "error", "-i", "pipe:0", "-t", "65",
             "-ac", "1", "-ar", "24000", "-codec:a", "libmp3lame", "-b:a", "64k", "-f", "mp3", "pipe:1"],
            input=audio, capture_output=True, check=True, timeout=15,
            creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0)
    except (OSError, RuntimeError, subprocess.SubprocessError):
        raise HTTPException(422, "Graba una pregunta más corta e inténtalo otra vez.") from None
    return result.stdout


async def azure_transcription(audio: bytes, audio_format: str) -> dict:
    require_enabled()
    if audio_format not in AZURE_AUDIO_FORMATS:
        audio, audio_format = await run_in_threadpool(as_mp3, audio), "mp3"
    deployment = setting("AZURE_OPENAI_TRANSCRIPTION_DEPLOYMENT")
    return await post(
        "transcription", f"{azure_endpoint()}/openai/deployments/{deployment}/audio/transcriptions",
        {"api-key": setting("AZURE_OPENAI_API_KEY")},
        params={"api-version": setting("AZURE_OPENAI_TRANSCRIPTION_API_VERSION", "2025-04-01-preview")},
        data={"model": deployment, "response_format": "json"},
        files={"file": (f"audio.{audio_format}", audio, "application/octet-stream")})


# --- Google Cloud (Agent Platform, formerly Vertex AI) ------------------------

_google_lock = threading.Lock()
_google: dict = {}


def google_token() -> str:
    """A short-lived token from the server's own service account, renewed when it runs out."""
    from google.auth.exceptions import GoogleAuthError
    from google.auth.transport.requests import Request
    from google.oauth2 import service_account

    secret = setting("GOOGLE_CLOUD_SERVICE_ACCOUNT_JSON")
    with _google_lock:
        try:
            if _google.get("secret") != secret:
                _google.update(secret=secret, credentials=service_account.Credentials.from_service_account_info(
                    json.loads(secret), scopes=["https://www.googleapis.com/auth/cloud-platform"]))
            credentials = _google["credentials"]
            if not credentials.valid:
                credentials.refresh(Request())
            return credentials.token
        except (GoogleAuthError, ValueError, KeyError, TypeError, AttributeError) as error:
            _google.clear()
            # The message can quote the credential, so only its kind is logged.
            logger.warning("google cloud sign-in failed: %s", type(error).__name__)
            raise HTTPException(503, CONNECT_FAILED) from None


def google_url(model: str, method: str) -> str:
    location = setting("GOOGLE_CLOUD_LOCATION", "global")
    host = "aiplatform.googleapis.com" if location == "global" else f"aiplatform.{location}.rep.googleapis.com"
    return (f"https://{host}/v1/projects/{setting('GOOGLE_CLOUD_PROJECT')}/locations/{location}"
            f"/publishers/google/models/{model.removeprefix('google/')}:{method}")


async def google_headers() -> dict:
    return {"Authorization": f"Bearer {await run_in_threadpool(google_token)}"}


def google_schema(schema: dict) -> dict:
    """Google's schema is the JSON one with upper-case types and without additionalProperties."""
    result = {key: value for key, value in schema.items() if key in ("description", "enum", "required")}
    result["type"] = schema["type"].upper()
    if "properties" in schema:
        result["properties"] = {name: google_schema(value) for name, value in schema["properties"].items()}
    if "items" in schema:
        result["items"] = google_schema(schema["items"])
    return result


def google_chat_body(body: dict) -> dict:
    contents, system = [], []
    for message in body["messages"]:
        content = message["content"]
        parts = []
        for part in [{"type": "text", "text": content}] if isinstance(content, str) else content:
            if part["type"] == "image_url":
                kind, _, data = part["image_url"]["url"].removeprefix("data:").partition(";base64,")
                parts.append({"inlineData": {"mimeType": kind, "data": data}})
            else:
                parts.append({"text": part["text"]})
        if message["role"] == "system":
            system += parts
        else:
            contents.append({"role": "model" if message["role"] == "assistant" else "user", "parts": parts})
    # LOW is the least thinking this service allows, and thinking counts against the limit.
    config: dict = {"maxOutputTokens": body["max_tokens"] + 2048,
                    "thinkingConfig": {"thinkingLevel": setting("GOOGLE_CLOUD_THINKING_LEVEL", "LOW")}}
    if "response_format" in body:
        config.update(responseMimeType="application/json",
                      responseSchema=google_schema(body["response_format"]["json_schema"]["schema"]))
    return {"systemInstruction": {"parts": system}, "contents": contents, "generationConfig": config}


async def google_chat(feature: str, body: dict) -> dict:
    require_enabled()
    model = setting("GOOGLE_CLOUD_DICTATION_MODEL", "gemini-3.8-flash")
    data = await post(feature, google_url(model, "generateContent"), await google_headers(), json=google_chat_body(body))
    try:
        candidate = data["candidates"][0]
        text = "".join(part.get("text", "") for part in (candidate.get("content") or {}).get("parts") or []
                       if not part.get("thought"))
        return {"choices": [{"message": {"content": text}, "finish_reason": candidate.get("finishReason")}]}
    except (KeyError, IndexError, TypeError, AttributeError):
        # A blocked request comes back without candidates.
        raise HTTPException(503, CONNECT_FAILED) from None


async def google_audio(url: str, headers: dict, body: dict) -> bytes:
    """Collect a streamed Gemini voice reply: headerless 24 kHz mono 16-bit PCM from either Google service."""
    try:
        pcm = bytearray()
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            async with client.stream("POST", url, params={"alt": "sse"}, json=body, headers=headers) as response:
                if response.status_code != 200:
                    logger.warning("google voice failed: status=%s", response.status_code)
                provider_status(response.status_code)
                async for line in response.aiter_lines():
                    if not line.startswith("data:"):
                        continue
                    for candidate in json.loads(line[5:]).get("candidates") or []:
                        for part in (candidate.get("content") or {}).get("parts") or []:
                            data = (part.get("inlineData") or {}).get("data")
                            if data:
                                pcm += base64.b64decode(data, validate=True)
                                if len(pcm) > MAX_PCM_BYTES:
                                    raise ValueError("Speech too long")
        if not pcm:
            raise ValueError("No audio")
        return bytes(pcm)
    except HTTPException:
        raise
    except (httpx.HTTPError, ValueError, KeyError, TypeError, AttributeError):
        # Provider bodies can echo text or credentials; never surface them. No retry or fallback.
        raise HTTPException(503, CONNECT_FAILED) from None


async def google_cloud_speech(text: str, model: str, voice: str, instructions: str) -> bytes:
    """The same Gemini voice as the AI Studio route. Here the delivery notes have their own field."""
    require_enabled()
    body = {"contents": [{"role": "user", "parts": [{"text": text, "speechMetadata": {"style": instructions}}]}],
            "generationConfig": {"responseModalities": ["AUDIO"],
                                 "speechConfig": {"voiceConfig": {"voice": voice}}}}
    return await google_audio(google_url(model, "streamGenerateContent"), await google_headers(), body)
