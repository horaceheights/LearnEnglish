"""Record the squirrel's spoken messages between lesson sections.

The words live in section_host_lines.json: one general message per section and
help language, personal ones for the lessons listed there, reactions to the
learner's answers and closing lines for when the live coach cannot speak ({...}
marks words of the studied language). This script records what is missing with ElevenLabs,
checks every take by transcribing it, levels it, and writes the clips and
mobile/src/sectionHostVoices.ts with the time each word starts.

    python scripts/build_section_host_voice.py --takes <folder> [--env backend/.env] [--only key ...]

Takes stay in --takes (outside the repository) and are reused while their words
do not change, so a changed line costs one recording.
"""
import argparse
import base64
import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[1]
LINES = ROOT / "scripts" / "section_host_lines.json"
CLIPS = ROOT / "mobile" / "assets" / "section-host"
TABLE = ROOT / "mobile" / "src" / "sectionHostVoices.ts"
API = "https://api.elevenlabs.io/v1"
MODEL = "eleven_v4"
SEEDS = (1101, 1102, 1103, 1104)
LOUDNESS = -16.0

# User decision 2026-12-24: Jessica and the male narrator of each language take turns.
JESSICA = ("cgSgspJ2msm6clMCkdW9", "[excited and playful]", 0.5)
MALE_TAG = "[very excited, playful, high energy]"
MALE = {
    "es": "iDEmt5MnqUotdwCIVplo",  # Enrique
    "en": "cjVigY5qzO86Huf0OWal",  # Eric
    "de": "TUKJhQmz3RPYBNAgC5A1",  # German Narration
    "fr": "aQROLel5sQbj1vuIVi6B",  # Nicolas
}
MALE_STAGES = {"Recognize", "Speak"}


def jobs():
    """(group, key, language, stage, words, clip name) for every line to record."""
    lines = json.loads(LINES.read_text(encoding="utf-8"))
    for group, language_of in (("general", lambda key: key), ("lessons", lambda key: "es")):
        for key, stages in lines[group].items():
            for stage, marked in stages.items():
                yield group, key, language_of(key), stage, marked, f"{key}-{stage.lower()}"
    # A reaction plays before the message of the section that follows, in that section's voice.
    for stage, kinds in lines["reactions"].items():
        for kind, options in kinds.items():
            for number, marked in enumerate(options, 1):
                yield stage, kind, "es", stage, marked, f"react-{stage.lower()}-{kind}-{number}"
    for kind, options in lines["closings"].items():
        for number, marked in enumerate(options, 1):
            yield "closings", kind, "es", "Use", marked, f"closing-{kind}-{number}"


def spoken(marked):
    """The words as sent to the voice: no marks, and no space before French punctuation."""
    return re.sub(r"[{}]|\u00a0(?=[!?:;])", "", marked)


def words(text):
    return re.sub(r"[^\w ]", "", text.lower().replace("-", " ").replace("’", "'")).split()


def record(text, language, stage, seed, headers):
    voice, tag, stability = (MALE[language], MALE_TAG, 0.0) if stage in MALE_STAGES else JESSICA
    reply = requests.post(
        f"{API}/text-to-speech/{voice}/with-timestamps?output_format=mp3_44100_128", headers=headers, timeout=120,
        json={"text": f"{tag} {text}", "model_id": MODEL, "seed": seed, "language_code": language,
              "voice_settings": {"stability": stability, "similarity_boost": 0.8}})
    reply.raise_for_status()
    body = reply.json()
    alignment = body["alignment"]
    timed = [None]
    for char, start, end in zip(alignment["characters"], alignment["character_start_times_seconds"],
                                alignment["character_end_times_seconds"]):
        if char.isspace():
            timed.append(None)
        elif timed[-1] is None:
            timed[-1] = [char, start, end]
        else:
            timed[-1][0] += char
            timed[-1][2] = end
    expected = text.split()
    timed = [word for word in timed if word][-len(expected):]
    if [word[0] for word in timed] != expected:
        raise ValueError(f"word times do not match: {text}")
    return base64.b64decode(body["audio_base64"]), timed


def heard(mp3, headers):
    reply = requests.post(f"{API}/speech-to-text", headers=headers, data={"model_id": "scribe_v1"},
                          files={"file": ("take.mp3", mp3)}, timeout=120)
    reply.raise_for_status()
    return reply.json()["text"]


def take(job, folder, headers):
    _group, _key, language, stage, marked, name = job
    text = spoken(marked)
    mp3_path, note_path = folder / f"{name}.mp3", folder / f"{name}.json"
    if mp3_path.exists() and note_path.exists():
        note = json.loads(note_path.read_text(encoding="utf-8"))
        if [word[0] for word in note["words"]] == text.split():
            return name, note, None
    best = None
    for seed in SEEDS:
        mp3, timed = record(text, language, stage, seed, headers)
        transcript = heard(mp3, headers)
        same = words(transcript) == words(text)
        if same or best is None:
            best = (mp3, {"words": timed, "seed": seed, "heard": transcript, "match": same})
        if same:
            break
    mp3_path.write_bytes(best[0])
    note_path.write_text(json.dumps(best[1], ensure_ascii=False), encoding="utf-8")
    return name, best[1], None if best[1]["match"] else f"wanted: {text}\n   heard: {best[1]['heard']}"


