"""The yesterday / today / tomorrow photo timeline of a Learn card (user decision 2026-11-29)."""
import json
import unittest
from pathlib import Path

import yaml
from pydantic import ValidationError

from backend.app.schemas import LessonCard

ROOT = Path(__file__).resolve().parents[2]
LESSON = ROOT / "backend/lessons/a1_plus/unit_4/a1plus-unit-4-lesson-4-7.yaml"
BRIEF = ROOT / "docs/product/content-briefs/a1plus-unit-4/4.7-she-cleaned-the-table-yesterday.json"
Y, T = "/lesson-assets/yesterday.webp", "/lesson-assets/today.webp"


def learn_card(**changes) -> dict:
    card = {
        "slide_id": "L1", "interaction_type": "teach", "stage": "Learn",
        "prompt": "She cleans the table. She cleaned the table yesterday.",
        "correct_option_id": "a", "options": [{"id": "a", "image_url": T, "label": "She cleans the table."}],
        "audio_text": "She cleans the table. She cleaned the table yesterday.",
        "audio_turns": [{"text": "She cleans the table.", "speaker_role": "teacher", "image_url": T},
                        {"text": "She cleaned the table yesterday.", "speaker_role": "co-teacher", "image_url": Y}],
        "spanish_translation": "Ella limpia la mesa. Ella limpió la mesa ayer.",
        "photo_timeline": {"yesterday": Y, "today": T, "tomorrow": T, "focus": "today"},
    }
    card.update(changes)
    return card


class PhotoTimelineSchemaTest(unittest.TestCase):
    def test_a_learn_card_carries_its_three_days_and_serializes_them(self):
        card = LessonCard(**learn_card())
        self.assertEqual(card.model_dump()["photo_timeline"],
                         {"yesterday": Y, "today": T, "tomorrow": T, "focus": "today"})

    def test_a_card_without_a_timeline_serializes_as_before(self):
        card = learn_card()
        card.pop("photo_timeline")
        self.assertNotIn("photo_timeline", LessonCard(**card).model_dump())

    def test_tomorrow_cannot_be_the_focus_before_the_future_is_taught(self):
        with self.assertRaises(ValidationError):
            LessonCard(**learn_card(photo_timeline={"yesterday": Y, "today": T, "tomorrow": T, "focus": "tomorrow"}))

    def test_yesterday_and_today_need_different_photos(self):
        with self.assertRaisesRegex(ValidationError, "different photos"):
            LessonCard(**learn_card(photo_timeline={"yesterday": T, "today": T, "tomorrow": T, "focus": "today"}))

    def test_the_learn_photo_is_the_focused_day(self):
        with self.assertRaisesRegex(ValidationError, "focused day"):
            LessonCard(**learn_card(photo_timeline={"yesterday": Y, "today": T, "tomorrow": T, "focus": "yesterday"}))

    def test_every_spoken_turn_shows_one_of_the_two_days(self):
        turns = learn_card()["audio_turns"]
        turns[1]["image_url"] = "/lesson-assets/another.webp"
        with self.assertRaisesRegex(ValidationError, "yesterday or today"):
            LessonCard(**learn_card(audio_turns=turns))

    def test_only_a_learn_card_may_carry_a_timeline(self):
        # A practice card never asks the learner to tell past from present by photo.
        with self.assertRaisesRegex(ValidationError, "Learn card"):
            LessonCard(**learn_card(stage="Recognize", interaction_type="choose"))


class Lesson47TimelineTest(unittest.TestCase):
    def setUp(self):
        self.lesson = yaml.safe_load(LESSON.read_text(encoding="utf-8"))

    def test_every_learn_card_of_4_7_shows_the_timeline_and_no_practice_card_does(self):
        for card in self.lesson["cards"]:
            with self.subTest(slide=card["slide_id"]):
                self.assertEqual("photo_timeline" in card, card["stage"] == "Learn")

    def test_a_contrast_card_moves_the_focus_from_today_to_yesterday_with_the_voice(self):
        contrasts = [card for card in self.lesson["cards"] if card.get("photo_timeline") and card.get("audio_turns")]
        self.assertEqual(len(contrasts), 2)
        for card in contrasts:
            days = card["photo_timeline"]
            present, past = card["audio_turns"]
            self.assertEqual((present["image_url"], past["image_url"]), (days["today"], days["yesterday"]))
            self.assertIn("yesterday", past["text"])
            self.assertNotIn("yesterday", present["text"])

    def test_a_past_only_card_starts_on_yesterday_and_shows_the_result_today(self):
        past_only = [card for card in self.lesson["cards"] if card.get("photo_timeline") and not card.get("audio_turns")]
        self.assertEqual(len(past_only), 2)
        for card in past_only:
            self.assertEqual(card["photo_timeline"]["focus"], "yesterday")
            self.assertIn("yesterday", card["prompt"])

    def test_the_brief_keeps_the_timeline_so_a_rebuild_cannot_drop_it(self):
        brief = json.loads(BRIEF.read_text(encoding="utf-8"))
        authored = {item["text"]: item["timeline"] for item in brief["items"] if item.get("timeline")}
        live = {card["prompt"]: card["photo_timeline"] for card in self.lesson["cards"] if card.get("photo_timeline")}
        self.assertEqual(authored, live)


if __name__ == "__main__":
    unittest.main()
