import base64
import json
import time
import unittest
from unittest.mock import AsyncMock, patch

from fastapi import HTTPException

from backend.app import lesson_dictation as dictation, lesson_tutor as tutor
from backend.app.data import ALL_LESSONS as LESSONS, LESSON_COURSES
from backend.tests import test_lesson_tutor as fixture

JPEG = b"\xff\xd8\xff\xe0" + bytes(64)


def provider_reply(text, legible=True):
    return {"choices": [{"message": {"content": json.dumps({"text": text, "legible": legible})}}]}


def dictation_asset(lesson):
    for card in lesson.cards:
        for asset in card.audio_assets:
            if dictation.DICTATION_PURPOSE.match(asset.purpose) and asset.mode in dictation.DICTATION_MODES \
                    and len(dictation.words(asset.text)) >= 3 and "_" not in asset.text:
                return card, asset
    raise AssertionError("lesson has no dictation line")


class DictationGradingTests(unittest.TestCase):
    def test_capitals_and_punctuation_never_count(self):
        result = dictation.grade("Do you have a watch?", "do you have a watch")
        self.assertTrue(result["correct"])
        self.assertTrue(dictation.grade("I don't have a camera.", "I don’t have a camera")["correct"])

    def test_a_wrong_word_is_flagged_on_both_sides(self):
        result = dictation.grade("Diego has a wallet.", "Diego has a walet")
        self.assertFalse(result["correct"])
        self.assertEqual([True, True, True, False], [w["ok"] for w in result["expected_words"]])
        self.assertEqual([True, True, True, False], [w["ok"] for w in result["written_words"]])
        self.assertEqual("wallet.", result["expected_words"][-1]["text"])

    def test_missing_and_extra_words_are_not_correct(self):
        missing = dictation.grade("I have a camera.", "I have camera")
        self.assertFalse(missing["correct"])
        self.assertEqual([True, True, False, True], [w["ok"] for w in missing["expected_words"]])
        extra = dictation.grade("I have a camera.", "I have a big camera")
        self.assertFalse(extra["correct"])
        self.assertEqual([True, True, True, False, True], [w["ok"] for w in extra["written_words"]])

    def test_accents_and_special_letters_still_count(self):
        self.assertFalse(dictation.grade("¿Cómo estás?", "como estas")["correct"])
        self.assertTrue(dictation.grade("¿Cómo estás?", "Cómo estás")["correct"])
        self.assertFalse(dictation.grade("Ich heiße Anna.", "Ich heisse Anna")["correct"])


def set_reply(lines, legible=True):
    return {"choices": [{"message": {"content": json.dumps({"lines": lines, "legible": legible})}}]}


def dictation_lines(lesson, count=5):
    found, seen = [], set()
    for card in lesson.cards:
        for asset in card.audio_assets:
            key = " ".join(dictation.normalize_word(t) for t in dictation.words(asset.text))
            if dictation.DICTATION_PURPOSE.match(asset.purpose) and asset.mode in dictation.DICTATION_MODES                     and key and "_" not in asset.text and key not in seen:
                seen.add(key)
                found.append((card, asset))
    return found[:count]


