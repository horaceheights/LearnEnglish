"""A short answer is never a Listen cue on its own (user decision 2026-12-01).

A1+ 2.5 played "Yes, I do. This one is red." with no question before it. Listen now
plays a Yes/No reply as the exchange: the question, then the answer.
"""
import json
import re
import unittest
from pathlib import Path

import yaml

from scripts.content_engine.author import BriefError, propose_lesson, short_answer
from scripts.content_engine.catalog import load_standards
from scripts.content_engine.plan import compose_lesson

ROOT = Path(__file__).resolve().parents[2]
BRIEF = ROOT / "docs/product/content-briefs/a1plus-unit-6/6.9-can-i-swim-here.json"
# The courses whose Listen cards were fixed; a reply opener in each target language.
# A reply is "Yes, …", "No, …" or "Sorry, …" in each language: a negative sentence
# ("No me gusta la leche.") has no comma and stands on its own.
CHECKED_COURSES = {
    "backend/lessons/a1_plus": re.compile(r"^\s*(?:yes|no|sorry)\s*,", re.IGNORECASE),
    "backend/lessons/es_a1_plus": re.compile(r"^\s*(?:s[ií]|no|lo siento)\s*,", re.IGNORECASE),
    # German A1 5.15 N15, 6.10 A3 and 7.7 A4 (user request 2026-12-02).
    "backend/lessons/de_a1": re.compile(r"^\s*(?:ja|nein|tut mir leid)\s*,", re.IGNORECASE),
    # English A1 5.9 N15, 6.7 A3, 7.7 A4 and the same three cards in Spanish, French,
    # Italian and Portuguese A1 (user request 2026-12-03).
    "backend/lessons/unit_*": re.compile(r"^\s*(?:yes|no|sorry)\s*,", re.IGNORECASE),
    "backend/lessons/es_a1": re.compile(r"^\s*(?:s[ií]|no|lo siento)\s*,", re.IGNORECASE),
    "backend/lessons/fr_a1": re.compile(r"^\s*(?:oui|non|d[ée]sol[ée]e?)\s*,", re.IGNORECASE),
    "backend/lessons/it_a1": re.compile(r"^\s*(?:s[ìi]|no|mi dispiace)\s*,", re.IGNORECASE),
    "backend/lessons/pt_a1": re.compile(r"^\s*(?:sim|n[ãa]o|desculpe)\s*,", re.IGNORECASE),
}


def heard_lines(card: dict) -> list[str]:
    turns = [turn.get("text") or "" for turn in card.get("audio_turns") or []]
    return turns or [card.get("audio_text") or ""]


class ListenShortAnswerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.standards = load_standards(ROOT, "a1-plus")
        cls.brief = json.loads(BRIEF.read_text(encoding="utf-8"))

    def test_listen_plays_the_question_before_a_short_answer(self):
        lesson = compose_lesson(propose_lesson(self.brief, self.standards)[0])
        by_id = {item["id"]: item for item in self.brief["items"]}
        listen = [card for card in lesson["cards"] if card["stage"] == "Listen"]
        checked = 0
        for card, item_id in zip(listen, self.brief["stage_sequences"]["Listen"]):
            item = by_id[item_id]
            if not short_answer(item) or item.get("listening_turns"):
                continue
            checked += 1
            with self.subTest(slide=card["slide_id"]):
                turns = card["audio_turns"]
                self.assertEqual([(turn["text"], turn["speaker_role"]) for turn in turns],
                                 [(item["question"], item["question_speaker"]), (item["text"], item["speaker"])])
                self.assertEqual(card["audio_text"], f"{item['question']} {item['text']}")
                self.assertFalse(card.get("audio_speaker"))
                # The choices stay the short replies.
                self.assertIn(item["text"], [option.get("label") for option in card["options"]])
        self.assertGreater(checked, 0)

    def test_a_short_answer_without_its_question_cannot_go_into_listen(self):
        brief = json.loads(json.dumps(self.brief))
        listened = set(brief["stage_sequences"]["Listen"])
        for item in brief["items"]:
            if item["id"] in listened and short_answer(item):
                for field in ("question", "question_es", "question_speaker"):
                    item.pop(field, None)
                item.pop("listening_turns", None)
                break
        with self.assertRaisesRegex(BriefError, "with its question"):
            propose_lesson(brief, self.standards)

    def test_a_one_word_yes_or_no_is_not_a_short_answer(self):
        self.assertFalse(short_answer({"text": "Yes."}))
        self.assertFalse(short_answer({"text": "No."}))
        self.assertTrue(short_answer({"text": "No, thank you."}))
        self.assertTrue(short_answer({"text": "Yes, I do. This one is red."}))
        self.assertTrue(short_answer({"text": "Sorry, I'm busy today."}))

    def test_installed_listen_cards_never_play_a_bare_short_answer(self):
        for root, opener in CHECKED_COURSES.items():
            paths = sorted(path for folder in ROOT.glob(root) for path in folder.rglob("*.yaml"))
            self.assertGreater(len(paths), 10, root)
            for path in paths:
                lesson = yaml.safe_load(path.read_text(encoding="utf-8"))
                for card in lesson.get("cards") or []:
                    if card.get("stage") != "Listen" or card.get("interaction_type") == "mission-game":
                        continue
                    lines = heard_lines(card)
                    # A reply needs the line it answers before it: the question, or an
                    # offer such as "Lass uns fernsehen." German 6.10 A3 opened on
                    # "Nein, tut mir leid." and ended on another line.
                    if opener.match(lines[0]):
                        self.fail(f"{path.relative_to(ROOT).as_posix()} {card['slide_id']}: "
                                  f"Listen plays {lines[0]!r} without its question.")


if __name__ == "__main__":
    unittest.main()
