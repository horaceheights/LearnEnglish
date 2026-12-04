"""The memory bubble of a Learn card about long ago (user design 2026-12-03).

A person today is small in a lower corner and most of the card is a thought
bubble with the scene from another time: a flashback's bubble on the left with
the person at the lower right, a future scene's bubble on the right with the
person at the lower left. The app draws it from two existing photos.
"""
import unittest

from pydantic import ValidationError

from backend.app.schemas import LessonCard
from scripts.content_engine.author import BriefError, check_memory_bubble

SCENE, PERSON = "/lesson-assets/then.webp", "/lesson-assets/now.webp"


def learn_card(**changes) -> dict:
    card = {
        "slide_id": "L1", "interaction_type": "teach", "stage": "Learn",
        "prompt": "Ana was born twenty years ago.",
        "correct_option_id": "a", "options": [{"id": "a", "image_url": SCENE, "label": "Ana was born twenty years ago."}],
        "audio_text": "Ana was born twenty years ago.",
        "spanish_translation": "Ana nació hace veinte años.",
        "memory_bubble": {"scene": SCENE, "person": PERSON, "direction": "past", "labels": {"es": "hace 20 años"}},
    }
    card.update(changes)
    return card


class MemoryBubbleSchemaTest(unittest.TestCase):
    def test_a_learn_card_carries_its_bubble_and_serializes_it(self):
        bubble = LessonCard(**learn_card()).model_dump()["memory_bubble"]
        self.assertEqual((bubble["scene"], bubble["person"], bubble["direction"], bubble["labels"]),
                         (SCENE, PERSON, "past", {"es": "hace 20 años"}))
        self.assertEqual(list(bubble["person_focus"]), [0.5, 0.4])

    def test_a_card_without_a_bubble_serializes_as_before(self):
        card = learn_card()
        card.pop("memory_bubble")
        self.assertNotIn("memory_bubble", LessonCard(**card).model_dump())

    def test_the_learn_photo_is_the_scene_in_the_bubble(self):
        with self.assertRaisesRegex(ValidationError, "scene in the memory bubble"):
            LessonCard(**learn_card(options=[{"id": "a", "image_url": PERSON, "label": "Ana."}]))

    def test_the_scene_and_the_person_are_different_photos(self):
        with self.assertRaisesRegex(ValidationError, "different photos"):
            LessonCard(**learn_card(memory_bubble={"scene": SCENE, "person": SCENE, "direction": "past",
                                                   "labels": {"es": "hace 20 años"}}))

    def test_only_a_learn_card_may_carry_a_bubble(self):
        with self.assertRaisesRegex(ValidationError, "Learn card"):
            LessonCard(**learn_card(stage="Recognize", interaction_type="choose"))

    def test_a_card_shows_a_timeline_or_a_bubble_not_both(self):
        timeline = {"yesterday": SCENE, "today": PERSON, "tomorrow": PERSON, "focus": "yesterday"}
        with self.assertRaisesRegex(ValidationError, "not both"):
            LessonCard(**learn_card(photo_timeline=timeline))

    def test_labels_are_exact_text_in_a_help_language(self):
        for labels in ({}, {"it": "vent'anni fa"}, {"es": " hace 20 años"}):
            with self.subTest(labels=labels), self.assertRaises(ValidationError):
                LessonCard(**learn_card(memory_bubble={"scene": SCENE, "person": PERSON, "direction": "past",
                                                       "labels": labels}))

    def test_the_face_position_is_inside_the_photo(self):
        with self.assertRaises(ValidationError):
            LessonCard(**learn_card(memory_bubble={"scene": SCENE, "person": PERSON, "direction": "past",
                                                   "labels": {"es": "hace 20 años"}, "person_focus": [1.2, 0.4]}))


class MemoryBubbleBriefTest(unittest.TestCase):
    def item(self, **memory):
        return {"text": "Ana was born twenty years ago.", "image": SCENE,
                "memory": {"person": PERSON, "direction": "past", "labels": {"es": "hace 20 años"}, **memory}}

    def test_a_past_bubble_is_accepted(self):
        check_memory_bubble(self.item())

    def test_the_future_waits_until_it_is_taught(self):
        with self.assertRaises(BriefError):
            check_memory_bubble(self.item(direction="future"))

    def test_the_person_is_a_different_photo_and_spanish_is_required(self):
        for change in ({"person": SCENE}, {"labels": {"en": "twenty years ago"}}):
            with self.subTest(change=change), self.assertRaises(BriefError):
                check_memory_bubble(self.item(**change))


if __name__ == "__main__":
    unittest.main()
