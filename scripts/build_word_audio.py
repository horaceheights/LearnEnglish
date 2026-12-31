"""Record the single words a learner hears by tapping them in a lesson.

One voice says every word (user decision 2026-12-29): Matilda, cheerful and crisp, like a
teacher repeating a word in class. `word_audio.json` lists the words; this script records
the missing ones with ElevenLabs, checks that each take is heard saying its word, levels
the volume, and writes the clips, their pack index, `mobile/src/wordMeanings.ts` and the check record.

    python scripts/build_word_audio.py --takes <folder> [--env backend/.env]

Takes stay in --takes (outside the repository) and are never recorded twice. A word under
`approved_takes` was approved by ear: its take must already be there and is never re-recorded.
"""
import argparse
import hashlib
import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_section_host_voice import API, MODEL, level  # noqa: E402
from check_one_word_audio import PASSING_SCORE, azure, plain, scribe  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
PLAN = ROOT / "scripts" / "word_audio.json"
CLIPS = ROOT / "mobile" / "assets" / "word-audio"
INDEX = ROOT / "mobile" / "src" / "generated" / "word-audio-packs.json"
TABLE = ROOT / "mobile" / "src" / "wordAudioPacks.ts"
MEANINGS = ROOT / "mobile" / "src" / "wordMeanings.ts"
CHECKS = ROOT / "docs" / "qa" / "word-audio-checks.json"
PACKS = 8  # one update may hold 1,000 files, so the app gets packs instead of one file per word
SEEDS = (1101, 1102, 1103, 1104)


def slug(word):
    """The file name of a word: `o'clock` is `o-clock` and `a.m.` is `a-m`."""
    return re.sub(r"[^a-z0-9]+", "-", word).strip("-")


def record(client, key, plan, word, seed):
    text = plan["spelling"].get(word) or f"{word.capitalize()}."
    reply = client.post(
        f"{API}/text-to-speech/{plan['voice']}", params={"output_format": "mp3_44100_128"}, headers={"xi-api-key": key},
        json={"text": f"{plan['style']} {text}", "model_id": MODEL, "seed": seed, "language_code": "en",
              "voice_settings": {"stability": plan["stability"], "similarity_boost": 0.8}})
    reply.raise_for_status()
    return reply.content, int(reply.headers.get("character-cost") or 0)


def check(client, env, word, payload):
    heard = [scribe(client, env["ELEVENLABS_API_KEY"], payload, "en")]
    text, score = azure(client, env["AZURE_SPEECH_KEY"], env["AZURE_SPEECH_REGION"], payload, "en", word)
    return {"heard": [*heard, text], "score": score}


def passes(plan, word, result):
    # `same_sound` holds what a listener may write for the same sound: "too" for `two`, "8" for `eight`.
    accepted = {plain(word), *plan["same_sound"].get(word, [])}
    matches = [plain(text) in accepted for text in result["heard"]]
    return all(matches) or any(matches) and (result["score"] or 0) >= PASSING_SCORE


def take(client, env, plan, folder, word):
    """Return (path, check, credits). The first take that passes wins; otherwise the best score stays."""
    note = folder / f"{slug(word)}.json"
    existing = next((path for path in (folder / f"{slug(word)}.mp3", folder / f"{slug(word)}.wav") if path.exists()), None)
    if existing and note.exists():
        return existing, json.loads(note.read_text(encoding="utf-8")), 0
    if word in plan["approved_takes"] and not existing:
        raise SystemExit(f"The approved take of {word!r} is missing from {folder}.")
    credits = 0
    if existing:
        result = {"seed": None, **check(client, env, word, existing.read_bytes())}
    else:
        best = None
        for seed in SEEDS:
            payload, cost = record(client, env["ELEVENLABS_API_KEY"], plan, word, seed)
            credits += cost
            result = {"seed": seed, **check(client, env, word, payload)}
            if best is None or passes(plan, word, result) or (result["score"] or 0) > (best[1]["score"] or 0):
                best = (payload, result)
            if passes(plan, word, result):
                break
        existing, result = folder / f"{slug(word)}.mp3", best[1]
        existing.write_bytes(best[0])
    note.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")
    return existing, result, credits


