import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))

import export_mobile_preview_lessons as exporter  # noqa: E402
from lesson_image_packs import CORE_GROUP, bucket_count, group_id  # noqa: E402


class ImagePackGroupTests(unittest.TestCase):
    """Multilingual phase 4 (user decision 2026-11-29): image packs are grouped by
    the courses that use each image, so a learner downloads only their languages
    over Wi-Fi; every course's first unit stays bundled in the app."""

    @classmethod
    def setUpClass(cls):
        cls.index = json.loads((ROOT / "mobile/src/generated/bundled-image-packs.json").read_text(encoding="utf-8"))

    def test_each_image_sits_in_the_group_of_exactly_the_courses_that_use_it(self):
        names = exporter.lesson_image_names()
        self.assertEqual(set(names), set(self.index["images"]))
        membership = exporter.lesson_image_memberships(names)
        for name, entry in self.index["images"].items():
            group = self.index["packs"][entry["pack"]]["group"]
            self.assertEqual(group_id(membership[name]), group, name)
            self.assertEqual(self.index["groups"][group]["courses"], membership[name] or [], name)

    def test_every_first_unit_image_is_bundled(self):
        for course_id, lesson_ids in exporter.COURSE_LESSONS.items():
            lesson_ids = list(lesson_ids)
            first_unit = exporter.LESSONS[lesson_ids[0]].unit_id
            for lesson_id in lesson_ids:
                lesson = exporter.LESSONS[lesson_id]
                if lesson.unit_id != first_unit:
                    continue
                for name in exporter.lesson_images(lesson)[0]:
                    pack = self.index["images"][name]["pack"]
                    self.assertEqual(self.index["packs"][pack]["group"], CORE_GROUP, f"{course_id} {lesson_id} {name}")
        self.assertEqual({gid for gid, group in self.index["groups"].items() if group["bundled"]}, {CORE_GROUP})

    def test_group_layout_is_stable_and_bounded(self):
        self.assertEqual(group_id(["de-a1", "a1"]), group_id(["a1", "de-a1"]))
        self.assertEqual(group_id(None), CORE_GROUP)
        self.assertEqual([bucket_count(size) for size in (0, 8 * 2**20, 16 * 2**20 - 1, 16 * 2**20, 2**40)], [1, 1, 1, 2, 64])
        self.assertTrue(all(pack["size"] <= 8 * 2**20 for pack in self.index["packs"].values()))
        # Expo allows 1,000 assets per update; packs must leave room for everything else.
        self.assertLess(len(self.index["packs"]), 200)

    def test_publish_gate_requires_every_downloadable_pack_under_its_content_key(self):
        import verify_cloudflare_media as gate

        downloadable = {key: pack for key, pack in self.index["packs"].items()
                        if not self.index["groups"][pack["group"]]["bundled"]}
        complete = {"objects": {f"content/packs/{pack['sha256']}.bin": {"sha256": pack["sha256"], "bytes": pack["size"]}
                                for pack in downloadable.values()}}
        # So are the recorded words of each language after its Unit 1 (2026-12-31).
        words = json.loads((ROOT / "mobile" / "src" / "generated" / "word-audio-packs.json").read_text(encoding="utf-8"))["packs"]
        spoken = {f"content/packs/{pack['sha256']}.bin": {"sha256": pack["sha256"], "bytes": pack["size"]}
                  for pack in words.values() if not pack["bundled"]}
        self.assertEqual(5, len(spoken))
        complete["objects"].update(spoken)
        # Preview's course catalogs are part of the same gate (phase 4, PR 4).
        content = json.loads((ROOT / "mobile" / "src" / "generated" / "content-index.json").read_text(encoding="utf-8"))
        complete["objects"].update({f"content/catalogs/{catalog['sha256']}.json": {"sha256": catalog["sha256"], "bytes": catalog["size"]}
                                    for catalog in content["catalogs"].values()})
        self.assertEqual([], gate.missing_content_packs(complete))
        without_words = {"objects": {key: value for key, value in complete["objects"].items() if key not in spoken}}
        self.assertEqual(5, len(gate.missing_content_packs(without_words)))
        catalog = content["catalogs"]["de-a1"]
        missing_catalog = {"objects": {key: value for key, value in complete["objects"].items()
                                       if key != f"content/catalogs/{catalog['sha256']}.json"}}
        self.assertEqual(["course catalog de-a1 is not uploaded; run scripts/sync_media_to_r2.py --apply --content-packs"],
                         gate.missing_content_packs(missing_catalog))
        first_key, first = next(iter(downloadable.items()))
        del complete["objects"][f"content/packs/{first['sha256']}.bin"]
        self.assertEqual(1, len(gate.missing_content_packs(complete)))
        self.assertIn(first_key, gate.missing_content_packs(complete)[0])


if __name__ == "__main__":
    unittest.main()