class DictationLineMatchingTests(unittest.TestCase):
    def test_lines_pair_by_content_not_position(self):
        expected = ["I have a watch.", "Diego has a wallet.", "Do you have a camera?"]
        # Skipped the second line, swapped the others and added a heading.
        written = ["Dictado", "Do you have a camera", "I have a wach"]
        self.assertEqual(["I have a wach", "", "Do you have a camera"], dictation.match_lines(expected, written))
        self.assertEqual(["", ""], dictation.match_lines(["Hello.", "Goodbye."], []))

    def test_identical_lines_keep_the_written_order(self):
        self.assertEqual(["yes", "yes"], dictation.match_lines(["Yes.", "Yes."], ["yes", "yes"]))

    def test_a_sentence_may_continue_on_the_next_row(self):
        # The learner's napkin, 2027-01-01: every long sentence lost its last word.
        expected = ["It is a bus.", "It is a bike.", "It is a street, not a park.",
                    "It is a bridge, not a street.", "It is a bus, not a car."]
        written = ["It is a bus", "It is a bike", "It is a street, not a", "Park",
                   "It is a bridge, not a", "street", "It is a bus, not a", "car"]
        matched = dictation.match_lines(expected, written)
        self.assertTrue(all(dictation.grade(e, w)["correct"] for e, w in zip(expected, matched)), matched)
        # Rows the model already joined, and a sentence over three rows, read the same.
        self.assertEqual(["It is a street, not a park"], dictation.match_lines(expected[2:3], ["It is a street, not a park"]))
        self.assertEqual(["It is a street, not a park"], dictation.match_lines(expected[2:3], ["It is a", "street, not", "a park"]))

    def test_a_misspelled_ending_on_the_next_row_is_shown_not_called_missing(self):
        expected = ["It is a street, not a park.", "It is a bus."]
        self.assertEqual(["It is a street, not a prak", "It is a bus"],
                         dictation.match_lines(expected, ["It is a street, not a", "prak", "It is a bus"]))
        # Something unrelated below an unfinished sentence is not its ending.
        self.assertEqual("It is a street, not a", dictation.match_lines(expected, ["It is a street, not a", "Dictado"])[0])

    def test_short_separate_lines_are_never_joined(self):
        self.assertEqual(["I have a", "car"], dictation.match_lines(["I have a car.", "Car."], ["I have a", "car"]))
        self.assertEqual(["It is a bus", "It is a bike"],
                         dictation.match_lines(["It is a bus.", "It is a bike."], ["It is a bus", "It is a bike"]))

    def test_a_full_page_of_alike_rows_stays_fast(self):
        rows = ["It is a bus, not a car"] * dictation.MAX_WRITTEN_LINES
        started = time.perf_counter()
        dictation.match_lines(["It is a bus, not a car."] * dictation.MAX_SET_LINES, rows)
        self.assertLess(time.perf_counter() - started, 5)


class DictationSetEndpointTests(unittest.TestCase):
    setUp = fixture.LessonTutorTests.setUp
    tearDown = fixture.LessonTutorTests.tearDown

    def set_body(self, **overrides):
        lines = dictation_lines(self.lesson)
        body = dict(lesson_id=self.lesson.id, content_revision=self.lesson.content_revision,
                    lines=[{"slide_id": c.slide_id, "asset_id": a.id} for c, a in lines],
                    image=base64.b64encode(JPEG).decode())
        return {**body, **overrides}, [a.text for _, a in lines]

    def post(self, **overrides):
        return self.client.post("/api/account/dictation/grade-set", headers=self.headers, json=self.set_body(**overrides)[0])

    def test_one_photo_grades_every_line_in_the_order_asked(self):
        _, texts = self.set_body()
        self.assertEqual(5, len(texts))
        written = [f"{n}. {t.lower().rstrip('.?!')}" for n, t in enumerate(texts, 1)]
        written[1] = "zzz qqq"
        del written[3]
        with patch.object(tutor, "provider_request", new_callable=AsyncMock, return_value=set_reply(written[::-1])) as provider:
            response = self.post()
            self.assertEqual(200, response.status_code, response.text)
            result = response.json()
            sent = provider.call_args.args[1]
        self.assertEqual(1, provider.await_count, "one photo, one call")
        self.assertTrue(result["legible"])
        self.assertEqual(texts, [line["expected"] for line in result["lines"]])
        self.assertEqual([True, False, True, False, True], [line["correct"] for line in result["lines"]])
        self.assertEqual("", result["lines"][3]["transcription"])
        self.assertEqual([], result["lines"][3]["written_words"])
        # Line numbers never count as words.
        self.assertNotRegex(result["lines"][0]["transcription"], r"^\d")
        for text in texts:
            self.assertNotIn(text, json.dumps(sent))
        self.assertEqual({"data_collection": "deny"}, sent["provider"])
        self.assertEqual({"effort": "minimal"}, sent["reasoning"])
        self.assertGreaterEqual(sent["max_tokens"], 1200)
        self.assertEqual("dictation_lines", sent["response_format"]["json_schema"]["name"])
        self.assertEqual(1, sum(len(hits) for hits in tutor._hits.values()), "one quota charge per photo")

    def test_invalid_sets_never_reach_the_provider_or_spend_quota(self):
        body, _ = self.set_body()
        first = body["lines"][0]
        cases = [({"lines": []}, 422), ({"lines": body["lines"] + [first]}, 422),
                 ({"lines": [{**first, "asset_id": "missing"}]}, 404), ({"lesson_id": "missing"}, 404),
                 ({"content_revision": self.lesson.content_revision + 1}, 409),
                 ({"lines": [{**first, "expected": "spoof"}]}, 422), ({"image": "%%%"}, 422)]
        with patch.object(tutor, "provider_request", new_callable=AsyncMock) as provider:
            for overrides, code in cases:
                self.assertEqual(code, self.post(**overrides).status_code, overrides)
            provider.assert_not_awaited()
        self.assertEqual({}, dict(tutor._hits))

    def test_unreadable_and_broken_replies(self):
        _, texts = self.set_body()
        with patch.object(tutor, "provider_request", new_callable=AsyncMock, return_value=set_reply([], False)):
            result = self.post().json()
        self.assertFalse(result["legible"])
        self.assertEqual(texts, [line["expected"] for line in result["lines"]])
        self.assertFalse(any(line["correct"] for line in result["lines"]))
        for reply in ({"choices": []}, set_reply("not a list"), set_reply([1, 2])):
            with patch.object(tutor, "provider_request", new_callable=AsyncMock, return_value=reply),                     self.assertLogs("lesson_dictation", "WARNING"):
                response = self.post()
            self.assertEqual(503, response.status_code)
            self.assertEqual(dictation.UNREADABLE, response.json()["detail"])

    def test_kill_switch(self):
        with patch.dict("os.environ", {"LESSON_DICTATION_ENABLED": "false"}),                 patch.object(tutor, "provider_request", new_callable=AsyncMock) as provider:
            self.assertEqual(503, self.post().status_code)
            provider.assert_not_awaited()