def write_packs(words):
    """Pin every clip's place in its pack. Metro joins the clips into the packs when it builds the app."""
    md5 = lambda payload: hashlib.md5(payload).hexdigest()
    members, clips = {str(key): b"" for key in range(PACKS)}, {}
    for word in sorted(words):
        file = f"en-{slug(word)}-v1.mp3"
        payload, key = (CLIPS / file).read_bytes(), str(int(md5(file.encode()), 16) % PACKS)
        clips[word] = {"file": file, "pack": key, "offset": len(members[key]), "size": len(payload), "md5": md5(payload)}
        members[key] += payload
    packs = {key: {"size": len(payload), "md5": md5(payload)} for key, payload in members.items()}
    INDEX.write_text(json.dumps({"packs": packs, "words": clips}, indent=1) + "\n", encoding="utf-8", newline="\n")
    rows = "\n".join(f"  '{key}': require('../assets/word-audio-packs/word-audio-{key}.bin')," for key in packs)
    TABLE.write_text(f"""// Written by scripts/build_word_audio.py. Metro makes the packs from assets/word-audio.
export const WORD_AUDIO_PACKS: Readonly<Record<string, number>> = {{
{rows}
}};
""", encoding="utf-8", newline="\n")


def meanings(plan):
    rows = "\n".join(f"  {json.dumps(word)}: {json.dumps(spanish, ensure_ascii=False)}," for word, spanish in plan["words"].items())
    lessons = "\n".join(f"  {json.dumps(lesson)}," for lesson in plan["lessons"])
    return f"""// Written by scripts/build_word_audio.py from scripts/word_audio.json. Do not edit by hand.

/** Every Spanish form a word takes; wordTaps.ts picks the one the card's own translation uses. */
export const WORD_SPANISH: Readonly<Record<string, readonly string[]>> = {{
{rows}
}};

/** Lessons whose words can be tapped: the English courses (user decisions 2026-12-29 and 2026-12-31). */
export const WORD_TAP_LESSONS: ReadonlySet<string> = new Set([
{lessons}
]);
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--takes", type=Path, required=True)
    parser.add_argument("--env", type=Path, default=ROOT / "backend" / ".env")
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    import httpx
    import imageio_ffmpeg

    env = dict(re.findall(r"^([A-Z_]+)=[\"']?(.*?)[\"']?\s*$", args.env.read_text(encoding="utf-8"), re.M))
    plan = json.loads(PLAN.read_text(encoding="utf-8"))
    words = list(plan["words"])
    args.takes.mkdir(parents=True, exist_ok=True)
    with httpx.Client(timeout=60) as client, ThreadPoolExecutor(4) as pool:  # the plan allows five requests at once
        results = list(pool.map(lambda word: take(client, env, plan, args.takes, word), words))
    CLIPS.mkdir(parents=True, exist_ok=True)
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(lambda pair: level(ffmpeg, pair[1][0], CLIPS / f"en-{slug(pair[0])}-v1.mp3"), zip(words, results)))
    write_packs(words)
    MEANINGS.write_text(meanings(plan), encoding="utf-8", newline="\n")
    CHECKS.write_text(json.dumps({word: result for word, (_, result, _) in zip(words, results)},
                                 ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    for word, (_, result, _) in zip(words, results):
        approved = " (approved by ear)" if word in plan["approved_takes"] else ""
        print(f"{'ok   ' if passes(plan, word, result) else 'CHECK'} {word}: heard {result['heard']}, score {result['score']}, take {result['seed']}{approved}")
    print(f"{sum(credits for *_, credits in results)} credits used now")


if __name__ == "__main__":
    main()
