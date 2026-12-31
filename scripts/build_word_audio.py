"""Record the single words a learner hears by tapping them in a lesson.

Each course language has its own word list and one voice that says every word: Matilda in
English (user decision 2026-12-29) and the course's own native narrator elsewhere (2026-12-31),
cheerful and crisp, like a teacher repeating a word in class. `word_audio.json` lists the
English words and `word_audio_<language>.json` the others; this script records the missing
ones with ElevenLabs, checks that each take is heard saying its word, levels the volume, and
writes the clips, their pack index, `mobile/src/wordMeanings.ts` and the check record.

    python scripts/build_word_audio.py --takes <folder> [--env backend/.env] [--language de]

Takes stay in --takes (outside the repository) and are never recorded twice. A word under
`approved_takes` was approved by ear: its take must already be there and is never re-recorded.
`--language` records and checks one language only; run without it to write the app's files.
"""
import argparse
import hashlib
import json
import re
import sys
import time
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_section_host_voice import API, MODEL, level  # noqa: E402
from check_one_word_audio import PASSING_SCORE, azure, plain, scribe  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
LANGUAGES = ("en", "de", "es", "fr", "it", "pt")
CLIPS = ROOT / "mobile" / "assets" / "word-audio"
GENERATED = ROOT / "mobile" / "src" / "generated"
INDEX = GENERATED / "word-audio-packs.json"
TABLE = ROOT / "mobile" / "src" / "wordAudioPacks.ts"
MEANINGS = ROOT / "mobile" / "src" / "wordMeanings.ts"
CHECKS = ROOT / "docs" / "qa" / "word-audio-checks.json"
ENGLISH_PACKS = 8  # one update may hold 1,000 files, so the app gets packs instead of one file per word
SEEDS = (1101, 1102, 1103, 1104)
PLAIN_SEEDS = (1201, 1202, 1203, 1204)  # --retry: no style tag, as `the` needed in English


def load_plan(language):
    name = "word_audio.json" if language == "en" else f"word_audio_{language}.json"
    plan = json.loads((ROOT / "scripts" / name).read_text(encoding="utf-8"))
    if language == "en":
        plan["words"] = {word: {"es": spanish} for word, spanish in plan["words"].items()}
    return {**plan, "language": language}


def slug(word):
    """The file name of a word: `o'clock` is `o-clock`. An accent adds a short code, so `ou` and `où` differ."""
    letters = unicodedata.normalize("NFKD", word.replace("ß", "ss").replace("œ", "oe")).encode("ascii", "ignore").decode()
    name = re.sub(r"[^a-z0-9]+", "-", letters).strip("-")
    return name if word.isascii() else f"{name}-{hashlib.md5(word.encode()).hexdigest()[:4]}"


def clip_name(language, word):
    return f"{language}-{slug(word)}-v1.mp3"


def wording(plan, word, attempt):
    """What the voice reads. A native voice that misreads a lone word gets it written another way next time."""
    if word in plan["spelling"]:
        return plan["spelling"][word]
    if plan["language"] == "en":
        return f"{word.capitalize()}."
    return (f"{word.capitalize()}.", f"{word}.", f"{word.capitalize()}!", f'"{word.capitalize()}"')[attempt]


def record(client, key, plan, word, attempt, retry=False):
    text, stability = wording(plan, word, attempt), 1.0 if retry else plan["stability"]
    for wait in range(10):
        reply = client.post(
            f"{API}/text-to-speech/{plan['voice']}", params={"output_format": "mp3_44100_128"}, headers={"xi-api-key": key},
            json={"text": text if retry else f"{plan['style']} {text}", "model_id": MODEL,
                  "seed": (PLAIN_SEEDS if retry else SEEDS)[attempt],
                  "language_code": plan["language"], "voice_settings": {"stability": stability, "similarity_boost": 0.8}})
        if reply.status_code != 429 and reply.status_code < 500:
            break
        time.sleep(1 + 2 * wait)
    reply.raise_for_status()
    return reply.content, int(reply.headers.get("character-cost") or 0)


def check(client, env, language, word, payload):
    heard = [scribe(client, env["ELEVENLABS_API_KEY"], payload, language)]
    text, score = azure(client, env["AZURE_SPEECH_KEY"], env["AZURE_SPEECH_REGION"], payload, language, word)
    return {"heard": [*heard, text], "score": score}