class DictationEndpointTests(unittest.TestCase):
    setUp = fixture.LessonTutorTests.setUp
    tearDown = fixture.LessonTutorTests.tearDown

    def grade_body(self, **overrides):
        card, asset = dictation_asset(self.lesson)
        body = dict(lesson_id=self.lesson.id, content_revision=self.lesson.content_revision,
                    slide_id=card.slide_id, asset_id=asset.id, image=base64.b64encode(JPEG).decode())
        return {**body, **overrides}, asset

    def post(self, headers=None, **overrides):
        body, _ = self.grade_body(**overrides)
        return self.client.post("/api/account/dictation/grade", headers=self.headers if headers is None else headers,
                                json=body)

    def test_needs_a_signed_in_learner(self):
        with patch.object(tutor, "provider_request", new_callable=AsyncMock) as provider:
            for headers in ({}, {"X-App-Key": "public"}, {"X-Admin-Key": "operator"}):
                self.assertEqual(401, self.post(headers=headers).status_code)
            provider.assert_not_awaited()

    def test_expected_text_is_canonical_and_never_from_the_client(self):
        _, asset = self.grade_body()
        with patch.object(tutor, "provider_request", new_callable=AsyncMock,
                          return_value=provider_reply(asset.text.lower().rstrip(".?!"))) as provider:
            response = self.post()
            self.assertEqual(200, response.status_code, response.text)
            result = response.json()
            self.assertTrue(result["legible"])
            self.assertTrue(result["correct"])
            self.assertEqual(asset.text, result["expected"])
            sent = provider.call_args.args[1]
            self.assertEqual(dictation.DEFAULT_MODEL, sent["model"])
            self.assertEqual({"data_collection": "deny"}, sent["provider"])
            self.assertEqual(0, sent["temperature"])
            # A reasoning model must keep room for the JSON answer (gemini-3.6 cut it off at 200 tokens).
            self.assertEqual({"effort": "minimal"}, sent["reasoning"])
            self.assertGreaterEqual(sent["max_tokens"], 600)
            self.assertNotEqual("google/gemini-2.5-flash", sent["model"], "retired on OpenRouter 2026-12")
            # The model is never told the answer, so it cannot "fix" the handwriting.
            self.assertNotIn(asset.text, json.dumps(sent))
            self.assertTrue(sent["messages"][1]["content"][1]["image_url"]["url"].startswith("data:image/jpeg;base64,"))
        with patch.object(tutor, "provider_request", new_callable=AsyncMock) as provider:
            response = self.client.post("/api/account/dictation/grade", headers=self.headers,
                                        json={**self.grade_body()[0], "expected": "spoof"})
            self.assertEqual(422, response.status_code)
            provider.assert_not_awaited()

    def test_invalid_requests_never_reach_the_provider_or_spend_quota(self):
        card, _ = dictation_asset(self.lesson)
        slow = next((a for c in self.lesson.cards for a in c.audio_assets if a.mode not in dictation.DICTATION_MODES), None)
        cases = [({"lesson_id": "missing"}, 404), ({"content_revision": self.lesson.content_revision + 1}, 409),
                 ({"asset_id": "missing"}, 404), ({"slide_id": "missing"}, 404),
                 ({"image": base64.b64encode(b"GIF89a").decode()}, 422), ({"image": "%%%"}, 422),
                 ({"image": base64.b64encode(b"\xff\xd8\xff" + bytes(dictation.MAX_IMAGE_BYTES)).decode()}, 422)]
        intro = next((a for c in self.lesson.cards for a in c.audio_assets if a.purpose == "mission-intro"), None)
        if intro is not None:
            owner = next(c for c in self.lesson.cards if intro in c.audio_assets)
            cases.append(({"slide_id": owner.slide_id, "asset_id": intro.id}, 404))
        if slow is not None:
            owner = next(c for c in self.lesson.cards if slow in c.audio_assets)
            cases.append(({"slide_id": owner.slide_id, "asset_id": slow.id}, 404))
        with patch.object(tutor, "provider_request", new_callable=AsyncMock) as provider:
            for overrides, code in cases:
                self.assertEqual(code, self.post(**overrides).status_code, overrides)
            provider.assert_not_awaited()
        self.assertEqual({}, dict(tutor._hits))

    def test_illegible_photo_and_bad_provider_output_fail_kindly(self):
        with patch.object(tutor, "provider_request", new_callable=AsyncMock, return_value=provider_reply("", False)):
            result = self.post().json()
            self.assertFalse(result["legible"])
            self.assertFalse(result["correct"])
            self.assertEqual([], result["written_words"])
        cut_off = {"choices": [{"finish_reason": "length", "message": {"content": '{"text": "It is a rest'}}]}
        for reply in ({"choices": []}, {"choices": [{"message": {"content": "not json"}}]}, cut_off, {"choices": {"x": 1}}):
            with patch.object(tutor, "provider_request", new_callable=AsyncMock, return_value=reply), \
                    self.assertLogs("lesson_dictation", "WARNING") as logs:
                response = self.post()
                self.assertEqual(503, response.status_code)
                self.assertEqual(dictation.UNREADABLE, response.json()["detail"])
            # Why it failed, never what the learner wrote.
            self.assertIn("dictation reply unreadable", logs.output[0])
            self.assertNotIn("It is a rest", logs.output[0])
            if reply is cut_off:
                self.assertIn("finish=length length=22", logs.output[0])
        with patch.object(tutor, "provider_request", new_callable=AsyncMock,
                          side_effect=HTTPException(503, tutor.CONNECT_FAILED)):
            self.assertEqual(dictation.UNREADABLE, self.post().json()["detail"])

    def test_kill_switch_and_shared_quota(self):
        with patch.dict("os.environ", {"LESSON_DICTATION_ENABLED": "false"}), \
                patch.object(tutor, "provider_request", new_callable=AsyncMock) as provider:
            self.assertEqual(503, self.post().status_code)
            provider.assert_not_awaited()
        with patch.object(tutor, "provider_request", new_callable=AsyncMock, return_value=provider_reply("x y z")) as provider:
            for _ in range(20):
                self.assertEqual(200, self.post().status_code)
            response = self.post()
            self.assertEqual(429, response.status_code)
            self.assertNotIn("tutor", response.json()["detail"].lower())
            self.assertEqual(20, provider.await_count)

    def test_every_course_has_dictation_lines_in_its_target_language(self):
        for course_id in sorted(set(LESSON_COURSES.values())):
            self.assertIn(course_id, dictation.TARGET_LANGUAGES)
            lesson = next(LESSONS[key] for key, owner in LESSON_COURSES.items() if owner == course_id)
            self.assertTrue(any(dictation.DICTATION_PURPOSE.match(a.purpose) and a.mode in dictation.DICTATION_MODES
                                for card in lesson.cards for a in card.audio_assets), course_id)


if __name__ == "__main__":
    unittest.main()
