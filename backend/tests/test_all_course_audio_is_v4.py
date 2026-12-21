"""Every active course recording is ElevenLabs v4 (user decision, 2026-12-21)."""
import unittest

from backend.app.card_audio_assets import RETIRED_PRE_V4_ASSET_IDS, asset_index
from backend.app.course_audio_profile import DEFAULT_GENERATION_MODEL_ID
from backend.app.course_audio_registry import load_approved_take_registry
from backend.app.data import ALL_LESSONS
from scripts.render_course_audio_assets import RenderJob, matching_take_id


class AllCourseAudioIsV4Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.assets = asset_index(ALL_LESSONS)
        cls.registry = load_approved_take_registry()

    def test_every_active_clip_plays_a_v4_recording(self):
        older = {}
        for asset_id in self.assets:
            binding = self.registry["bindings"].get(asset_id)
            provenance = self.registry["takes"][binding["take_id"]]["provenance"] if binding else {}
            # A fully blank completion is local silence: no model speaks in it.
            if provenance.get("source") == "deterministic-completion-silence":
                continue
            if provenance.get("model_id") != DEFAULT_GENERATION_MODEL_ID:
                older[asset_id] = provenance.get("model_id", "no approved take")
        self.assertEqual({}, older)

    def test_retired_clips_never_return(self):
        self.assertFalse(RETIRED_PRE_V4_ASSET_IDS & set(self.assets))

    def test_reuse_never_picks_an_older_model(self):
        asset = next(iter(self.assets.values())).model_copy(update={"id": "v4-reuse-guard-asset"})
        job = RenderJob(kind="ordinary", assets=[asset], text=asset.text)
        take = {
            "text": asset.text, "profile_id": asset.profile_id,
            "provenance": {"model_id": "eleven_multilingual_v2", "voice_id": job.profile.voice_id},
        }
        registry = {"schema_version": 1, "takes": {"old": take}, "bindings": {"other": {"take_id": "old"}}}
        self.assertIsNone(matching_take_id(registry, job))


if __name__ == "__main__":
    unittest.main()
