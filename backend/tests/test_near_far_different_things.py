"""This/that and these/those photos: the near thing and the far thing are different kinds.

User rule, 2026-12-20 (docs/product/project-guardrails.md, Image Guardrails and the decision log): testing Lesson
2.10 in Preview the user saw two green books near and two green books far under "These are books." / "Those are
books." and said the near things should be one kind and the far things another, "not both books, or both phones".
With the same kind in both places either sentence names something in the photo, so only the pointing finger tells
them apart. Every near/far photo of English A1 was remade with a different kind far away.

docs/product/near-far-photos.json records, for each such photo, the kind that is near and the kind that is far.
"""
import json
import re
import unittest
from hashlib import sha256
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
RECORD = json.loads((ROOT / "docs/product/near-far-photos.json").read_text(encoding="utf-8"))
PHOTOS, SCENES, RETIRED = RECORD["photos"], RECORD["mission_scenes"], set(RECORD["retired"])
IMAGE_ROOTS = ("Lessons/Lesson1/images", "frontend/public/lesson-assets", "mobile/assets/lesson-assets")
SENTENCE = re.compile(r"^(This|That) is an? (?:\w+ )?(\w+)\.$|^(These|Those) are (?:\w+ )?(\w+)\.$")
# Lessons whose subject is pointing at near and far things: every picture they pair with such a sentence is recorded.
POINTING_LESSONS = {"lesson-2-5-this-and-that", "lesson-2-these-those"}


def english_a1_lessons() -> list[dict]:
    lessons = []
    for path in sorted((ROOT / "backend/lessons").glob("unit_*/*.yaml")):
        text = path.read_text(encoding="utf-8")
        lessons.append(json.loads(text) if text.lstrip().startswith("{") else yaml.safe_load(text))
    return lessons


def name(url: str | None) -> str:
    return Path((url or "").split("?", 1)[0]).name


def parse(text: str | None) -> tuple[str, str] | None:
    """(side, noun) for a bare pointing sentence, else None."""
    match = SENTENCE.match((text or "").strip())
    if not match:
        return None
    word, noun = (match.group(1), match.group(2)) if match.group(1) else (match.group(3), match.group(4))
    return ("near" if word in ("This", "These") else "far"), noun


def true_pairs(card: dict) -> list[tuple[str, str]]:
    """Every (picture, sentence) the card presents as true."""
    options = card.get("options") or []
    correct = card.get("correct_option_id")
    pairs = []
    if card.get("interaction_type") == "mission-game":
        return pairs
    picture = name(card.get("prompt_image_url"))
    answer = card.get("answer_audio_text") or card.get("audio_text") or ""
    if picture:
        chosen = [o.get("label") for o in options if o.get("id") == correct and o.get("label")]
        for text in chosen or [answer]:
            pairs.append((picture, text))
    else:
        pictured = [o for o in options if o.get("image_url")]
        if len(pictured) == 1:
            pairs.append((name(pictured[0]["image_url"]), answer or card.get("prompt") or ""))
        for option in pictured:
            if len(pictured) > 1 and option.get("id") == correct:
                pairs.append((name(option["image_url"]), answer))
    return pairs


class NearFarDifferentThingsTests(unittest.TestCase):
    def test_near_and_far_are_different_kinds(self):
        self.assertGreaterEqual(len(PHOTOS), 17)
        for filename, photo in PHOTOS.items():
            with self.subTest(photo=filename):
                self.assertNotEqual(photo["near"], photo["far"])
                self.assertNotEqual(photo["near"].rstrip("s"), photo["far"].rstrip("s"))
        for filename, scene in SCENES.items():
            with self.subTest(scene=filename):
                self.assertFalse({k.rstrip("s") for k in scene["near"]} & {k.rstrip("s") for k in scene["far"]})

    def test_recorded_pixels_are_the_installed_pixels(self):
        for filename, entry in {**PHOTOS, **SCENES}.items():
            for folder in IMAGE_ROOTS:
                with self.subTest(photo=filename, folder=folder):
                    self.assertEqual(sha256((ROOT / folder / filename).read_bytes()).hexdigest(), entry["sha256"])

    def test_retired_same_kind_photos_never_carry_a_pointing_sentence(self):
        """Other courses keep some of these for a plain noun; English A1 must not point with them again."""
        for lesson in english_a1_lessons():
            payload = json.dumps(lesson)
            for filename in RETIRED:
                with self.subTest(lesson=lesson["id"], photo=filename):
                    self.assertNotIn(filename, payload)

    def test_sentence_names_the_thing_on_its_side_of_the_photo(self):
        checked = 0
        for lesson in english_a1_lessons():
            for card in lesson["cards"]:
                for picture, text in true_pairs(card):
                    parsed = parse(text)
                    if not parsed:
                        continue
                    side, noun = parsed
                    with self.subTest(lesson=lesson["id"], card=card["slide_id"], photo=picture):
                        if picture in PHOTOS:
                            self.assertEqual(PHOTOS[picture][side], noun)
                            checked += 1
                        else:
                            self.assertNotIn(lesson["id"], POINTING_LESSONS,
                                             "a this/that lesson photo needs a near/far record")
        self.assertGreaterEqual(checked, 40)

    def test_mission_scene_clues_follow_the_scene(self):
        found = 0
        for lesson in english_a1_lessons():
            for card in lesson["cards"]:
                scene = SCENES.get(name(card.get("prompt_image_url")))
                if not scene or card.get("interaction_type") != "mission-game":
                    continue
                for cue in card["mission_game"]["cues"]:
                    side, noun = parse(cue["text"])
                    with self.subTest(card=card["slide_id"], cue=cue["text"]):
                        self.assertIn(noun, scene[side])
                    found += 1
        self.assertEqual(found, 4)


if __name__ == "__main__":
    unittest.main()