def sound(language, text):
    """French writes endings nobody says: `veux` and `veut`, `mange` and `mangent` are the same sound. The final
    consonant before a silent `e` is said, so `content` and `contente` stay different."""
    word = plain(text)
    if language != "fr":
        return word
    stem = re.sub(r"(ent|es|e)$", "", word)
    if stem and stem != word:
        return stem if re.search(r"[aeiouyéèêïœrl]$", stem) else f"{stem}e"
    return re.sub(r"[stxdzp]+$", "", word) or word


def passes(plan, word, result):
    """Both listeners write the word, or one does and the pronunciation scores well."""
    # `same_sound` holds what a listener may write for the same sound: "too" for `two`, "8" for `eight`.
    accepted = {sound(plan["language"], text) for text in (word, *plan["same_sound"].get(word, []))}
    matches = [sound(plan["language"], text) in accepted for text in result["heard"]]
    return all(matches) or any(matches) and (result["score"] or 0) >= PASSING_SCORE


def take(client, env, plan, folder, word, retry=False):
    """Return (path, check, credits). The first take that passes wins; otherwise the best score stays."""
    note = folder / f"{slug(word)}.json"
    existing = next((path for path in (folder / f"{slug(word)}.mp3", folder / f"{slug(word)}.wav") if path.exists()), None)
    best = None
    if existing and note.exists():
        result = json.loads(note.read_text(encoding="utf-8"))
        if not retry or word in plan["approved_takes"] or passes(plan, word, result):
            return existing, result, 0
        best = (existing.read_bytes(), result)
    if word in plan["approved_takes"] and not existing:
        raise SystemExit(f"The approved take of {word!r} is missing from {folder}.")
    credits = 0
    if existing and not best:
        result = {"seed": None, **check(client, env, plan["language"], word, existing.read_bytes())}
    else:
        for attempt, seed in enumerate(PLAIN_SEEDS if best else SEEDS):
            payload, cost = record(client, env["ELEVENLABS_API_KEY"], plan, word, attempt, seed in PLAIN_SEEDS)
            credits += cost
            result = {"seed": seed, **check(client, env, plan["language"], word, payload)}
            if best is None or passes(plan, word, result) or (result["score"] or 0) > (best[1]["score"] or 0):
                best = (payload, result)
            if passes(plan, word, result):
                break
        existing, result = folder / f"{slug(word)}.mp3", best[1]
        existing.write_bytes(best[0])
    note.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")
    return existing, result, credits


def words_of(text):
    """The words of a sentence as wordTaps.ts splits them outside English."""
    return re.findall(r"[^\W\d_]+(?:['-][^\W\d_]+)*", text.lower().replace("\u2019", "'"))


def first_unit_words(language):
    """Words of Unit 1, whose lessons work without any download."""
    data = json.loads((GENERATED / f"{language}-a1-course.json").read_text(encoding="utf-8"))
    found = set()
    for lesson in data.get("lessons", []) if isinstance(data, dict) else data:
        if not re.search(r"unit-1$", lesson["unit_id"]):
            continue
        for card in lesson["cards"]:
            texts = [card.get("prompt"), card.get("audio_text"), card.get("answer_audio_text")]
            texts += [option.get("label") for option in card.get("options") or []]
            for text in filter(None, texts):
                found.update(words_of(text))
    return found


