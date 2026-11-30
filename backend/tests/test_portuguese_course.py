import json
from pathlib import Path
import unittest

from backend.app.azure_pronunciation import COURSE_SPEECH_LOCALES
from backend.app.schemas import ChoiceOption, LessonCard

ROOT = Path(__file__).resolve().parents[2]


class PortugueseCourseTests(unittest.TestCase):
    """Brazilian Portuguese A1 (pt-a1), user decision 2026-11-29: ported card by card from the
    Spanish course es-a1, native Brazilian voices, help in English, Spanish, German and French."""

    @classmethod
    def setUpClass(cls):
        from backend.app.data import COURSE_DESCRIPTORS, COURSE_LESSONS
        cls.course = next(c for c in COURSE_DESCRIPTORS if c["id"] == "pt-a1")
        cls.lessons = COURSE_LESSONS["pt-a1"]

    def test_course_teaches_brazilian_portuguese_with_four_help_languages(self):
        self.assertEqual((self.course["targetLanguage"], self.course["speechLocale"], self.course["uiLanguage"]), ("pt", "pt-BR", "en"))
        self.assertEqual(self.course["helpLanguages"], ["en", "es", "de", "fr"])
        self.assertIn("pt-BR", COURSE_SPEECH_LOCALES)

    def test_voices_are_the_auditioned_brazilian_voices(self):
        from backend.app.course_audio_profile import NARRATION_SPEAKER_ROLES, NARRATOR_VOICE_IDS, narrator_for_speaker
        voices = {role: NARRATOR_VOICE_IDS[narrator_for_speaker(role)] for role in ("pt-teacher", "pt-co-teacher", "pt-character")}
        self.assertEqual(voices, {"pt-teacher": "fUAUU80st9SqdYx319Zk", "pt-co-teacher": "xNGAXaCH8MaasNuo7Hr7",
                                  "pt-character": "RGymW84CSmfVugnA5tvA"})
        self.assertNotIn("pt-character", NARRATION_SPEAKER_ROLES)

    def test_every_card_is_portuguese_with_every_help_language(self):
        for lesson in self.lessons.values():
            self.assertEqual(set(lesson.model_extra), {f"{k}_i18n" for k in ("title", "unit_title", "unit_outcome", "lesson_title", "sub_lesson_title", "goal", "speaking_outcome") if getattr(lesson, k)}, lesson.id)
            for card in lesson.cards:
                self.assertEqual(card.target_language, "pt", (lesson.id, card.slide_id))
                if card.spanish_translation:
                    self.assertEqual(set(card.model_extra["spanish_translation_i18n"]), {"es", "de", "fr"}, (lesson.id, card.slide_id))
                for role in [card.audio_speaker, card.answer_audio_speaker, *(t.speaker_role for t in card.audio_turns)]:
                    self.assertTrue(role is None or role.startswith("pt-"), (lesson.id, card.slide_id, role))

    def test_only_the_english_mission_briefings_use_an_english_voice(self):
        # A conversation card's answer otherwise falls back to the neutral English teacher
        # (2026-11-29): every Portuguese line is spoken by a Brazilian voice.
        from backend.app.course_audio_profile import narrator_for_speaker
        for lesson in self.lessons.values():
            for card in lesson.cards:
                for asset in card.audio_assets:
                    if not narrator_for_speaker(asset.speaker_role).startswith("portuguese-"):
                        self.assertEqual(asset.purpose, "mission-intro", (lesson.id, card.slide_id, asset.purpose, asset.text))

    def test_help_translations_survive_the_catalog_and_reject_unknown_languages(self):
        option = ChoiceOption.model_validate({"id": "a", "label": "Um menino", "spanish_translation": "A boy",
                                              "spanish_translation_i18n": {"es": "Un niño", "de": "Ein Junge"}, "stray": 1})
        self.assertEqual(option.model_dump()["spanish_translation_i18n"], {"es": "Un niño", "de": "Ein Junge"})
        self.assertNotIn("stray", option.model_dump())
        with self.assertRaises(ValueError):
            ChoiceOption.model_validate({"id": "a", "spanish_translation": "A boy", "spanish_translation_i18n": {"pt": "Um menino"}})
        self.assertIn("pt", str(LessonCard.model_fields["target_language"].annotation))

    def test_catalog_lists_the_course(self):
        catalogs = json.loads((ROOT / "mobile/src/generated/course-catalogs.json").read_text(encoding="utf-8"))
        entry = next(c for c in catalogs if c["id"] == "pt-a1")
        self.assertEqual((entry["targetLanguage"], entry["helpLanguages"]), ("pt", ["en", "es", "de", "fr"]))


if __name__ == "__main__":
    unittest.main()
