"""A course's mission instructions name only its own target language.

Courses are ported card by card from one another (Spanish from German, French from
Spanish), so a ported instruction such as "Listen to the German clue" can survive in
the Spanish course. Learners read these instructions, so they must name the language
they are learning.
"""
import json
import re
from pathlib import Path

LESSONS = Path(__file__).resolve().parents[1] / "lessons"
COURSE_LANGUAGES = {
    "de_a1": "German",
    "es_a1": "Spanish",
    "es_a1_plus": "Spanish",
    "fr_a1": "French",
    "it_a1": "Italian",
    "pt_a1": "Portuguese",
}
LANGUAGE_NAMES = ("German", "Spanish", "French", "Portuguese", "Italian")


def instruction_texts(value):
    if isinstance(value, dict):
        for key, item in value.items():
            if key.startswith("instruction") and isinstance(item, str):
                yield item
            else:
                yield from instruction_texts(item)
    elif isinstance(value, list):
        for item in value:
            yield from instruction_texts(item)


def test_mission_instructions_name_the_course_language():
    problems = []
    for folder, own in COURSE_LANGUAGES.items():
        others = [name for name in LANGUAGE_NAMES if name != own]
        pattern = re.compile(r"\b(" + "|".join(others) + r")\b")
        lesson_files = sorted((LESSONS / folder).rglob("*.yaml"))
        assert lesson_files, folder
        for path in lesson_files:
            lesson = json.loads(path.read_text(encoding="utf-8"))
            for text in instruction_texts(lesson):
                if pattern.search(text):
                    problems.append(f"{path.relative_to(LESSONS)}: {text}")
    assert not problems, "\n".join(problems)
