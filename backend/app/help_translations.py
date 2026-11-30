"""Help text in further help languages (multilingual phase 5, 2026-11-30).

A course's reviewed lesson files keep their help text in the course's default
help language. Each further help language has one file per course,
``backend/help_translations/<course>/<lang>.yaml``, mapping every default
help string to its translation, with optional per-lesson overrides where the
same source needs a different translation in context. Lesson files and their
review records are never rewritten.

Delivery adds ``<field>_i18n: {<lang>: ...}`` beside each help field, the shape
``localizeLesson`` (mobile/src/helpLanguage.ts) applies on the device. The
backend lesson API and the Preview catalog exporter use the same functions, so
both channels carry the same text.
"""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Any, Iterator

import yaml

HELP_ROOT = Path(__file__).resolve().parents[1] / "help_translations"
I18N_SUFFIX = "_i18n"

# Keys that hold help text wherever they appear.
HELP_FIELDS = frozenset({
    "spanish_translation", "instruction_es", "label_es", "context_es",
    "briefing", "objectives", "objective", "completion_message", "completion_title",
    "goal", "unit_title", "lesson_title", "sub_lesson_title",
})
# Keys that hold help text only on the lesson, its mission and mission chapters;
# an option's `label` is target-language text and is never translated.
NAMED_FIELDS = frozenset({"title", "label"})


@lru_cache(maxsize=None)
def translation_table(course_id: str, language: str) -> dict[str, Any] | None:
    path = HELP_ROOT / course_id / f"{language}.yaml"
    if not path.exists():
        return None
    data = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    if data.get("course") != course_id or data.get("language") != language:
        raise ValueError(f"{path} names another course or language")
    return {"strings": dict(data.get("strings") or {}), "overrides": dict(data.get("overrides") or {})}


def help_languages_with_tables(course_id: str) -> list[str]:
    folder = HELP_ROOT / course_id
    return sorted(path.stem for path in folder.glob("*.yaml")) if folder.is_dir() else []


def _help_values(obj: dict[str, Any], named: bool) -> Iterator[tuple[str, list[str]]]:
    for key, value in obj.items():
        if key.endswith(I18N_SUFFIX) or not (key in HELP_FIELDS or (named and key in NAMED_FIELDS)):
            continue
        texts = value if isinstance(value, list) else [value]
        texts = [text for text in texts if isinstance(text, str) and text]
        if texts:
            yield key, texts


def _walk(obj: Any, named: bool, visit) -> None:
    if isinstance(obj, list):
        for item in obj:
            _walk(item, named, visit)
        return
    if not isinstance(obj, dict):
        return
    visit(obj, named)
    for key, value in list(obj.items()):
        if key.endswith(I18N_SUFFIX):
            continue
        _walk(value, key in {"mission", "chapters"}, visit)


def lesson_help_strings(payload: dict[str, Any]) -> list[str]:
    """Every help string a lesson payload shows, in order, with repeats."""
    found: list[str] = []
    _walk(payload, True, lambda obj, named: [found.extend(texts) for _, texts in _help_values(obj, named)])
    return found


def translate(text: str, table: dict[str, Any], lesson_id: str) -> str | None:
    override = (table["overrides"].get(lesson_id) or {}).get(text)
    return override if override is not None else table["strings"].get(text)


def apply_help_translations(payload: dict[str, Any], course_id: str) -> dict[str, Any]:
    """Adds `<field>_i18n` for every help language with a table. A help language
    whose translation is still missing has no entry in the map, so the device
    hides that text instead of showing another language (project guardrails)."""
    lesson_id = str(payload.get("id", ""))
    tables = {lang: translation_table(course_id, lang) for lang in help_languages_with_tables(course_id)}

    def visit(obj: dict[str, Any], named: bool) -> None:
        for key, texts in list(_help_values(obj, named)):
            entries = {}
            for lang, table in tables.items():
                translated = [translate(text, table, lesson_id) for text in texts]
                if all(item is not None for item in translated):
                    entries[lang] = translated if isinstance(obj[key], list) else translated[0]
            # A lesson file may carry its own `_i18n` map (schemas.HelpTextModel);
            # its entries win over the course file's.
            authored = obj.get(f"{key}{I18N_SUFFIX}")
            obj[f"{key}{I18N_SUFFIX}"] = {**entries, **(authored if isinstance(authored, dict) else {})}

    if tables:
        _walk(payload, True, visit)
    return payload


def summary_help_translations(summary: dict[str, Any], course_id: str) -> dict[str, Any]:
    """The same for a lesson list entry (course home titles and description)."""
    tables = {lang: translation_table(course_id, lang) for lang in help_languages_with_tables(course_id)}
    lesson_id = str(summary.get("id", ""))
    for key in ("title", "unit_title", "lesson_title", "sub_lesson_title", "description"):
        text = summary.get(key)
        if not isinstance(text, str) or not text:
            continue
        entries = {lang: value for lang, table in tables.items()
                   if (value := translate(text, table, lesson_id)) is not None}
        if entries:
            summary[f"{key}{I18N_SUFFIX}"] = entries
    return summary


def missing_help_translations(payloads: list[dict[str, Any]], course_id: str, language: str) -> list[tuple[str, str]]:
    """(lesson id, source text) for every help string without a translation,
    either in the course file or authored in the lesson file itself."""
    table = translation_table(course_id, language) or {"strings": {}, "overrides": {}}
    missing: list[tuple[str, str]] = []
    for payload in payloads:
        lesson_id = str(payload.get("id", ""))

        def visit(obj: dict[str, Any], named: bool) -> None:
            for key, texts in _help_values(obj, named):
                authored = obj.get(f"{key}{I18N_SUFFIX}")
                if isinstance(authored, dict) and authored.get(language):
                    continue
                missing.extend((lesson_id, text) for text in texts if translate(text, table, lesson_id) is None)

        _walk(payload, True, visit)
    return list(dict.fromkeys(missing))
