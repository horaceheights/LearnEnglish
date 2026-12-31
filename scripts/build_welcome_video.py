"""Builds Neo's videos: the welcome and the dictation invitation (docs/product/project-guardrails.md).

    python scripts/build_welcome_video.py record   --work DIR --env FILE es:tutor en:tutor
    python scripts/build_welcome_video.py assemble --work DIR es en
    python scripts/build_welcome_video.py assemble --video dictation --work DIR es en

`record` is paid: it speaks each named chapter with ElevenLabs, transcribes it back,
and renders Neo's face with Simli. A chapter that already has its files is kept.
`assemble` is free: it joins the nine chapters of a language into one small video and
writes the word times and picture cues the app reads.

A {name} in the script file marks the word where the app shows something.
"""
from __future__ import annotations

import argparse
import base64
import json
import math
import re
import subprocess
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
# Each video: its script, the app's file, the word times and the size it is shown at.
VIDEOS = {
    "welcome": ("welcome_video_script.json", "welcome/neo-welcome-{}-v1.mp4", "welcome-video.json", 576),
    "dictation": ("dictation_invite_script.json", "dictation/neo-invite-{}-v1.mp4", "dictation-invite.json", 432),
}
# How the voice is told to speak, and its stability (lower is livelier). The dictation is a
# challenge Neo is excited about (user request 2026-12-31).
DELIVERY = {"welcome": ("[warm, friendly, smiling] ", 0.5), "dictation": ("[excited, energetic, enthusiastic] ", 0.3)}
# User decision 2026-12-30: Mexican Spanish and American English, each by a native voice.
VOICES = {"es": "iDEmt5MnqUotdwCIVplo", "en": "TX3LPaxmHKxFdv7VOQHJ"}  # Enrique Mondragón, Liam
FACE = "839a3ee0-bb47-4ed7-b578-08962abd1c9b"  # Neo's own face
FPS = 25
TAIL = 0.45  # quiet after the last word of a chapter
CAPTION = 72  # longest caption, in letters


def plain(marked: str) -> str:
    return re.sub(r"\{\w+\}", "", marked)


def spoken(language: str, text: str) -> str:
    """Spanish says the letters "i a"; written "IA" the voice may say them in English."""
    return re.sub(r"\bIA\b", "i a", text) if language == "es" else text


def timed_words(alignment: dict, language: str, text: str) -> list[list]:
    words: list = [None]
    for char, start, end in zip(alignment["characters"], alignment["character_start_times_seconds"], alignment["character_end_times_seconds"]):
        if char.isspace():
            words.append(None)
        elif words[-1] is None:
            words[-1] = [char, round(start, 2), round(end, 2)]
        else:
            words[-1][0] += char
            words[-1][2] = round(end, 2)
    joined: list = []
    for word in filter(None, words):
        if language == "es" and joined and joined[-1][0] == "i" and re.fullmatch(r"a\W*", word[0]):
            joined[-1] = ["IA" + word[0][1:], joined[-1][1], word[2]]
        else:
            joined.append(word)
    joined = joined[-len(text.split()):]
    if [word[0] for word in joined] != text.split():
        raise SystemExit("The recording's words do not match the script.")
    return joined


def script(video: str) -> dict:
    return json.loads((ROOT / "scripts" / VIDEOS[video][0]).read_text(encoding="utf-8"))


def record(video: str, work: Path, env_file: Path, names: list[str]) -> None:
    import requests

    env = dict(line.split("=", 1) for line in env_file.read_text(encoding="utf-8").splitlines() if "=" in line and not line.lstrip().startswith("#"))
    voice_key, face_key = (env[name].strip().strip("\"'") for name in ("ELEVENLABS_API_KEY", "SIMLI_API_KEY"))
    for name in names:
        language, chapter = name.split(":")
        text = plain(script(video)[language][chapter])
        base = work / language / chapter
        base.parent.mkdir(parents=True, exist_ok=True)
        audio, clip_file = base.with_suffix(".mp3"), base.with_suffix(".raw.mp4")
        if not audio.exists():
            reply = requests.post(
                f"https://api.elevenlabs.io/v1/text-to-speech/{VOICES[language]}/with-timestamps?output_format=mp3_44100_128",
                headers={"xi-api-key": voice_key}, timeout=120,
                json={"text": DELIVERY[video][0] + spoken(language, text), "model_id": "eleven_v4", "language_code": language,
                      "seed": 1101, "voice_settings": {"stability": DELIVERY[video][1], "similarity_boost": 0.8}})
            reply.raise_for_status()
            words = timed_words(reply.json()["alignment"], language, text)
            data = base64.b64decode(reply.json()["audio_base64"])
            heard = requests.post("https://api.elevenlabs.io/v1/speech-to-text", headers={"xi-api-key": voice_key}, timeout=120,
                                  data={"model_id": "scribe_v1"}, files={"file": ("chapter.mp3", data)})
            heard.raise_for_status()
            audio.write_bytes(data)
            base.with_suffix(".json").write_text(json.dumps(words, ensure_ascii=False), encoding="utf-8")
            print(name, "heard:", heard.json()["text"])
        if not clip_file.exists():
            reply = requests.post("https://api.simli.ai/static/audio", headers={"x-simli-api-key": face_key}, timeout=600,
                                  json={"faceId": FACE, "audioFormat": "mp3", "audioSampleRate": 44100, "audioBase64": base64.b64encode(audio.read_bytes()).decode()})
            reply.raise_for_status()
            for _ in range(40):
                clip = requests.get(reply.json()["mp4_url"], timeout=300)
                if clip.ok and len(clip.content) > 50_000:
                    clip_file.write_bytes(clip.content)
                    break
                time.sleep(5)
            else:
                raise SystemExit(f"{name}: the face video never arrived.")
        print(name, "ready")


