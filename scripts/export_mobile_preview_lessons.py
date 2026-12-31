from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

try:
    from scripts.a1_media_runtime_contracts import (
        OPTION_MEDIA_VARIANTS,
        TWO_CARD_ACTION_POSTERS,
        course_browser_media_usages,
    )
except ModuleNotFoundError:  # Direct `python scripts/...` execution.
    from a1_media_runtime_contracts import (
        OPTION_MEDIA_VARIANTS,
        TWO_CARD_ACTION_POSTERS,
        course_browser_media_usages,
    )
from lesson_asset_sync import copy_lesson_image_if_changed
from lesson_image_packs import write_index


ROOT = Path(__file__).resolve().parents[1]
BACKEND_ROOT = ROOT / "backend"
OUTPUT_ROOT = ROOT / "mobile" / "src" / "generated"
LESSON_IMAGE_ROOT = ROOT / "Lessons" / "Lesson1" / "images"
MOBILE_IMAGE_ROOT = ROOT / "mobile" / "assets" / "lesson-assets"
FRONTEND_IMAGE_ROOT = ROOT / "frontend" / "public" / "lesson-assets"
IMAGE_SOURCE_PATH = ROOT / "mobile" / "src" / "lessonImageSources.ts"
COURSE_MENU_IMAGE_NAMES = {
    "family_all_members.webp",
    "place_park.webp",
    "a1_ana.webp",
    "a1_home.webp",
    "a1_apple.webp",
    "a1_station.webp",
}

sys.path.insert(0, str(BACKEND_ROOT))

from app.data import ALL_LESSONS as LESSONS  # noqa: E402
from app.data import COURSE_DESCRIPTORS, COURSE_LESSONS  # noqa: E402
from app.data import LESSONS as A1_LESSONS  # noqa: E402
from app.data import LESSON_COURSES  # noqa: E402
from app.help_translations import apply_help_translations, summary_help_translations  # noqa: E402


def model_payload(model: object) -> dict[str, object]:
    if hasattr(model, "model_dump"):
        payload = model.model_dump(mode="json")  # type: ignore[no-any-return, union-attr]
    else:
        payload = json.loads(model.json())  # type: ignore[no-any-return, union-attr]
    for card in payload.get("cards", []):
        if card.get("spanish_translation") is None:
            card.pop("spanish_translation", None)
        if not card.get("correct_option_ids"):
            card.pop("correct_option_ids", None)
        if not card.get("audio_turns"):
            card.pop("audio_turns", None)
        if not card.get("answer_audio_turns"):
            card.pop("answer_audio_turns", None)
    # Further help languages (phase 5), as the backend lesson API delivers them.
    course_id = LESSON_COURSES.get(str(payload.get("id")))
    return apply_help_translations(payload, course_id) if course_id else payload


def export_lesson(lesson_id: str) -> Path:
    lesson = LESSONS.get(lesson_id)
    if lesson is None:
        raise SystemExit(f"Unknown lesson: {lesson_id}")

    OUTPUT_ROOT.mkdir(parents=True, exist_ok=True)
    destination = OUTPUT_ROOT / f"{lesson_id}.json"
    destination.write_text(
        json.dumps(model_payload(lesson), ensure_ascii=True, indent=2) + "\n",
        encoding="utf-8",
    )
    return destination


