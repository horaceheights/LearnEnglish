"""Our is a v4 recording since 2026-12-21; the earlier approved take stays as history."""
import copy
import hashlib
import json
import unittest
from pathlib import Path

from backend.app.card_audio_assets import V4_REPLACEMENT_REVISION_OFFSET
from backend.app.course_audio_profile import render_profile_for
from backend.app.course_audio_receipts import (
    NATURAL_OUR_ASSET_IDS, NATURAL_OUR_AUDIO_SHA256, validate_provenance,
)
from backend.app.course_audio_registry import load_approved_take_registry, resolve_approved_take
from backend.app.data import LESSONS

ROOT = Path(__file__).resolve().parents[2]
REJECTED = "5a9383a63bbdec438d07178728e6e15ae674d065565a832a8ee479b2ba3582f6"


class OurAudioTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.registry = load_approved_take_registry()
        cls.assets = [a for lesson in LESSONS.values() for card in lesson.cards
                      for a in card.audio_assets if a.text == "Our"]

    def test_all_standalone_our_moved_from_the_historical_take_to_v4(self):
        review = json.loads((ROOT / "docs/qa/our-audio-2026-10-07.json").read_text(encoding='utf-8'))
        self.assertEqual(review["audio_sha256"], NATURAL_OUR_AUDIO_SHA256)
        self.assertEqual(set(review["asset_ids"]), NATURAL_OUR_ASSET_IDS)
        self.assertEqual(len(self.assets), len(NATURAL_OUR_ASSET_IDS))
        self.assertFalse({a.id for a in self.assets} & NATURAL_OUR_ASSET_IDS)
        for asset in self.assets:
            with self.subTest(asset=asset.id):
                self.assertEqual(asset.revision, 2 + V4_REPLACEMENT_REVISION_OFFSET)
                self.assertEqual(asset.speaker_role, "male-character")
                take = resolve_approved_take(asset, self.registry)
                self.assertEqual(take.provenance["model_id"], "eleven_v4")
        for sha256 in (REJECTED, NATURAL_OUR_AUDIO_SHA256):
            old = ROOT / "backend/approved-course-audio" / self.registry["takes"][sha256]["file"]
            self.assertEqual(hashlib.sha256(old.read_bytes()).hexdigest(), sha256)

    def test_exception_rejects_changed_bytes_binding_or_voice(self):
        asset = self.assets[0].model_copy(update={"id": min(NATURAL_OUR_ASSET_IDS), "revision": 2})
        provenance = self.registry["takes"][NATURAL_OUR_AUDIO_SHA256]["provenance"]
        for candidate, checksum in [(asset, "0" * 64),
                                    (asset.model_copy(update={"id": "other-card"}), NATURAL_OUR_AUDIO_SHA256)]:
            with self.assertRaisesRegex(ValueError, "profile field: model_id"):
                validate_provenance(candidate, provenance, audio_sha256=checksum)
        changed = copy.deepcopy(provenance)
        changed["voice_id"] = "another-voice"
        with self.assertRaisesRegex(ValueError, "profile field: voice_id"):
            validate_provenance(asset, changed, audio_sha256=NATURAL_OUR_AUDIO_SHA256)
        self.assertEqual(render_profile_for("male-character", "prompt").speed, 0.7)

    def test_both_mobile_exports_match_the_canonical_audio(self):
        course = json.loads((ROOT / "mobile/src/generated/a1-course.json").read_text(encoding='utf-8'))
        embedded = next(l for l in course if l["id"] == "lesson-3-our-their")
        standalone = json.loads((ROOT / "mobile/src/generated/lesson-3-our-their.json").read_text(encoding='utf-8'))
        self.assertEqual(standalone, embedded)
        for card, exported in zip(LESSONS["lesson-3-our-their"].cards, embedded["cards"]):
            self.assertEqual(exported["audio_assets"], [a.model_dump() for a in card.audio_assets])


if __name__ == "__main__":
    unittest.main()
