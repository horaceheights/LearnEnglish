"""Transcribe every one-word course recording and record whether it says its word.

A word alone gives the voice no context, so ElevenLabs once read `I` as "One" and
`Dez` as "Dezembro" (2026-12-29). This check catches that before it ships:

    python scripts/check_one_word_audio.py            # list recordings not yet checked
    python scripts/check_one_word_audio.py --execute  # check them and update the record

A recording passes when ElevenLabs Scribe or Azure hears its word (or a sound-alike
listed below), or when Azure scores its pronunciation at PASSING_SCORE or higher.
`backend/tests/test_one_word_audio.py` requires a passing entry for every active one.
Only new recordings are sent, so a normal lesson costs a few cents at most.
"""
from __future__ import annotations

import argparse
import base64
import io
import json
import os
import re
import time
import wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RECORD_PATH = ROOT / "docs" / "qa" / "one-word-audio-checks.json"
AUDIO_DIR = ROOT / "backend" / "approved-course-audio"
LOCALES = {"en": "en-US", "es": "es-MX", "de": "de-DE", "fr": "fr-FR", "it": "it-IT", "pt": "pt-BR"}
# Calibrated 2026-12-29: recordings of a wrong word scored 50 to 81.
PASSING_SCORE = 85
# The same sound, or the same number, written differently.
SOUND_ALIKES = {
    ("en", "buy"): {"bye", "by"}, ("en", "our"): {"hour"}, ("en", "see"): {"c", "sea"},
    ("en", "some"): {"sum"}, ("en", "tea"): {"t"}, ("en", "their"): {"there"},
    ("en", "ok"): {"okay"}, ("es", "té"): {"t", "te"}, ("it", "tè"): {"te"},
    ("pt", "catorze"): {"14"}, ("pt", "trinta"): {"30"}, ("pt", "cinquenta"): {"50"}, ("pt", "cem"): {"100"},
}


def language_of(asset_id: str) -> str:
    match = re.match(r"(es|de|fr|it|pt)-", asset_id)
    return match[1] if match else "en"


def plain(text: str) -> str:
    return re.sub(r"[\W_]+", "", text.casefold())


def one_word_takes(assets, registry) -> dict[str, dict[str, str]]:
    """Every active spoken recording whose whole text is one word, by take ID."""
    takes = {}
    for asset_id in assets:
        binding = registry["bindings"].get(asset_id)
        take = registry["takes"][binding["take_id"]] if binding else None
        if (take is None or len(take["text"].split()) != 1 or not plain(take["text"])
                or take["provenance"].get("source") == "deterministic-completion-silence"):
            continue
        takes[binding["take_id"]] = {
            "text": take["text"], "language": language_of(asset_id), "audio_sha256": take["audio_sha256"],
        }
    return takes


def says_its_word(entry: dict) -> bool:
    word = plain(entry["text"])
    accepted = {word} | SOUND_ALIKES.get((entry["language"], word), set())
    return any(plain(heard) in accepted for heard in entry["heard"]) or (entry.get("score") or 0) >= PASSING_SCORE


def load_record() -> dict:
    if RECORD_PATH.is_file():
        return json.loads(RECORD_PATH.read_text(encoding="utf-8"))
    return {"schema_version": 1, "takes": {}}


def post(client, url: str, **request) -> dict:
    for attempt in range(6):
        response = client.post(url, **request)
        if response.status_code != 429 and response.status_code < 500:
            break
        time.sleep(1 + attempt)
    response.raise_for_status()
    return response.json()


def scribe(client, key: str, payload: bytes, language: str) -> str:
    return post(
        client, "https://api.elevenlabs.io/v1/speech-to-text", headers={"xi-api-key": key},
        data={"model_id": "scribe_v2", "language_code": language, "tag_audio_events": "false"},
        files={"file": ("clip.mp3", payload, "audio/mpeg")},
    )["text"]


def as_wav(payload: bytes) -> bytes:
    """16 kHz mono with a short silence on each side, as Azure expects."""
    import av

    resampler = av.AudioResampler("s16", "mono", 16000)
    samples = b""
    with av.open(io.BytesIO(payload)) as source:
        for frame in [*source.decode(audio=0), None]:
            for part in resampler.resample(frame):
                samples += bytes(part.planes[0])[: part.samples * 2]
    output = io.BytesIO()
    with wave.open(output, "wb") as target:
        target.setnchannels(1)
        target.setsampwidth(2)
        target.setframerate(16000)
        target.writeframes(b"\0" * 9600 + samples + b"\0" * 9600)
    return output.getvalue()


def azure(client, key: str, region: str, payload: bytes, language: str, word: str) -> tuple[str, float | None]:
    url = f"https://{region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1"
    headers = {"Ocp-Apim-Subscription-Key": key, "Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000"}
    audio = as_wav(payload)
    heard = post(client, url, params={"language": LOCALES[language], "format": "simple"},
                 headers=headers, content=audio).get("DisplayText", "")
    contract = json.dumps({"ReferenceText": word, "GradingSystem": "HundredMark", "Granularity": "Phoneme"})
    scored = post(client, url, params={"language": LOCALES[language], "format": "detailed"}, content=audio,
                  headers={**headers, "Pronunciation-Assessment": base64.b64encode(contract.encode()).decode()})
    best = (scored.get("NBest") or [{}])[0]
    return heard, best.get("AccuracyScore")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--execute", action="store_true")
    parser.add_argument("--env-file", type=Path, default=ROOT / "backend" / ".env")
    args = parser.parse_args()

    registry = json.loads((AUDIO_DIR / "registry.json").read_text(encoding="utf-8"))
    assets = json.loads((AUDIO_DIR / "catalog.json").read_text(encoding="utf-8"))["assets"]
    active = one_word_takes(assets, registry)
    record = load_record()
    pending = {take_id: take for take_id, take in active.items() if take_id not in record["takes"]}
    print(f"{len(active)} active one-word recordings, {len(pending)} not checked yet.")
    if pending and args.execute:
        import httpx

        env = dict(re.findall(r"^([A-Z_]+)=[\"']?(.*?)[\"']?\s*$", args.env_file.read_text(encoding="utf-8"), re.M)) if args.env_file.is_file() else {}
        env.update({name: value for name, value in os.environ.items() if name.startswith(("ELEVENLABS_", "AZURE_SPEECH_"))})

        def check(item):
            take_id, take = item
            payload = (AUDIO_DIR / "takes" / f"{take['audio_sha256']}.mp3").read_bytes()
            entry = {"text": take["text"], "language": take["language"], "heard": [
                scribe(client, env["ELEVENLABS_API_KEY"], payload, take["language"])]}
            if not says_its_word(entry):  # A second, independent opinion.
                heard, entry["score"] = azure(client, env["AZURE_SPEECH_KEY"], env["AZURE_SPEECH_REGION"],
                                              payload, take["language"], take["text"])
                entry["heard"].append(heard)
            return take_id, entry

        with httpx.Client(timeout=60) as client, ThreadPoolExecutor(12) as pool:
            record["takes"].update(pool.map(check, pending.items()))
        record["takes"] = dict(sorted(record["takes"].items()))
        RECORD_PATH.write_text(json.dumps(record, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    failed = [(take_id, record["takes"][take_id]) for take_id in active
              if take_id in record["takes"] and not says_its_word(record["takes"][take_id])]
    for take_id, entry in failed:
        print(f"WRONG WORD {entry['language']} {entry['text']!r}: heard {entry['heard']}, score {entry.get('score')} ({take_id[:12]})")
    return 1 if failed or (pending and not args.execute) else 0


if __name__ == "__main__":
    raise SystemExit(main())