def export_course(lesson_ids: list[str], destination: Path | None = None) -> Path:
    destination = destination or OUTPUT_ROOT / "all-courses.json"
    destination.write_text(
        json.dumps(
            [model_payload(LESSONS[lesson_id]) for lesson_id in lesson_ids],
            ensure_ascii=True,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    return destination


def _image_name(url: object) -> str:
    name = Path(str(url or "").split("?", 1)[0].split("#", 1)[0]).name
    return name if name.endswith(".webp") else ""


def lesson_images(lesson: object) -> tuple[set[str], set[str]]:
    """Every still a lesson shows, and the subset used as answer options."""
    names: set[str] = set()
    option_names: set[str] = set()
    mission = getattr(lesson, "mission", None)
    kickoff_name = _image_name(getattr(mission, "kickoff_image_url", "") or "")
    if kickoff_name:
        names.add(kickoff_name)
    for card in lesson.cards:
        completion_scene = getattr(getattr(card, "mission_game", None), "completion_scene", None)
        paths = [
            card.prompt_image_url,
            completion_scene.image_url if completion_scene else "",
            *(option.image_url for option in card.options),
            # A two-part line shows each picture choice as a photo pair (2026-12-29).
            *(getattr(option, "lead_image_url", None) or "" for option in card.options),
            *(turn.image_url for turn in card.audio_turns),
            *(turn.image_url for turn in card.answer_audio_turns),
            *(turn.image_url for turn in card.success_audio_turns),
        ]
        timeline = getattr(card, "photo_timeline", None)
        if timeline:
            # A Learn photo timeline shows all three of its days (2026-11-29).
            paths += [timeline.yesterday, timeline.today, timeline.tomorrow]
        bubble = getattr(card, "memory_bubble", None)
        if bubble:
            # A memory bubble shows its scene and the person today (2026-12-03).
            paths += [bubble.scene, bubble.person]
        names.update(name for name in map(_image_name, paths) if name)
        option_names.update(name for name in (_image_name(option.image_url) for option in card.options) if name)
    return names, option_names


def lesson_image_names() -> list[str]:
    names: set[str] = set(COURSE_MENU_IMAGE_NAMES)
    option_names: set[str] = set()
    for lesson in LESSONS.values():
        lesson_names, lesson_options = lesson_images(lesson)
        names.update(lesson_names)
        option_names.update(lesson_options)
    names.update(
        variant for source, variant in OPTION_MEDIA_VARIANTS.items() if source in option_names
    )
    names.update(TWO_CARD_ACTION_POSTERS.values())
    # The historical A1 thumbnail map remains exact. Other registered courses
    # derive thumbnails from their first authored image, already collected above.
    browser_lessons = [model_payload(lesson) for lesson in A1_LESSONS.values()]
    names.update(
        usage["rendered_filename"]
        for usage in course_browser_media_usages(browser_lessons)
    )
    return sorted(names)


def lesson_image_memberships(names: list[str]) -> dict[str, list[str] | None]:
    """Which courses use each still (multilingual phase 4, user decision 2026-11-29).
    Stills in any course's first unit, and art no lesson owns (menu, thumbnails,
    video posters), map to ``None``: the core that always ships inside the app.
    Everything else is downloaded per course over Wi-Fi."""
    usage: dict[str, set[str]] = {}
    core: set[str] = set()
    for course_id, lesson_ids in COURSE_LESSONS.items():
        lesson_ids = list(lesson_ids)
        first_unit = getattr(LESSONS[lesson_ids[0]], "unit_id", None) if lesson_ids else None
        for lesson_id in lesson_ids:
            lesson = LESSONS[lesson_id]
            lesson_names, _ = lesson_images(lesson)
            for name in lesson_names:
                usage.setdefault(name, set()).add(course_id)
            if getattr(lesson, "unit_id", None) == first_unit:
                core.update(lesson_names)
    for source, variant in OPTION_MEDIA_VARIANTS.items():
        if source in core:
            core.add(variant)
        elif source in usage:
            usage.setdefault(variant, set()).update(usage[source])
    return {name: None if name in core or name not in usage else sorted(usage[name]) for name in names}


def catalog_bytes(path: Path) -> bytes:
    """A course catalog as Git stores it (LF), so every checkout hashes the same bytes."""
    return path.read_bytes().replace(b"\r\n", b"\n")


def write_content_index() -> Path:
    """What the device downloads (multilingual phase 4, PR 4, 2026-11-29): each
    course's catalog (Preview only) and, for every lesson, the downloadable image
    packs it needs before it opens. Pinned in the app; no remote manifest is trusted."""
    import hashlib

    packs_index = json.loads((OUTPUT_ROOT / "bundled-image-packs.json").read_text(encoding="utf-8"))
    catalogs = {}
    for descriptor in COURSE_DESCRIPTORS:
        data = catalog_bytes(ROOT / descriptor["catalogPath"])
        catalogs[descriptor["id"]] = {
            "path": descriptor["catalogPath"], "size": len(data),
            "sha256": hashlib.sha256(data).hexdigest(), "md5": hashlib.md5(data).hexdigest(),
        }
    lessons = {}
    for lesson_id, lesson in LESSONS.items():
        names, option_names = lesson_images(lesson)
        names |= {OPTION_MEDIA_VARIANTS[name] for name in option_names if name in OPTION_MEDIA_VARIANTS}
        missing = sorted(name for name in names if name not in packs_index["images"])
        if missing:
            raise SystemExit(f"{lesson_id} uses unpacked images: {', '.join(missing)}")
        packs = {packs_index["images"][name]["pack"] for name in names}
        lessons[lesson_id] = sorted(
            key for key in packs if not packs_index["groups"][packs_index["packs"][key]["group"]]["bundled"]
        )
    sequence = [
        summary_help_translations(
            {"id": lesson_id, "course_id": descriptor["id"], "title": LESSONS[lesson_id].title,
             "sub_lesson_id": getattr(LESSONS[lesson_id], "sub_lesson_id", None),
             "sub_lesson_title": getattr(LESSONS[lesson_id], "sub_lesson_title", None)},
            descriptor["id"])
        for descriptor in COURSE_DESCRIPTORS for lesson_id in COURSE_LESSONS[descriptor["id"]]
    ]
    destination = OUTPUT_ROOT / "content-index.json"
    destination.write_text(json.dumps({"version": 1, "catalogs": catalogs, "lessons": lessons},
                                      indent=2, sort_keys=True) + "\n", encoding="utf-8")
    # The result screen's next lesson, in every channel, without the full catalog.
    (OUTPUT_ROOT / "course-lesson-sequence.json").write_text(
        json.dumps(sequence, ensure_ascii=True, indent=2) + "\n", encoding="utf-8")
    return destination


def export_lesson_images() -> int:
    names = lesson_image_names()
    missing = [name for name in names if not (LESSON_IMAGE_ROOT / name).is_file()]
    if missing:
        raise SystemExit(f"Missing canonical lesson images: {', '.join(missing)}")

    MOBILE_IMAGE_ROOT.mkdir(parents=True, exist_ok=True)
    FRONTEND_IMAGE_ROOT.mkdir(parents=True, exist_ok=True)
    for name in names:
        source = LESSON_IMAGE_ROOT / name
        copy_lesson_image_if_changed(source, MOBILE_IMAGE_ROOT / name)
        copy_lesson_image_if_changed(source, FRONTEND_IMAGE_ROOT / name)

    write_index(ROOT / "mobile", names, lesson_image_memberships(names))
    option_variants = "\n".join(
        f"  '{source}': '{variant}'," for source, variant in OPTION_MEDIA_VARIANTS.items()
    )
    IMAGE_SOURCE_PATH.write_text(
        "import type { ImageSourcePropType } from 'react-native';\n\n"
        "import { absoluteMediaUrl } from './config';\n"
        "import { packedLessonImageSource } from './packedLessonImages';\n\n"
        "// Generated by scripts/export_mobile_preview_lessons.py. Every required\n"
        "// still travels in the offline packs referenced by lessonImagePacks.ts.\n"
        "const OPTION_MEDIA_VARIANTS: Record<string, string> = {\n"
        f"{option_variants}\n"
        "};\n\n"
        "function imageFilename(imageUrl: string): string {\n"
        "  const cleanPath = imageUrl.split(/[?#]/, 1)[0];\n"
        "  return cleanPath.slice(cleanPath.lastIndexOf('/') + 1);\n"
        "}\n\n"
        "export function lessonImageSource(imageUrl: string): ImageSourcePropType {\n"
        "  return packedLessonImageSource(imageFilename(imageUrl)) ?? { uri: absoluteMediaUrl(imageUrl) };\n"
        "}\n\n"
        "export function lessonOptionImageSource(imageUrl: string): ImageSourcePropType {\n"
        "  const filename = imageFilename(imageUrl);\n"
        "  const optionFilename = OPTION_MEDIA_VARIANTS[filename] ?? filename;\n"
        "  return packedLessonImageSource(optionFilename) ?? { uri: absoluteMediaUrl(imageUrl) };\n"
        "}\n",
        encoding="utf-8",
    )
    return len(names)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Export reviewed backend lessons for the Expo Preview app."
    )
    parser.add_argument(
        "--lesson-id",
        action="append",
        dest="lesson_ids",
        default=[],
        help="Lesson ID to export. May be supplied more than once.",
    )
    args = parser.parse_args()
    lesson_ids = args.lesson_ids or [lesson.id for lesson in LESSONS.values()]

    for lesson_id in lesson_ids:
        destination = export_lesson(lesson_id)
        print(destination.relative_to(ROOT))
    # A scoped lesson export must never replace a complete registered catalog.
    for descriptor in COURSE_DESCRIPTORS:
        export_course(list(COURSE_LESSONS[descriptor["id"]]), ROOT / descriptor["catalogPath"])
    course_destination = export_course(list(LESSONS))
    (OUTPUT_ROOT / "course-catalogs.json").write_text(json.dumps([
        {"id": descriptor["id"], "level": descriptor["level"], "title": descriptor["title"],
         # The language a course teaches, and the help languages whose
         # content is complete (docs/product/multilingual-architecture.md).
         "targetLanguage": descriptor["targetLanguage"],
         "helpLanguages": list(descriptor["helpLanguages"]),
         # Only a course that speaks another language declares its speech
         # locale; the English courses keep the backend's default.
         **({"speechLocale": descriptor["speechLocale"]} if descriptor.get("speechLocale") else {}),
         # A course for English speakers runs its app screens in English;
         # courses without a uiLanguage keep the Spanish app shell.
         **({"uiLanguage": descriptor["uiLanguage"]} if descriptor.get("uiLanguage") else {}),
         "lessonIds": list(COURSE_LESSONS[descriptor["id"]])}
        for descriptor in COURSE_DESCRIPTORS
    ], ensure_ascii=True, indent=2) + "\n", encoding="utf-8")
    print(course_destination.relative_to(ROOT))
    image_count = export_lesson_images()
    print(f"Bundled {image_count} required lesson images for Expo Preview.")
    print(write_content_index().relative_to(ROOT))


if __name__ == "__main__":
    main()
