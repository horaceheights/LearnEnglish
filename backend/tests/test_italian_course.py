import json
from pathlib import Path
import re
import unittest

from backend.app.azure_pronunciation import COURSE_SPEECH_LOCALES
from backend.app.pronunciation_scoring import _speech_words
from backend.app.schemas import LessonCard

ROOT = Path(__file__).resolve().parents[2]


class ItalianCourseTests(unittest.TestCase):
    """Italian A1 (it-a1) ports Spanish A1 card by card for English speakers (user, 2026-11-29)."""

    @classmethod
    def setUpClass(cls):
        from backend.app.data import COURSE_DESCRIPTORS, COURSE_LESSONS
        cls.course = next(c for c in COURSE_DESCRIPTORS if c["id"] == "it-a1")
        cls.lessons = COURSE_LESSONS["it-a1"]
        cls.spanish = COURSE_LESSONS["es-a1"]

    def card(self, lesson, slide_id):
        unit = lesson.split(".")[0]
        lesson_obj = self.lessons[f"it-a1-unit-{unit}-lesson-{lesson.replace('.', '-')}"]
        return next(card for card in lesson_obj.cards if card.slide_id == slide_id)

    def test_italian_is_a_target_only_course_with_english_help(self):
        self.assertEqual((self.course["targetLanguage"], self.course["helpLanguages"], self.course["uiLanguage"],
                          self.course["speechLocale"]), ("it", ["en"], "en", "it-IT"))
        self.assertIn("it-IT", COURSE_SPEECH_LOCALES)
        self.assertIn("it", str(LessonCard.model_fields["target_language"].annotation))

    def test_italian_words_with_accents_and_elision_stay_whole(self):
        self.assertEqual(_speech_words("Lui è un bambino. C'è l'uomo."), ["lui", "è", "un", "bambino", "c'è", "l'uomo"])

    def test_every_spanish_lesson_has_its_italian_twin(self):
        spanish = sorted(lid.replace("es-a1-", "it-a1-") for lid in self.spanish)
        self.assertEqual(sorted(self.lessons), spanish)
        for lid, lesson in self.lessons.items():
            twin = self.spanish[lid.replace("it-a1-", "es-a1-")]
            self.assertEqual([c.slide_id for c in lesson.cards], [c.slide_id for c in twin.cards], lid)
            for card, source in zip(lesson.cards, twin.cards):
                self.assertEqual(card.target_language, "it", (lid, card.slide_id))
                # English help and photos are the reviewed Spanish course's own.
                self.assertEqual(card.spanish_translation, source.spanish_translation, (lid, card.slide_id))

    def test_voices_are_the_auditioned_native_italian_voices(self):
        from backend.app.course_audio_profile import NARRATION_SPEAKER_ROLES, NARRATOR_VOICE_IDS, narrator_for_speaker
        voices = {role: NARRATOR_VOICE_IDS[narrator_for_speaker(role)] for role in ("it-teacher", "it-co-teacher", "it-character")}
        self.assertEqual(voices, {"it-teacher": "RXoaSpLaWTEckJgPUBG3", "it-co-teacher": "HuK8QKF35exsCh2e7fLT",
                                  "it-character": "gfKKsLN1k0oYYN9n2dXX"})
        self.assertNotIn("it-character", NARRATION_SPEAKER_ROLES)
        roles = {card.audio_speaker for lesson in self.lessons.values() for card in lesson.cards} - {None}
        self.assertTrue(roles <= {"it-teacher", "it-co-teacher", "it-character"}, roles)

    def test_no_spanish_punctuation_or_spanish_speakers_remain(self):
        for lid, lesson in self.lessons.items():
            for card in lesson.cards:
                for text in (card.prompt, card.audio_text, card.answer_audio_text, *(o.label for o in card.options)):
                    self.assertFalse(re.search(r"[¿¡ñ]", text or ""), (lid, card.slide_id, text))

    def test_first_lesson_teaches_un_and_una_with_lui_and_lei(self):
        self.assertEqual((self.card("1.1", "L1").audio_text, self.card("1.1", "L2").audio_text), ("Un bambino", "Lui è un bambino."))

    def test_construction_tiles_rebuild_the_spoken_sentence(self):
        word = re.compile(r"[^\W\d_]+(?:'[^\W\d_]+)?")
        for lid, lesson in self.lessons.items():
            for card in lesson.cards:
                if card.interaction_type != "complete-sentence":
                    continue
                labels = {o.id: o.label for o in card.options}
                self.assertEqual([labels[i] for i in card.correct_option_ids], word.findall(card.audio_text), (lid, card.slide_id))


if __name__ == "__main__":
    unittest.main()
