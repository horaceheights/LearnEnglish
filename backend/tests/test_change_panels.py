"""Movement commands show the change, not only its result (A1+ 2.12, English and Spanish).

User decision recorded in docs/product/project-guardrails.md (decision log, 2026-12-02): on the phone the
user found *Please sit down.* over a photo of Diego already seated confusing ("the man is already sit down,
so adn same for the stand up"). A command that asks for a movement now shows a change panel: the same crop
of a before photo (muted, left) and an after photo (right) on one camera, with an arrow between them. Each
side keeps only the middle of its photo, so a panel never appears in a four-picture grid. The panel's
two-picture bank is the reverse panel, so only the direction of the change tells them apart.
"""
import json
import sys
import unittest
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
from scripts.build_change_panel import change_panel  # noqa: E402

LESSONS = (
    ROOT / "backend/lessons/a1_plus/unit_2/a1plus-unit-2-lesson-2-12.yaml",
    ROOT / "backend/lessons/es_a1_plus/unit_2/2.12_don_t_eat_in_the_classroom.yaml",
)
BRIEF = ROOT / "docs/product/content-briefs/a1plus-unit-2/2.12-dont-eat-in-the-classroom.json"
SIT = "/lesson-assets/a1plus-unit-2-d10-017d31e5bd93d732.webp"
STAND = "/lesson-assets/a1plus-unit-2-d11-dccef8356fdd2951.webp"
RESULT_ONLY = {  # the photos of the result alone that the panels replaced on movement cards
    "/lesson-assets/a1plus-unit-2-d02-fe0357705f102836.webp",
}
SEATED_WRITING = "/lesson-assets/a1plus-unit-2-d01-110b987720f6a165.webp"
SOURCES = ROOT / "Lessons/Lesson1/images/course-photoreal-sources/a1plus-unit-2-lesson-v2121"


def cards(path: Path) -> list[dict]:
    return json.loads(path.read_text(encoding="utf-8"))["cards"]


def pictures(card: dict) -> list[str]:
    urls = [card.get("prompt_image_url") or ""]
    urls += [option.get("image_url") or "" for option in card.get("options") or []]
    for field in ("audio_turns", "answer_audio_turns"):
        urls += [turn.get("image_url") or "" for turn in card.get(field) or []]
    return [url for url in urls if url]


def english_line(card: dict) -> str:
    """The English sentence a card is about: its prompt in English, else its translation (Spanish course)."""
    texts = [card.get("audio_text") or "", card.get("answer_audio_text") or "", card.get("spanish_translation") or ""]
    texts += [option.get("label") or "" for option in card.get("options") or [] if len(card.get("options") or []) == 1]
    return " ".join(texts)


class ChangePanelTests(unittest.TestCase):
    def test_panels_never_appear_in_four_picture_grids(self):
        for path in LESSONS:
            for card in cards(path):
                options = card.get("options") or []
                if len(options) >= 4:
                    shown = {option.get("image_url") for option in options}
                    self.assertFalse(shown & {SIT, STAND}, f"{path.name} {card['slide_id']}")

    def test_two_picture_movement_banks_set_a_panel_against_its_reverse(self):
        for path in LESSONS:
            for card in cards(path):
                shown = [option.get("image_url") for option in card.get("options") or []]
                if len(shown) == 2 and set(shown) & {SIT, STAND}:
                    self.assertEqual(set(shown), {SIT, STAND}, f"{path.name} {card['slide_id']}")

    def test_movement_cards_show_the_change_not_the_result(self):
        for path in LESSONS:
            for card in cards(path):
                shown = set(pictures(card))
                self.assertFalse(shown & RESULT_ONLY, f"{path.name} {card['slide_id']} still shows a result photo")
                line = english_line(card)
                if card.get("stage") in ("Learn", "Speak", "Use") and ("Sit down" in line or "sit down" in line):
                    self.assertIn(SIT, shown, f"{path.name} {card['slide_id']}")
                if card.get("stage") in ("Learn", "Speak", "Use") and ("Stand up" in line or "stand up" in line):
                    self.assertIn(STAND, shown, f"{path.name} {card['slide_id']}")
                if SEATED_WRITING in shown:
                    self.assertIn("studies", line, f"{path.name} {card['slide_id']}: the writing photo is only for studying")

    def test_brief_keeps_panels_out_of_grids(self):
        brief = json.loads(BRIEF.read_text(encoding="utf-8"))
        for entry in brief["items"] + brief["pool"]:
            if entry.get("image") in (SIT, STAND):
                self.assertIs(entry.get("four_card"), False, entry["text"])

    def test_both_languages_show_the_same_pictures_card_by_card(self):
        english, spanish = (cards(path) for path in LESSONS)
        self.assertEqual([card["slide_id"] for card in english], [card["slide_id"] for card in spanish])
        for en, es in zip(english, spanish):
            self.assertEqual(pictures(en), pictures(es), en["slide_id"])

    def test_panel_builder_keeps_size_and_mutes_only_the_before_side(self):
        before = Image.new("RGB", (1248, 832), (200, 30, 30))
        after = Image.new("RGB", (1248, 832), (200, 30, 30))
        panel = change_panel(before, after, 0.5)
        self.assertEqual(panel.size, (1248, 832))
        left, right = panel.getpixel((40, 40)), panel.getpixel((1208, 40))
        self.assertEqual(right, (200, 30, 30))
        self.assertLess(max(left) - min(left), max(right) - min(right))
        with self.assertRaises(ValueError):
            change_panel(before, Image.new("RGB", (1000, 800)), 0.5)

    def test_panel_sources_are_kept_with_receipts_and_reviews(self):
        reviews = json.loads((SOURCES / "agent-reviews.json").read_text(encoding="utf-8"))
        for name in ("d08-diego-stands-by-chair", "d09-diego-sits-hands-on-desk"):
            receipt = json.loads((SOURCES / f"{name}.receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(receipt["request"]["model"], "gemini-2.5-flash-image")
            self.assertEqual(reviews[name]["disposition"], "usable")
        for name in ("d10-sit-down-change-panel", "d11-stand-up-change-panel"):
            self.assertTrue((SOURCES / f"{name}.png").is_file())
            self.assertEqual(reviews[name]["disposition"], "usable")


if __name__ == "__main__":
    unittest.main()
