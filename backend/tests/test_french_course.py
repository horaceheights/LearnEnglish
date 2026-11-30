import json
from pathlib import Path
import unittest

from backend.app.azure_pronunciation import COURSE_SPEECH_LOCALES
from backend.app.schemas import LessonCard

ROOT = Path(__file__).resolve().parents[2]


class FrenchCourseTests(unittest.TestCase):
    """French course fr-a1 for English speakers (user request 2026-11-29)."""

    @classmethod
    def setUpClass(cls):
        from backend.app.data import COURSE_DESCRIPTORS, COURSE_LESSONS
        cls.course = next(c for c in COURSE_DESCRIPTORS if c["id"] == "fr-a1")
        cls.lessons = COURSE_LESSONS["fr-a1"]
        cls.spanish = COURSE_LESSONS["es-a1"]

    def card(self, lesson_id, slide_id):
        return next(card for card in self.lessons[lesson_id].cards if card.slide_id == slide_id)

    def test_french_speech_scoring_and_cards_are_accepted(self):
        self.assertIn("fr-FR", COURSE_SPEECH_LOCALES)
        self.assertIn("fr", str(LessonCard.model_fields["target_language"].annotation))
        self.assertEqual((self.course["speechLocale"], self.course["uiLanguage"], self.course["helpLanguages"]), ("fr-FR", "en", ["en"]))

    def test_french_voices_are_the_auditioned_native_voices(self):
        from backend.app.course_audio_profile import NARRATION_SPEAKER_ROLES, NARRATOR_VOICE_IDS, narrator_for_speaker
        voices = {role: NARRATOR_VOICE_IDS[narrator_for_speaker(role)] for role in ("fr-teacher", "fr-co-teacher", "fr-character")}
        self.assertEqual(voices, {"fr-teacher": "txtf1EDouKke753vN8SL", "fr-co-teacher": "aQROLel5sQbj1vuIVi6B",
                                  "fr-character": "O31r762Gb3WFygrEOGh0"})
        self.assertNotIn("fr-character", NARRATION_SPEAKER_ROLES)

    def test_every_spanish_lesson_has_its_french_counterpart(self):
        ported = {lesson_id.replace("es-a1-", "fr-a1-", 1) for lesson_id in self.spanish}
        self.assertEqual(set(self.lessons), ported)
        for lesson_id, lesson in self.lessons.items():
            source = self.spanish[lesson_id.replace("fr-a1-", "es-a1-", 1)]
            self.assertEqual([c.slide_id for c in lesson.cards], [c.slide_id for c in source.cards], lesson_id)
            for card in lesson.cards:
                self.assertEqual(card.target_language, "fr", (lesson_id, card.slide_id))
                self.assertNotIn(card.audio_speaker, {"es-teacher", "es-co-teacher", "es-character"}, (lesson_id, card.slide_id))

    def test_french_says_c_est_for_a_person_and_keeps_spanish_out(self):
        self.assertEqual(self.card("fr-a1-unit-1-lesson-1-1", "L2").audio_text, "C'est un garçon.")
        text = " ".join(c.audio_text or "" for l in self.lessons.values() for c in l.cards)
        for spanish in ("¿", "¡", "ñ", " está ", " niño"):
            self.assertNotIn(spanish, text)
        self.assertNotRegex(text, r"\b(Il|Elle) est (un|une) ")

    def test_only_courses_for_english_speakers_run_in_english(self):
        courses = json.loads((ROOT / "backend/courses.json").read_text(encoding="utf-8"))
        self.assertEqual({c["id"] for c in courses if c.get("uiLanguage") == "en"} >= {"de-a1", "es-a1", "es-a1-plus", "fr-a1"}, True)


if __name__ == "__main__":
    unittest.main()
