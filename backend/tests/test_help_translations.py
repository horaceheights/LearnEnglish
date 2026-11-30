import copy
import unittest

from backend.app.help_translations import (
    HELP_ROOT,
    apply_help_translations,
    help_languages_with_tables,
    lesson_help_strings,
    missing_help_translations,
    summary_help_translations,
    translation_table,
)


class HelpTranslationTests(unittest.TestCase):
    """Further help languages (multilingual phase 5, 2026-11-30): one translation
    file per course and language beside the reviewed lesson files."""

    @classmethod
    def setUpClass(cls):
        from backend.app.data import COURSE_DESCRIPTORS, COURSE_LESSONS
        cls.descriptors = COURSE_DESCRIPTORS
        cls.payloads = {course: [lesson.model_dump(mode="json") for lesson in lessons.values()]
                        for course, lessons in COURSE_LESSONS.items()}

    def german_lesson(self, lesson_id="de-a1-unit-1-lesson-1-1"):
        return copy.deepcopy(next(p for p in self.payloads["de-a1"] if p["id"] == lesson_id))

    def test_help_fields_get_translations_and_target_text_does_not(self):
        lesson = apply_help_translations(self.german_lesson(), "de-a1")
        self.assertEqual(lesson["sub_lesson_title_i18n"], {"es": "Conoce a las personas"})
        self.assertEqual(lesson["unit_title_i18n"], {"es": "Unidad 1: Personas y acciones"})
        card = next(card for card in lesson["cards"] if card.get("spanish_translation") == "A boy")
        self.assertEqual(card["spanish_translation_i18n"], {"es": "Un niño"})
        for card in lesson["cards"]:
            self.assertNotIn("prompt_i18n", card)
            for option in card["options"]:
                self.assertNotIn("label_i18n", option)

    def test_mission_text_is_translated(self):
        mission = next(p for p in self.payloads["de-a1"] if p.get("mission"))
        lesson = apply_help_translations(copy.deepcopy(mission), "de-a1")
        self.assertIn("es", lesson["mission"]["title_i18n"])
        self.assertIn("es", lesson["mission"]["label_i18n"])
        self.assertEqual(len(lesson["mission"]["objectives_i18n"]["es"]), len(lesson["mission"]["objectives"]))
        for chapter in lesson["mission"]["chapters"]:
            self.assertIn("es", chapter["title_i18n"])

    def test_a_missing_translation_has_no_entry_so_the_device_hides_it(self):
        lesson = self.german_lesson()
        lesson["cards"][0]["spanish_translation"] = "A sentence nobody translated."
        card = apply_help_translations(lesson, "de-a1")["cards"][0]
        self.assertEqual(card["spanish_translation_i18n"], {})

    def test_a_lesson_files_own_translation_wins(self):
        lesson = self.german_lesson()
        card = next(card for card in lesson["cards"] if card.get("spanish_translation") == "A boy")
        card["spanish_translation_i18n"] = {"es": "Un muchacho", "fr": "Un garçon"}
        apply_help_translations(lesson, "de-a1")
        self.assertEqual(card["spanish_translation_i18n"], {"es": "Un muchacho", "fr": "Un garçon"})

    def test_lesson_overrides_win(self):
        table = translation_table("de-a1", "es")
        lesson_id = "de-a1-unit-1-lesson-1-1"
        table["overrides"][lesson_id] = {"A boy": "Un chico"}
        try:
            lesson = apply_help_translations(self.german_lesson(lesson_id), "de-a1")
            card = next(card for card in lesson["cards"] if card.get("spanish_translation") == "A boy")
            self.assertEqual(card["spanish_translation_i18n"], {"es": "Un chico"})
        finally:
            del table["overrides"][lesson_id]

    def test_courses_without_tables_are_unchanged(self):
        lesson = copy.deepcopy(self.payloads["a1"][0])
        self.assertEqual(apply_help_translations(copy.deepcopy(lesson), "a1"), lesson)
        summary = {"id": lesson["id"], "title": lesson["title"]}
        self.assertEqual(summary_help_translations(dict(summary), "a1"), summary)

    def test_offered_help_languages_are_complete(self):
        """A help language joins `helpLanguages` only when every help string of the
        course has a translation (docs/product/multilingual-architecture.md)."""
        for descriptor in self.descriptors:
            default = descriptor.get("uiLanguage") or "es"
            for language in descriptor["helpLanguages"]:
                if language == default:
                    continue
                missing = missing_help_translations(self.payloads[descriptor["id"]], descriptor["id"], language)
                self.assertEqual(missing[:5], [], f"{descriptor['id']} offers {language} with missing help text")

    def test_tables_belong_to_courses_and_have_no_stale_strings(self):
        course_ids = {descriptor["id"] for descriptor in self.descriptors}
        for folder in HELP_ROOT.iterdir():
            self.assertIn(folder.name, course_ids)
            used = {text for payload in self.payloads[folder.name] for text in lesson_help_strings(payload)}
            for language in help_languages_with_tables(folder.name):
                table = translation_table(folder.name, language)
                stale = [text for text in table["strings"] if text not in used]
                self.assertEqual(stale[:5], [], f"{folder.name}/{language} has strings no lesson uses")
                for lesson_id in table["overrides"]:
                    self.assertIn(lesson_id, {payload["id"] for payload in self.payloads[folder.name]})
                for text, value in table["strings"].items():
                    self.assertTrue(isinstance(value, str) and value.strip(), text)

    def test_lesson_api_delivers_translations(self):
        from backend.app.main import get_lesson, list_lessons
        delivered = get_lesson("de-a1-unit-1-lesson-1-1")
        self.assertEqual(delivered["sub_lesson_title_i18n"], {"es": "Conoce a las personas"})
        self.assertFalse(isinstance(get_lesson("lesson-1-people-actions"), dict))
        summary = next(item for item in list_lessons(catalog_version=2) if item["id"] == "de-a1-unit-1-lesson-1-1")
        self.assertEqual(summary["sub_lesson_title_i18n"], {"es": "Conoce a las personas"})
        self.assertEqual(summary["description_i18n"]["es"][:7], "Nombra ")


if __name__ == "__main__":
    unittest.main()
