"""A picture-to-sentence card must accept the sentence the picture shows.

2026-12-03: lesson 2.4 R10 showed a book photo and marked "What is it?" correct
over "It is a book." in every A1 course. A photo cannot "match" a question
when a statement that describes it is offered beside it.
"""

import unittest

from backend.app.data import ALL_LESSONS


def _is_question(label):
    return (label or "").strip().endswith("?")


class PictureAnswerNotQuestionTests(unittest.TestCase):
    def test_picture_cards_never_accept_a_question_over_a_statement(self):
        failures = []
        for lesson in ALL_LESSONS.values():
            for card in lesson.cards:
                if not card.interaction_type.startswith("i2t"):
                    continue
                labels = {option.id: option.label for option in card.options}
                correct_ids = card.correct_option_ids or [card.correct_option_id]
                correct = [labels.get(option_id) for option_id in correct_ids]
                has_statement = any(not _is_question(label) for label in labels.values())
                if has_statement and correct and all(_is_question(label) for label in correct):
                    failures.append(f"{lesson.id}|{card.slide_id}: {correct} over {list(labels.values())}")
        self.assertEqual([], failures)


if __name__ == "__main__":
    unittest.main()