def captions(words: list[list]) -> list[list[list]]:
    """Sentences, and the clauses of a long sentence, each short enough for the caption card."""
    sentences: list[list] = [[]]
    for word in words:
        sentences[-1].append(word)
        if re.search(r"[.?!]$", word[0]):
            sentences.append([])
    result: list[list] = []
    letters = lambda part: len(" ".join(word[0] for word in part))  # noqa: E731
    for sentence in filter(None, sentences):
        if letters(sentence) <= CAPTION:
            result.append(sentence)
            continue
        clauses: list[list] = [[]]
        for word in sentence:
            clauses[-1].append(word)
            if re.search(r"[,:]$", word[0]):
                clauses.append([])
        line: list = []
        for clause in filter(None, clauses):
            if line and letters(line + clause) > CAPTION:
                result.append(line)
                line = []
            line = line + clause
        result.append(line)
    return result


def assemble(video: str, work: Path, languages: list[str]) -> None:
    import imageio_ffmpeg

    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    _, asset, times_name, size = VIDEOS[video]
    times_file = ROOT / "mobile/src/generated" / times_name
    times = json.loads(times_file.read_text(encoding="utf-8")) if times_file.exists() else {}
    for language in languages:
        offset, chapters, inputs, filters = 0.0, [], [], []
        for index, (chapter, marked) in enumerate(script(video)[language].items()):
            base = work / language / chapter
            words = json.loads(base.with_suffix(".json").read_text(encoding="utf-8"))
            if [word[0] for word in words] != plain(marked).split():
                raise SystemExit(f"{language}:{chapter} was recorded from another script; record it again.")
            length = math.ceil((words[-1][2] + TAIL) * FPS) / FPS
            at = lambda seconds: round(offset + seconds, 2)  # noqa: E731
            cues = {name: at(words[position][1]) for position, token in enumerate(marked.split()) for name in re.findall(r"\{(\w+)\}", token)}
            chapters.append({"id": chapter, "start": round(offset, 2), "end": round(offset + length, 2), "cues": cues,
                             "captions": [[[word[0], at(word[1])] for word in line] for line in captions(words)]})
            inputs += ["-i", str(base.with_suffix(".raw.mp4"))]
            filters.append(f"[{index}:v]fps={FPS},scale={size}:{size}:flags=lanczos,setsar=1,tpad=stop_mode=clone:stop_duration=3,trim=0:{length},setpts=PTS-STARTPTS[v{index}];"
                           f"[{index}:a]aresample=44100,aformat=channel_layouts=mono,apad=pad_dur=3,atrim=0:{length},asetpts=PTS-STARTPTS[a{index}]")
            offset += length
        count = len(chapters)
        graph = ";".join(filters) + ";" + "".join(f"[v{i}][a{i}]" for i in range(count)) + f"concat=n={count}:v=1:a=1[v][j];[j]loudnorm=I=-16:TP=-1.5:LRA=11[a]"
        output = ROOT / "mobile/assets" / asset.format(language)
        subprocess.run([ffmpeg, "-y", "-v", "error", *inputs, "-filter_complex", graph, "-map", "[v]", "-map", "[a]",
                        "-c:v", "libx264", "-preset", "slow", "-crf", "27", "-pix_fmt", "yuv420p", "-profile:v", "main", "-g", str(FPS * 3),
                        "-force_key_frames", ",".join(str(chapter["start"]) for chapter in chapters),
                        "-c:a", "aac", "-b:a", "64k", "-ar", "44100", "-movflags", "+faststart", str(output)], check=True)
        times[language] = chapters
        print(language, f"{offset:.1f} s", f"{output.stat().st_size / 1e6:.2f} MB")
    times_file.write_text(json.dumps(times, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("step", choices=["record", "assemble"])
    parser.add_argument("--video", choices=list(VIDEOS), default="welcome")
    parser.add_argument("--work", type=Path, required=True, help="folder with <language>/<chapter>.mp3, .json and .raw.mp4")
    parser.add_argument("--env", type=Path, help="file with ELEVENLABS_API_KEY and SIMLI_API_KEY (record only)")
    parser.add_argument("names", nargs="+", help="record: language:chapter; assemble: language")
    options = parser.parse_args()
    if options.step == "assemble":
        assemble(options.video, options.work, options.names)
    elif options.env:
        record(options.video, options.work, options.env, options.names)
    else:
        parser.error("record needs --env")
