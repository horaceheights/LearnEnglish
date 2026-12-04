"""A2 English course: registration and the two standards approved with its first build.

User decisions of 2026-12-03, recorded in docs/product/project-guardrails.md
("A2 course"):
- A2 keeps the A1 and A1+ pronunciation marks (30% accuracy, 60% completeness)
  until the user has tried them on the phone.
- From A2 on, a regular -ed / -er / -est form of a known word that keeps the
  word's spelling (stayed, taller, nicest) needs no declaration; a form that
  changes the spelling (studied, stopped, bigger) is still taught or declared.
"""
import json
import re
import unittest
from pathlib import Path

from backend.app.pronunciation_config import normalize_learner_level
from scripts.content_engine.catalog import load_standards
from scripts.content_engine.practice import REGULAR_INFLECTIONS, is_known

ROOT = Path(__file__).resolve().parents[2]


class A2CourseTest(unittest.TestCase):
    def test_registered_after_a1_plus_for_spanish_speakers(self):
        courses = json.loads((ROOT / "backend/courses.json").read_text(encoding="utf-8"))
        ids = [course["id"] for course in courses]
        self.assertEqual(ids.index("a2"), ids.index("a1-plus") + 1)
        a2 = courses[ids.index("a2")]
        self.assertEqual((a2["level"], a2["targetLanguage"], a2["helpLanguages"]), ("A2", "en", ["es"]))
        self.assertEqual(a2["lessonRoot"], "backend/lessons/a2")

    def test_every_lesson_is_level_a2(self):
        lessons = sorted((ROOT / "backend/lessons/a2").glob("unit_*/*.yaml"))
        self.assertTrue(lessons)
        for path in lessons:
            self.assertEqual(json.loads(path.read_text(encoding="utf-8"))["level"], "A2", path.name)

    def test_a2_keeps_the_beginner_pronunciation_marks(self):
        self.assertEqual(normalize_learner_level("A2"), "A1")
        self.assertEqual(normalize_learner_level("a2"), "A1")
        component = (ROOT / "mobile/src/components/PronunciationPractice.tsx").read_text(encoding="utf-8")
        self.assertIn("level.trim().toUpperCase() === 'A2'", component)
        self.assertIn("const passAccuracy = beginnerMarks ? 30 : 65;", component)
        self.assertIn("const minimumCompleteness = beginnerMarks ? 60 : 75;", component)

    def test_a2_builds_on_a1_and_a1_plus(self):
        standards = load_standards(ROOT, "a2")
        self.assertEqual(standards["prior_courses"], ["a1", "a1-plus"])
        self.assertTrue(standards["regular_inflections_known"])
        self.assertNotIn("follows_course", standards)

    def test_regular_inflections_of_known_words_are_known(self):
        known = {"stay", "move", "tall", "nice", "long", "work", "study", "stop", "big", REGULAR_INFLECTIONS}
        for word in ("stayed", "moved", "taller", "nicer", "nicest", "longest", "worked"):
            self.assertTrue(is_known(word, known), word)
        # A spelling change (y -> i, a doubled consonant) still needs teaching or a declaration.
        for word in ("studied", "stopped", "bigger"):
            self.assertFalse(is_known(word, known), word)

    def test_regular_inflections_need_the_course_flag(self):
        known = {"stay", "tall", "nice"}
        for word in ("stayed", "taller", "nicest"):
            self.assertFalse(is_known(word, known), word)

    def test_only_a2_turns_the_rule_on(self):
        self.assertFalse(load_standards(ROOT, "a1-plus").get("regular_inflections_known", False))

    def test_close_personality_words_are_never_options_against_each_other(self):
        # A2 1.6-1.7 (2026-12-03): one photo cannot prove kind against friendly or polite, or shy against
        # quiet or serious, so a wrong option never uses a word of the right answer's group.
        groups = ({"kind", "friendly", "polite"}, {"shy", "quiet", "serious"})
        checked = 0
        for path in sorted((ROOT / "backend/lessons/a2").glob("unit_*/*.yaml")):
            for card in json.loads(path.read_text(encoding="utf-8"))["cards"]:
                correct = set(card.get("correct_option_ids") or [card.get("correct_option_id")])
                right, wrong = set(), set()
                for option in card.get("options") or []:
                    found = set(re.findall(r"[a-z]+", str(option.get("label") or "").lower()))
                    (right if option.get("id") in correct else wrong).update(found)
                for group in groups:
                    if right & group:
                        checked += 1
                        self.assertFalse((wrong & group) - right, f"{path.name} {card.get('slide_id')}")
        self.assertTrue(checked)

    def test_past_learn_cards_show_when_with_a_picture(self):
        # User decision 2026-12-03: a Learn card about a past day shows the photo timeline, and one about
        # years or a stage of life shows the memory bubble (a person today remembering the scene). A year
        # card (born in 2006) keeps its document photo, which shows the year itself.
        past_time = re.compile(r"\b(yesterday|last night|last year|ago|grew up|met|got married)\b|(?:^|[.?!] )when [^?,]+,")
        checked = 0
        for path in sorted((ROOT / "backend/lessons/a2").glob("unit_*/*.yaml")):
            for card in json.loads(path.read_text(encoding="utf-8"))["cards"]:
                text = str(card.get("audio_text") or "").lower()
                if card.get("stage") != "Learn" or not past_time.search(text):
                    continue
                checked += 1
                self.assertTrue(card.get("photo_timeline") or card.get("memory_bubble"),
                                f"{path.name} {card.get('slide_id')}: {text}")
                if card.get("memory_bubble"):
                    self.assertEqual(card["memory_bubble"]["direction"], "past", path.name)
        self.assertGreaterEqual(checked, 20)

    # The person today in each bubble, by photo: every new bubble person is added here with their gender.
    BUBBLE_PEOPLE = {
        "a1plus-unit-1-k05": "female",  # Ana today
        "a1plus-unit-1-f01": "female",  # Ana's grandmother
        "a1plus-unit-1-h03": "female",  # Sofia
        "a2-unit-1-c07": "female",      # Ana's mother today (her face is the crop's focus)
        "a1plus-unit-6-d03": "male",    # Diego
        "a1plus-unit-7-c05": "male",    # Luis
    }

    def test_a_bubble_card_is_voiced_by_the_remembering_persons_gender(self):
        # User decision 2026-12-04: "the voice needs to be of the gender of the person thinking". In an
        # exchange, the answer (the last line) is about that person and takes the voice.
        from backend.app.course_audio_profile import SPEAKER_NARRATORS
        checked = 0
        for path in sorted((ROOT / "backend/lessons/a2").glob("unit_*/*.yaml")):
            for card in json.loads(path.read_text(encoding="utf-8"))["cards"]:
                bubble = card.get("memory_bubble")
                if not bubble:
                    continue
                photo = re.sub(r"-[0-9a-f]{16}\.webp$", "", bubble["person"].rsplit("/", 1)[-1])
                self.assertIn(photo, self.BUBBLE_PEOPLE, f"{path.name} {card['slide_id']}: add {photo} with its gender")
                turns = card.get("audio_turns") or [{"speaker_role": card.get("audio_speaker")}]
                voice = SPEAKER_NARRATORS[turns[-1].get("speaker_role") or "teacher"]
                gender = "female" if voice.startswith("female") else "male" if voice.startswith("male") else voice
                self.assertEqual(gender, self.BUBBLE_PEOPLE[photo], f"{path.name} {card['slide_id']}: {card.get('audio_text')}")
                checked += 1
        self.assertGreaterEqual(checked, 17)


if __name__ == "__main__":
    unittest.main()
