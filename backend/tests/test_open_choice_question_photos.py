"""Guardrail for open-choice question photos (user decision 2026-12-20).

A card that teaches or asks an open choice between two things shows the choice
still open: both things, two hands and a question mark. The photo of the answer
(one finger on the red bag) must never stand in for the bare question.
See "Open-choice question photos" in docs/product/project-guardrails.md.
"""

import unittest

from backend.app.data import ALL_LESSONS, LESSON_COURSES

WHICH_ONE = "a1_photo_u2_which_one_ask_v1.webp"
CHOOSE = "a1_photo_u2_classroom_choose_v2.webp"
ASK = "a1_photo_u2_classroom_ask_v2.webp"
RETIRED_FROM_QUESTIONS = ("a1_photo_u2_classroom_choose_v1.webp", "a1_photo_u2_classroom_ask_v1.webp")
A1_COURSES = {"a1", "de-a1", "es-a1", "fr-a1", "it-a1", "pt-a1"}


def name(url):
    return (url or "").rsplit("/", 1)[-1].split("?")[0]


def correct_photos(card):
    photos = {name(card.prompt_image_url)}
    photos |= {name(option.image_url) for option in card.options if option.id == card.correct_option_id}
    return photos - {""}


def lessons(sub_lesson_id, courses):
    found = [lesson for key, lesson in ALL_LESSONS.items()
             if lesson.sub_lesson_id == sub_lesson_id and LESSON_COURSES[key] in courses]
    return found


class OpenChoiceQuestionPhotos(unittest.TestCase):
    def test_bare_which_one_is_never_on_an_answer_photo(self):
        (lesson,) = lessons("2.10", {"a1"})
        bare = [card for card in lesson.cards if card.prompt == "Which one?"]
        self.assertTrue(bare)
        answers = set()
        for card in lesson.cards:
            if "one." in (card.prompt or "") or "one." in (card.answer_audio_text or ""):
                answers |= correct_photos(card)
        for card in bare:
            self.assertEqual(correct_photos(card), {WHICH_ONE}, card.slide_id)
            self.assertFalse(correct_photos(card) & answers, card.slide_id)

    def test_classroom_choice_cards_show_both_things(self):
        found = lessons("2.12", A1_COURSES)
        self.assertEqual(len(found), len(A1_COURSES))
        for lesson in found:
            by_slide = {card.slide_id: card for card in lesson.cards}
            self.assertEqual(correct_photos(by_slide["L8"]), {CHOOSE}, lesson.id)
            self.assertEqual(correct_photos(by_slide["R1"]), {ASK}, lesson.id)
            self.assertEqual(correct_photos(by_slide["S5"]), {ASK}, lesson.id)
            used = {photo for card in lesson.cards for photo in correct_photos(card)}
            self.assertFalse(used & set(RETIRED_FROM_QUESTIONS), lesson.id)


if __name__ == "__main__":
    unittest.main()
