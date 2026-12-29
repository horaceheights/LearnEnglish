"""A one-word course recording must say its word (user decision, 2026-12-29)."""
import unittest

from backend.app.card_audio_assets import (
    REJECTED_TAKE_IDS, RETIRED_WRONG_WORD_ASSET_IDS, WRONG_WORD_REPLACEMENTS, asset_index,
)
from backend.app.course_audio_registry import load_approved_take_registry
from backend.app.data import ALL_LESSONS
from scripts.check_one_word_audio import load_record, one_word_takes, says_its_word
from scripts.render_course_audio_assets import RenderJob, matching_take_id


class OneWordAudioTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.assets = asset_index(ALL_LESSONS)
        cls.registry = load_approved_take_registry()

    def test_every_active_one_word_recording_was_heard_saying_its_word(self):
        checked = load_record()["takes"]
        wrong = {}
        for take_id, take in one_word_takes(self.assets, self.registry).items():
            entry = checked.get(take_id)
            if entry is None:
                wrong[take_id] = f"{take['text']}: not checked"
            elif (entry["text"], entry["language"]) != (take["text"], take["language"]) or not says_its_word(entry):
                wrong[take_id] = f"{take['text']}: heard {entry['heard']}"
        self.assertEqual({}, wrong, "Run python scripts/check_one_word_audio.py --execute and re-record any wrong word.")

    def test_the_wrong_words_found_on_2026_12_29_do_not_pass(self):
        for language, text, heard, score in (
            ("en", "I", ["One", "1."], 50), ("es", "Ver", ["Versión", "Versión."], 81),
            ("pt", "Ver", ["Version", "Virgin."], 81), ("pt", "Dez", ["Dezember", "The samba."], 57),
        ):
            with self.subTest(language=language, text=text):
                self.assertFalse(says_its_word({"text": text, "language": language, "heard": heard, "score": score}))

    def test_rejected_recordings_never_return(self):
        self.assertFalse(RETIRED_WRONG_WORD_ASSET_IDS & set(self.assets))
        active = {self.registry["bindings"][asset_id]["take_id"] for asset_id in self.assets}
        self.assertFalse(REJECTED_TAKE_IDS & active)

    def test_the_renderer_does_not_reuse_a_rejected_recording(self):
        rejected = WRONG_WORD_REPLACEMENTS[0]["rejected_take_id"]
        asset = next(a for a in self.assets.values() if a.text == "I" and a.speaker_role == "ana")
        asset = asset.model_copy(update={"id": "rejected-take-guard-asset"})
        registry = {
            "schema_version": 1, "takes": {rejected: self.registry["takes"][rejected]},
            "bindings": {"other": {"take_id": rejected}},
        }
        self.assertIsNone(matching_take_id(registry, RenderJob(kind="ordinary", assets=[asset], text="I")))


if __name__ == "__main__":
    unittest.main()