def level(ffmpeg, source, target):
    """One gain for the whole clip, so both voices play equally loud; 64 kbit/s mono keeps updates small."""
    report = subprocess.run([ffmpeg, "-hide_banner", "-i", str(source), "-af", "ebur128=peak=true", "-f", "null", "-"],
                            capture_output=True, text=True, encoding="utf-8", errors="replace").stderr
    summary = report[report.rindex("Summary:"):]
    loudness = float(re.search(r"I:\s+(-?[\d.]+) LUFS", summary)[1])
    gain = LOUDNESS - loudness
    subprocess.run([ffmpeg, "-v", "error", "-y", "-i", str(source), "-af",
                    f"volume={gain:.2f}dB,alimiter=limit=0.89:level=disabled", "-ac", "1", "-ar", "44100",
                    "-b:a", "64k", str(target)], check=True)


def table(entries):
    def block(rows, indent):
        return "\n".join(" " * indent + row for row in rows)

    groups = {}
    for (group, key, _language, stage, marked, name), note in entries:
        starts = [round(word[1], 2) for word in note["words"]]
        end = round(note["words"][-1][2], 2)
        label = f"{stage}: " if group in ("general", "lessons") else ""
        groups.setdefault(group, {}).setdefault(key, []).append(
            f"{label}{{ text: {json.dumps(marked, ensure_ascii=False)}, starts: {json.dumps(starts)}, end: {end}, "
            f"audio: require('../assets/section-host/{name}-v1.mp3') }},")

    def group_text(group, brackets="{}", indent=2):
        pad = " " * indent
        return "\n".join(f"{pad}{json.dumps(key)}: {brackets[0]}\n{block(rows, indent + 2)}\n{pad}{brackets[1]},"
                         for key, rows in groups[group].items())

    reactions = "\n".join(f"  {stage}: {{\n{group_text(stage, '[]', 4)}\n  }}," for stage in ("Listen", "Speak", "Use"))

    return f"""// Written by scripts/build_section_host_voice.py from scripts/section_host_lines.json. Do not edit by hand.
import type {{ AudioSource }} from 'expo-audio';

import type {{ UiLanguage }} from './uiText';

/** `{{...}}` marks words of the studied language; `starts` holds the second each space-separated word begins. */
export type SectionHostVoice = {{ text: string; starts: readonly number[]; end: number; audio: AudioSource }};
export type SectionHostStage = 'Learn' | 'Recognize' | 'Listen' | 'Speak' | 'Use';
type SectionHostSet = Readonly<Record<SectionHostStage, SectionHostVoice>>;

export const GENERAL_SECTION_VOICES: Readonly<Record<UiLanguage, SectionHostSet>> = {{
{group_text("general")}
}};

/** Spanish-help messages about one lesson's own words (Unit 1 pilot, user decision 2026-12-25). */
export const LESSON_SECTION_VOICES: Readonly<Record<string, SectionHostSet>> = {{
{group_text("lessons")}
}};

/** What the squirrel says about the answers of the section just finished, by the section that follows it. */
export const ANSWER_REACTIONS: Readonly<Record<'Listen' | 'Speak' | 'Use', Readonly<Record<string, readonly SectionHostVoice[]>>>> = {{
{reactions}
}};

/** The end of a lesson when the live coach cannot speak, and the end of the unit. */
export const LESSON_CLOSINGS: Readonly<Record<string, readonly SectionHostVoice[]>> = {{
{group_text("closings", "[]")}
}};
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--takes", type=Path, required=True)
    parser.add_argument("--env", type=Path, default=ROOT / "backend" / ".env")
    parser.add_argument("--only", nargs="*", help="course language, lesson id or reaction")
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    import imageio_ffmpeg

    key = re.search(r"^ELEVENLABS_API_KEY=(.*)$", args.env.read_text(encoding="utf-8"), re.M)[1].strip().strip("\"'")
    headers = {"xi-api-key": key}
    args.takes.mkdir(parents=True, exist_ok=True)
    work = [job for job in jobs() if not args.only or job[1] in args.only]
    with ThreadPoolExecutor(4) as pool:  # the plan allows five requests at once
        results = list(pool.map(lambda job: take(job, args.takes, headers), work))
    for name, note, problem in results:
        print(f"{name}: {note['words'][-1][2]:.1f}s" + (f"\n  CHECK {problem}" if problem else ""))
    if args.only:
        return
    CLIPS.mkdir(parents=True, exist_ok=True)
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(lambda row: level(ffmpeg, args.takes / f"{row[0]}.mp3", CLIPS / f"{row[0]}-v1.mp3"), results))
    TABLE.write_text(table([(job, note) for job, (_, note, _) in zip(work, results)]), encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
