"""What Neo needs to review one unit: its words, its photos and how he announces it. Read by neo_pilot_agent.py.

Unit 1 of each A1 course keeps the content approved in the comparison demo (scripts/neo_demo). Every other unit is
read from the course catalog the app ships, so a new unit needs only its topic here.
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).with_name("neo_demo")))
import courses  # noqa: E402
import neo_common as demo  # noqa: E402

CONTENT_LIMIT = 7000

# (level, catalog, unit id before the number) of each language Neo teaches, in the order learners take them.
LEVELS = {
    "en": [("A1", "a1-course.json", "unit-"), ("A1+", "a1-plus-course.json", "a1plus-unit-"), ("A2", "a2-course.json", "a2-unit-")],
    "es": [("A1", "es-a1-course.json", "es-a1-unit-"), ("A1+", "es-a1-plus-course.json", "es-a1-plus-unit-")],
    **{code: [("A1", f"{code}-a1-course.json", f"{code}-a1-unit-")] for code in ("de", "fr", "pt", "it")},
}
# How Neo names a unit in his greeting, in each help language. The courses share one plan, so a level's unit has one topic.
TOPICS = {
    ("A1", 1): ("personas, familia y acciones", "people, family and actions"),
    ("A1", 2): ("lugares, cosas, números y colores", "places, things, numbers and colors"),
    ("A1", 3): ("tú, yo y otras personas", "you, me and other people"),
    ("A1", 4): ("la casa y la vida diaria", "home and daily life"),
    ("A1", 5): ("comida, bebidas y compras", "food, drinks and shopping"),
    ("A1", 6): ("cómo moverte por la ciudad", "getting around town"),
    ("A1", 7): ("el cuerpo, la ropa y el tiempo libre", "the body, clothes and free time"),
    ("A1+", 1): ("personas, familia y hábitos", "people, family and habits"),
    ("A1+", 2): ("lugares, cosas y cómo describirlas", "places, things and how to describe them"),
    ("A1+", 3): ("conocer personas y hablar de ellas", "meeting people and talking about them"),
    ("A1+", 4): ("la vida en casa, hoy y ayer", "life at home, today and yesterday"),
    ("A1+", 5): ("comida, bebidas y compras", "food, drinks and shopping"),
    ("A1+", 6): ("la ciudad y los viajes", "the city and traveling"),
    ("A1+", 7): ("necesidades, planes y tiempo libre", "needs, plans and free time"),
    ("A2", 1): ("personas, familia e historias de vida", "people, family and life stories"),
}
# German Unit 1 teaches no family words yet.
OWN_TOPICS = {"de-a1-unit-1": ("personas y acciones", "people and actions")}

# A word card is a photo Neo can ask "What is this?" about when it names one thing with its article.
ARTICLES = {
    "en": "a an the", "es": "un una el la los las", "de": "ein eine der die das", "fr": "un une le la les du des",
    "pt": "um uma o a os as", "it": "un una uno il lo la i gli le",
}
NOT_A_THING = {"a little", "un poco", "un peu", "un po'", "um pouco"}


def intro(level: str, number: int, unit_id: str) -> dict:
    """"la Unidad 2: lugares, cosas…" in each help language, spoken inside Neo's greeting."""
    topic = OWN_TOPICS.get(unit_id) or TOPICS.get((level, number))
    if not topic:
        raise SystemExit(f"{unit_id} has no topic yet: add ({level!r}, {number}) to TOPICS in scripts/neo_units.py.")
    return {"es": f"la Unidad {number}: {topic[0]}", "en": f"Unit {number}: {topic[1]}"}


def statement(text: str) -> str:
    """The text without its questions: "What is it? It is a book." leaves the answer."""
    return " ".join(part for part in re.findall(r"[^.!?]+[.!?]*", text) if not part.rstrip().endswith("?")).strip()


def names_a_thing(text: str, language: str) -> bool:
    plain = text.strip().rstrip(".").lower().replace("’", "'")
    if plain in NOT_A_THING or "?" in text:
        return False
    return (len(plain.split()) == 2 and plain.split()[0] in ARTICLES[language].split()) or bool(re.fullmatch(r"(l'|un')\S+", plain))