def write_packs(plans):
    """Pin every clip's place in its pack. Metro joins the clips of the packs inside the app; the others
    are uploaded once and downloaded with their language."""
    md5 = lambda payload: hashlib.md5(payload).hexdigest()
    members, clips = {}, {}
    for language, plan in plans.items():
        first = None if language == "en" else first_unit_words(language)
        clips[language] = {}
        for word in sorted(plan["words"]):
            file = clip_name(language, word)
            payload = (CLIPS / file).read_bytes()
            key = (str(int(md5(file.encode()), 16) % ENGLISH_PACKS) if first is None
                   else f"{language}-unit-1" if word in first else f"{language}-more")
            pack = members.setdefault(key, bytearray())
            clips[language][word] = {"file": file, "pack": key, "offset": len(pack), "size": len(payload), "md5": md5(payload)}
            pack += payload
    packs = {key: {"size": len(members[key]), "md5": md5(members[key]), "sha256": hashlib.sha256(members[key]).hexdigest(),
                   "bundled": not key.endswith("-more")} for key in sorted(members)}
    INDEX.write_text(json.dumps({"packs": packs, "words": clips}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    rows = "\n".join(f"  '{key}': require('../assets/word-audio-packs/word-audio-{key}.bin'),"
                     for key, pack in packs.items() if pack["bundled"])
    TABLE.write_text(f"""// Written by scripts/build_word_audio.py. Metro makes the packs from assets/word-audio.
export const WORD_AUDIO_PACKS: Readonly<Record<string, number>> = {{
{rows}
}};
""", encoding="utf-8", newline="\n")


def meanings(plans):
    row = lambda name, value, depth: f"{'  ' * depth}{json.dumps(name, ensure_ascii=False)}: {value},"
    lines = []
    for language, plan in plans.items():
        lines.append(f"  {language}: {{")
        for help_language in sorted({name for forms in plan["words"].values() for name in forms}):
            lines.append(f"    {help_language}: {{")
            lines += [row(word, json.dumps(forms[help_language], ensure_ascii=False), 3)
                      for word, forms in plan["words"].items() if help_language in forms]
            lines.append("    },")
        lines.append("  },")
    body = "\n".join(lines)
    return f"""// Written by scripts/build_word_audio.py from scripts/word_audio*.json. Do not edit by hand.

export type WordMeanings = Readonly<Record<string, readonly string[]>>;
/**
 * By taught language, then help language: every form a word's meaning takes. wordTaps.ts shows the one the
 * card's own translation uses. Words can be tapped in every course and help language listed here.
 */
export const WORD_MEANINGS: Readonly<Record<string, Readonly<Record<string, WordMeanings>>>> = {{
{body}
}};
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--takes", type=Path, required=True)
    parser.add_argument("--env", type=Path, default=ROOT / "backend" / ".env")
    parser.add_argument("--language", choices=LANGUAGES)
    parser.add_argument("--limit", type=int, help="record only this many words, to audition a voice")
    parser.add_argument("--retry", action="store_true", help="record the words that failed their check again, more plainly")
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    import httpx
    import imageio_ffmpeg

    env = dict(re.findall(r"^([A-Z_]+)=[\"']?(.*?)[\"']?\s*$", args.env.read_text(encoding="utf-8"), re.M))
    plans = {language: load_plan(language) for language in LANGUAGES}
    results = {}
    with httpx.Client(timeout=60) as client, ThreadPoolExecutor(4) as pool:
        for language in [args.language] if args.language else LANGUAGES:
            plan = plans[language]
            words = list(plan["words"])
            if args.limit:
                words = words[:: max(1, len(words) // args.limit)][:args.limit]
            # The English takes came first and stay in the folder itself.
            folder = args.takes if language == "en" else args.takes / language
            folder.mkdir(parents=True, exist_ok=True)
            results[language] = dict(zip(words, pool.map(lambda word: take(client, env, plan, folder, word, args.retry), words)))
            wrong = [word for word, (_, result, _) in results[language].items()
                     if word not in plan["approved_takes"] and not passes(plan, word, result)]
            for word in wrong:
                result = results[language][word][1]
                print(f"CHECK {language} {word}: heard {result['heard']}, score {result['score']}, take {result['seed']}")
            print(f"{language}: {len(words)} words, {len(wrong)} to check, "
                  f"{sum(credits for *_, credits in results[language].values())} credits used now", flush=True)
    if args.language:
        return
    CLIPS.mkdir(parents=True, exist_ok=True)
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    clips = [(path, CLIPS / clip_name(language, word)) for language, takes in results.items() for word, (path, *_) in takes.items()]
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(lambda pair: pair[1].exists() and pair[1].stat().st_mtime >= pair[0].stat().st_mtime or level(ffmpeg, *pair), clips))
    write_packs(plans)
    MEANINGS.write_text(meanings(plans), encoding="utf-8", newline="\n")
    CHECKS.write_text(json.dumps({language: {word: result for word, (_, result, _) in takes.items()} for language, takes in results.items()},
                                 ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