def learn_photos(lesson: dict):
    """(photo, text) as the learner sees them: a card in several voices shows each voice's own photo.

    "How is the weather today? It is sunny." asks over the visitor and answers over the sunny park, so the
    question goes with the photo of its answer. Two statements on two photos are two photos to ask about.
    """
    for card in lesson.get("cards", []):
        options = card.get("options") or []
        if card.get("stage") != "Learn" or len(options) != 1 or not options[0].get("image_url") or not card.get("audio_text"):
            continue
        own, shown, question = options[0]["image_url"], [], ""
        for turn in card.get("audio_turns") or [{"text": card["audio_text"]}]:
            url, text = (turn.get("image_url") or own).split("?")[0], f"{question} {turn['text']}".strip()
            question = text if text.endswith("?") else ""
            if question:
                continue
            if shown and shown[-1][0] == url:
                shown[-1] = (url, f"{shown[-1][1]} {text}")
            else:
                shown.append((url, text))
        yield from shown
        if question:
            yield own.split("?")[0], question


def taught_photos(lesson: dict, language: str) -> dict[str, list[str]]:
    """What a lesson's Learn cards say about each photo Neo can ask about; an answer carries the question before it."""
    photos: dict[str, list[str]] = {}
    question = ""
    for url, text in learn_photos(lesson):
        answer = statement(text)
        if text.endswith("?") or not answer:
            question = text
            continue
        shown = f"{question} {text}" if question and "?" not in text else text
        # A bare "Yes, please." or "On" says nothing by itself; after its question a full answer does.
        if (len(answer.split()) >= 3 or ("?" in shown and answer[-1] in ".!") or names_a_thing(text, language)) and shown not in photos.setdefault(url, []):
            photos[url].append(shown)
        question = ""
    return {url: texts for url, texts in photos.items() if texts and (demo.PHOTO_IMAGE_DIR / url.split("/")[-1]).is_file()}


def photo_choices(unit: list[dict], language: str) -> list[list[dict]]:
    """For each lesson, the photos a call may show. The review's photos serve only a unit whose lessons give too few."""
    per_lesson = [(lesson["id"], taught_photos(lesson, language)) for lesson in unit]
    known: dict[str, list[str]] = {}
    for _, photos in per_lesson:
        for url, texts in photos.items():
            known.setdefault(url, []).extend(text for text in texts if text not in known.get(url, []))
    groups = [(lesson_id, [{"url": url, "shows": " / ".join(known[url])} for url in photos]) for lesson_id, photos in per_lesson if photos]
    lessons = [photos for lesson_id, photos in groups if "review" not in lesson_id]
    return lessons if len(lessons) >= demo.PHOTO_COUNT else [photos for _, photos in groups]


def content(unit: list[dict], header: str) -> str:
    """Every lesson's words and sentences. A long unit gives fewer sentences per lesson, never fewer lessons."""
    for most in range(24, 0, -1):
        parts = [header]
        for lesson in unit:
            sentences = list(dict.fromkeys(text for _, text in courses.learn_cards(lesson)))
            if sentences:
                parts.append(f"Lesson: {lesson.get('sub_lesson_title') or lesson['title']}\n  Sentences: {' | '.join(sentences[:most])}")
        text = "\n".join(parts)
        if len(text) <= CONTENT_LIMIT:
            return text
    raise SystemExit(f"{unit[0]['unit_id']} does not fit in {CONTENT_LIMIT} characters.")


def units(language: str) -> dict[str, dict]:
    """Every unit of a language but the A1 course's first, which neo_pilot_agent.py takes from the demo."""
    out: dict[str, dict] = {}
    before: list[str] = []
    name = courses.COURSES[language]["target"][0]
    for level, catalog, prefix in LEVELS[language]:
        found: dict[str, list[dict]] = {}
        for lesson in courses._catalog(catalog):
            found.setdefault(lesson["unit_id"], []).append(lesson)
        for unit_id, unit in found.items():
            number = int(unit_id.removeprefix(prefix))
            topic = intro(level, number, unit_id)
            if (level, number) != ("A1", 1):
                header = f"Course level: {level}. Earlier units the learner has studied: {'; '.join(before)}."
                out[unit_id] = {"course": language, "unit_title": f"{name} {level}, {topic['en']}", "unit_content": content(unit, header),
                                "intro": topic, "lessons": photo_choices(unit, language)}
            before.append(f"{level} {topic['en']}")
    return out
