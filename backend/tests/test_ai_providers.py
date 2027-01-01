import asyncio
import base64
import json
import os
import time
import unittest
from unittest.mock import AsyncMock, patch

import httpx
from fastapi import HTTPException
from sqlalchemy import text

from backend.app import (accounts, ai_check, ai_providers as ai, ai_usage, lesson_coach as coach, lesson_dictation as dictation,
                         lesson_tutor as tutor, tracking)
from backend.tests import test_lesson_tutor as fixture

SWITCHES = {f"AI_{name.upper()}_PROVIDER": "" for name in ai.FEATURES}
AZURE = {"AZURE_OPENAI_ENDPOINT": "https://neo.openai.azure.com/", "AZURE_OPENAI_API_KEY": "azure-secret",
         "AZURE_OPENAI_TUTOR_DEPLOYMENT": "tutor-model", "AZURE_OPENAI_COACH_DEPLOYMENT": "coach-model",
         "AZURE_OPENAI_TRANSCRIPTION_DEPLOYMENT": "ears", "AZURE_OPENAI_REASONING_EFFORT": "",
         "AZURE_OPENAI_TRANSCRIPTION_API_VERSION": ""}
GOOGLE = {"GOOGLE_CLOUD_PROJECT": "neo-project", "GOOGLE_CLOUD_SERVICE_ACCOUNT_JSON": '{"private_key": "google-secret"}',
          "GOOGLE_CLOUD_LOCATION": "", "GOOGLE_CLOUD_THINKING_LEVEL": "", "GOOGLE_CLOUD_DICTATION_MODEL": ""}
READY = {**SWITCHES, **AZURE, **GOOGLE, "LESSON_TUTOR_ENABLED": "true"}
ON = {**READY, **{f"AI_{name.upper()}_PROVIDER": home for name, (home, _) in ai.FEATURES.items()}}
REAL_CLIENT = httpx.AsyncClient


def reply(content="Una pista."):
    return {"choices": [{"message": {"content": content}}]}


class ProviderCase(unittest.TestCase):
    """Real request code against a fake network, so addresses, headers and bodies are the ones sent."""

    def network(self, environment, answer):
        self.sent = []

        def handle(request):
            self.sent.append(request)
            return answer(request) if callable(answer) else answer

        def client(*args, **kwargs):
            return REAL_CLIENT(transport=httpx.MockTransport(handle), timeout=5)

        for item in (patch.dict("os.environ", environment), patch.object(httpx, "AsyncClient", client),
                     patch.object(ai, "google_token", return_value="short-token")):
            item.start()
            self.addCleanup(item.stop)

    def body(self, index=0):
        return json.loads(self.sent[index].content)


class RoutingTests(ProviderCase):
    def test_every_feature_stays_on_openrouter_until_its_switch_is_set(self):
        with patch.dict("os.environ", READY):
            self.assertEqual({"openrouter"}, {ai.route(name) for name in ai.FEATURES}, "keys alone switch nothing")
        with patch.dict("os.environ", ON):
            self.assertEqual({"tutor": "azure", "coach": "azure", "transcription": "azure", "speech": "google",
                              "dictation": "google"}, {name: ai.route(name) for name in ai.FEATURES})
        with patch.dict("os.environ", {**READY, "AI_COACH_PROVIDER": "azure"}):
            self.assertEqual(["coach"], [name for name in ai.FEATURES if ai.route(name) != "openrouter"])

    def test_an_unfinished_or_misspelled_switch_keeps_learners_on_openrouter(self):
        for change in ({"AZURE_OPENAI_API_KEY": ""}, {"AZURE_OPENAI_TUTOR_DEPLOYMENT": " "}, {"AI_TUTOR_PROVIDER": "azzure"},
                       {"AI_TUTOR_PROVIDER": "google"}):
            with patch.dict("os.environ", {**ON, **change}), self.assertLogs("ai_providers", "WARNING") as logs:
                self.assertEqual("openrouter", ai.route("tutor"))
            self.assertNotIn("azure-secret", str(logs.output))

    def test_chat_goes_to_openrouter_unchanged_when_off(self):
        self.network(READY, httpx.Response(500))
        openrouter, body = AsyncMock(return_value=reply()), {"model": "openai/gpt-4.1-mini"}
        self.assertEqual(reply(), asyncio.run(ai.chat("tutor", body, openrouter)))
        openrouter.assert_awaited_once_with("chat/completions", body)
        self.assertEqual([], self.sent)


    def test_a_reasoning_model_gets_no_temperature_and_does_not_think(self):
        self.assertEqual({"model": "openai/gpt-6-luna", "reasoning": {"effort": "none"}},
                         ai.openrouter_model("openai/gpt-6-luna", 0.1))
        for model in ("openai/gpt-4.1-mini", "google/gemini-3.8-flash"):
            self.assertEqual({"model": model, "temperature": 0.1}, ai.openrouter_model(model, 0.1))

    def test_the_live_features_left_the_models_that_openai_retires(self):
        with patch.dict("os.environ", READY):
            for name in ("OPENROUTER_TUTOR_MODEL", "OPENROUTER_COACH_MODEL"):
                os.environ.pop(name, None)
            body = tutor.chat_body(tutor.ChatRequest(lesson_id="x", slide_id="x", content_revision=1, message="Hola"), {})
            self.assertEqual("openai/gpt-6-luna", body["model"])
            self.assertNotIn("temperature", body)
            sent = AsyncMock(side_effect=HTTPException(503))
            with patch.object(coach, "provider_request", sent), self.assertRaises(HTTPException):
                asyncio.run(coach.write(None, {}))
            self.assertEqual("openai/gpt-6-luna", sent.await_args.args[1]["model"])
            self.assertNotIn("temperature", sent.await_args.args[1])


class AzureTests(ProviderCase):
    BODY = {"model": "openai/gpt-4.1-mini", "messages": [{"role": "user", "content": "Hola"}], "temperature": 0.1,
            "max_tokens": 350, "provider": {"data_collection": "deny"}, "response_format": {"type": "json_schema"}}

    def test_chat_request_uses_the_deployment_and_keeps_the_key_in_a_header(self):
        self.network(ON, httpx.Response(200, json=reply()))
        openrouter = AsyncMock()
        self.assertEqual(reply(), asyncio.run(ai.chat("tutor", self.BODY, openrouter)))
        openrouter.assert_not_awaited()
        self.assertEqual("https://neo.openai.azure.com/openai/v1/chat/completions", str(self.sent[0].url))
        self.assertEqual("azure-secret", self.sent[0].headers["api-key"])
        self.assertEqual({"model": "tutor-model", "messages": self.BODY["messages"], "max_completion_tokens": 350,
                          "reasoning_effort": "none", "response_format": {"type": "json_schema"}}, self.body())

    def test_reasoning_setting_fits_both_kinds_of_model(self):
        with patch.dict("os.environ", {**ON, "AZURE_OPENAI_REASONING_EFFORT": "off"}):
            sent = ai.azure_chat_request("coach", self.BODY)[2]
            self.assertEqual(("coach-model", 0.1, 350), (sent["model"], sent["temperature"], sent["max_completion_tokens"]))
            self.assertNotIn("reasoning_effort", sent)
        with patch.dict("os.environ", {**ON, "AZURE_OPENAI_REASONING_EFFORT": "low"}):
            sent = ai.azure_chat_request("coach", self.BODY)[2]
            self.assertEqual("low", sent["reasoning_effort"])
            self.assertGreater(sent["max_completion_tokens"], 1000, "thinking must not eat the reply")

    def test_errors_are_generic_never_retried_and_never_fall_back(self):
        for response, code in ((httpx.Response(500, text="private"), 503), (httpx.Response(429, text="private"), 429),
                               (httpx.Response(200, json={"error": "private"}), 503), (httpx.Response(200, text="private"), 503)):
            self.network(ON, response)
            openrouter = AsyncMock()
            with self.assertRaises(HTTPException) as error:
                asyncio.run(ai.chat("tutor", self.BODY, openrouter))
            self.assertEqual(code, error.exception.status_code)
            self.assertNotIn("private", error.exception.detail)
            self.assertEqual(1, len(self.sent))
            openrouter.assert_not_awaited()

    def test_kill_switch_and_plain_http_stop_before_the_network(self):
        for change in ({"LESSON_TUTOR_ENABLED": "false"}, {"AZURE_OPENAI_ENDPOINT": "http://neo.openai.azure.com"}):
            self.network({**ON, **change}, httpx.Response(200, json=reply()))
            for call in (ai.azure_chat("tutor", self.BODY), ai.azure_transcription(b"sound", "m4a")):
                with self.assertRaises(HTTPException) as error:
                    asyncio.run(call)
                self.assertEqual(503, error.exception.status_code)
            self.assertEqual([], self.sent)

    def test_transcription_uploads_the_recording_as_a_file(self):
        self.network(ON, httpx.Response(200, json={"text": "¿Por qué is?"}))
        self.assertEqual({"text": "¿Por qué is?"}, asyncio.run(ai.azure_transcription(b"recording", "m4a")))
        url = self.sent[0].url
        self.assertEqual("/openai/deployments/ears/audio/transcriptions", url.path)
        self.assertEqual("2025-04-01-preview", url.params["api-version"])
        self.assertIn(b'filename="audio.m4a"', self.sent[0].content)
        self.assertIn(b"recording", self.sent[0].content)

    def test_firefox_recordings_are_converted_first(self):
        self.network(ON, httpx.Response(200, json={"text": "Hola"}))
        with patch.object(ai, "as_mp3", return_value=b"converted") as convert:
            asyncio.run(ai.azure_transcription(b"ogg-sound", "ogg"))
        convert.assert_called_once_with(b"ogg-sound")
        self.assertIn(b'filename="audio.mp3"', self.sent[0].content)
        self.assertGreater(len(ai.as_mp3(ai_check.as_wav(bytes(48_000)))), 500)
        with self.assertRaises(HTTPException) as error:
            ai.as_mp3(b"not audio")
        self.assertEqual(422, error.exception.status_code)


class GoogleTests(ProviderCase):
    def test_voice_uses_the_approved_voice_and_keeps_the_notes_out_of_the_text(self):
        pcm = bytes(4800)
        chunk = {"candidates": [{"content": {"parts": [{"inlineData": {"data": base64.b64encode(pcm).decode()}}]}}]}
        self.network(ON, httpx.Response(200, text=f"data: {json.dumps(chunk)}\n\ndata: {json.dumps(chunk)}\n\n"))
        with patch.object(tutor, "provider_request", new_callable=AsyncMock) as openrouter, \
                patch.object(tutor, "google_speech", new_callable=AsyncMock) as ai_studio, \
                patch.object(tutor, "pcm_to_mp3", return_value=b"mp3") as encode:
            self.assertEqual(b"mp3", asyncio.run(tutor.synthesize_speech("Hola.", "google/gemini-3.8-flash-tts", "ffmpeg")))
        openrouter.assert_not_awaited()
        ai_studio.assert_not_awaited()
        self.assertEqual(pcm * 2, encode.call_args.args[0])
        self.assertEqual("https://aiplatform.googleapis.com/v1/projects/neo-project/locations/global/publishers/google/"
                         "models/gemini-3.8-flash-tts:streamGenerateContent?alt=sse", str(self.sent[0].url))
        self.assertEqual("Bearer short-token", self.sent[0].headers["authorization"])
        part = self.body()["contents"][0]["parts"][0]
        self.assertEqual("Hola.", part["text"])
        self.assertEqual(tutor.TUTOR_SPEECH_INSTRUCTIONS, part["speechMetadata"]["style"])
        self.assertEqual({"voice": "Sulafat"}, self.body()["generationConfig"]["speechConfig"]["voiceConfig"])

    def test_regional_address(self):
        with patch.dict("os.environ", {**ON, "GOOGLE_CLOUD_LOCATION": "us"}):
            self.assertTrue(ai.google_url("google/m", "x").startswith(
                "https://aiplatform.us.rep.googleapis.com/v1/projects/neo-project/locations/us/"))

    def test_voice_failure_is_generic(self):
        for response in (httpx.Response(500, text="private"), httpx.Response(200, text='data: {"error": "private"}\n\n')):
            self.network(ON, response)
            with self.assertRaises(HTTPException) as error:
                asyncio.run(ai.google_cloud_speech("Hola.", "m", "Sulafat", "notes"))
            self.assertEqual(503, error.exception.status_code)
            self.assertNotIn("private", error.exception.detail)

    def test_dictation_photo_is_read_with_the_same_words_and_shape(self):
        written = json.dumps({"lines": ["She is reading."], "legible": True})
        self.network(ON, httpx.Response(200, json={"candidates": [{"finishReason": "STOP", "content": {
            "parts": [{"text": "thinking", "thought": True}, {"text": written}]}}]}))
        data = asyncio.run(dictation.read_photo(b"\xff\xd8\xffphoto", "Only read.", "Transcribe.",
                                                dictation.SET_RESPONSE_FORMAT, 1200))
        self.assertEqual((["She is reading."], True), dictation.set_transcription(data))
        sent = self.body()
        self.assertEqual("Only read.", sent["systemInstruction"]["parts"][0]["text"])
        image = sent["contents"][0]["parts"][1]["inlineData"]
        self.assertEqual(("image/jpeg", b"\xff\xd8\xffphoto"), (image["mimeType"], base64.b64decode(image["data"])))
        config = sent["generationConfig"]
        self.assertEqual("LOW", config["thinkingConfig"]["thinkingLevel"], "this service refuses MINIMAL")
        self.assertGreater(config["maxOutputTokens"], 1200)
        self.assertEqual("OBJECT", config["responseSchema"]["type"])
        self.assertNotIn("additionalProperties", json.dumps(config))

    def test_a_blocked_photo_and_a_bad_credential_stay_generic(self):
        self.network(ON, httpx.Response(200, json={"promptFeedback": {"blockReason": "private"}}))
        with self.assertRaises(HTTPException) as error:
            asyncio.run(ai.google_chat("dictation", {"messages": [{"role": "user", "content": "x"}], "max_tokens": 5}))
        self.assertEqual(503, error.exception.status_code)

    def test_a_bad_credential_is_never_logged(self):
        with patch.dict("os.environ", ON), self.assertLogs("ai_providers", "WARNING") as logs, \
                self.assertRaises(HTTPException) as error:
            ai.google_token()
        self.assertEqual(503, error.exception.status_code)
        self.assertNotIn("google-secret", str(logs.output) + error.exception.detail)


class SwitchedFeatureTests(ProviderCase):
    setUp = fixture.LessonTutorTests.setUp
    tearDown = fixture.LessonTutorTests.tearDown
    post = fixture.LessonTutorTests.post

    def test_written_and_spoken_tutor_replies_come_from_azure(self):
        self.network(ON, lambda request: httpx.Response(200, json=reply()) if b'"stream"' not in request.content
                     else httpx.Response(200, text='data: {"choices": []}\n\ndata: ' + json.dumps(
                         {"choices": [{"delta": {"content": "Una pista."}}]}) + "\n\ndata: [DONE]\n\n"))
        # TestClient has its own transport, so only provider calls reach the fake network.
        self.assertEqual("Una pista.", self.post(message="Ayuda").json()["reply"])
        seen = []
        body = tutor.chat_body(tutor.ChatRequest(**self.body, message="Ayuda"), tutor.resolve_context(tutor.CardContext(**self.body)))
        self.assertEqual("Una pista.", asyncio.run(tutor.provider_stream_text(body, seen.append)))
        self.assertEqual(["Una pista."], seen)
        self.assertEqual({"neo.openai.azure.com"}, {request.url.host for request in self.sent})
        self.assertNotIn("provider", self.body_of(1))
        self.assertTrue(self.body_of(1)["stream"])

    def body_of(self, index):
        return json.loads(self.sent[index].content)

    def test_dictated_questions_are_transcribed_by_azure(self):
        self.network(ON, httpx.Response(200, json={"text": "¿Por qué is?"}))
        result = self.post("transcribe", audio=base64.b64encode(b"audio").decode(), format="m4a")
        self.assertEqual({"text": "¿Por qué is?"}, result.json())
        self.assertEqual("neo.openai.azure.com", self.sent[0].url.host)


class LastingLimitTests(unittest.TestCase):
    setUp = fixture.LessonTutorTests.setUp
    tearDown = fixture.LessonTutorTests.tearDown
    post = fixture.LessonTutorTests.post

    def restart(self):
        tutor._hits.clear()
        tutor._restored.clear()
        coach._day.update(date="", total=0, learners={})

    def test_a_restart_does_not_give_the_learner_a_new_allowance(self):
        with patch.object(tutor, "provider_request", new_callable=AsyncMock, return_value=reply()) as provider:
            for _ in range(20):
                self.assertEqual(200, self.post(message="Ayuda").status_code)
            self.restart()
            self.assertEqual(429, self.post(message="Ayuda").status_code)
            self.assertEqual(20, provider.await_count)

    def test_the_day_limit_is_per_learner_and_old_uses_are_forgotten(self):
        now = time.time()
        ai_usage.record("tutor", "busy", now - 3600, 180)
        ai_usage.record("tutor", "yesterday", now - 90_000, 180)
        for user in ("busy", "yesterday"):
            tutor.restore_usage(user)
        with self.assertRaises(HTTPException) as error:
            tutor.charge_tutor({"user_id": "busy"})
        self.assertEqual(429, error.exception.status_code)
        tutor.charge_tutor({"user_id": "yesterday"})
        tutor.charge_tutor({"user_id": "someone-else"})
        with self.engine.connect() as db:
            self.assertEqual(182, db.execute(text("SELECT COUNT(*) FROM ai_usage")).scalar_one(), "the old uses are deleted")

    def test_the_coach_keeps_its_daily_limits_after_a_restart(self):
        self.restart()
        for _ in range(coach.DAILY_PER_LEARNER):
            coach.reserve("fan")
        self.restart()
        with self.assertRaises(HTTPException):
            coach.reserve("fan")
        coach.reserve("someone-else")
        self.assertEqual(coach.DAILY_PER_LEARNER + 1, coach._day["total"])
        self.restart()

    def test_only_an_account_a_limit_and_a_time_are_kept_and_deletion_removes_them(self):
        with patch.object(tutor, "provider_request", new_callable=AsyncMock, return_value=reply()):
            self.post(message="A private question")
        with self.engine.connect() as db:
            row = dict(db.execute(text("SELECT * FROM ai_usage")).mappings().one())
        self.assertEqual({"user_id", "kind", "used_at"}, set(row))
        tracking.delete_user_and_activity(row["user_id"])
        self.assertEqual([], ai_usage.recent("tutor", 0))

    def test_a_database_problem_never_costs_the_learner_a_reply(self):
        with patch.object(self.engine, "begin", side_effect=RuntimeError("private")), self.assertLogs("ai_usage", "WARNING") as logs:
            ai_usage.record("tutor", "learner", time.time())
        self.assertNotIn("private", str(logs.output))


class CheckCommandTests(ProviderCase):
    def test_it_names_missing_settings_and_prints_no_key(self):
        def answer(request):
            if "transcriptions" in request.url.path:
                return httpx.Response(200, json={"text": ai_check.LINE})
            if "tts" in request.url.path:
                audio = base64.b64encode(bytes(48_000)).decode()
                return httpx.Response(200, text="data: " + json.dumps(
                    {"candidates": [{"content": {"parts": [{"inlineData": {"data": audio}}]}}]}) + "\n\n")
            if "aiplatform" in request.url.host:
                return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": "{}"}]}}]})
            return httpx.Response(200, json=reply())
        self.network({**READY, "AZURE_OPENAI_COACH_DEPLOYMENT": ""}, answer)
        with patch("builtins.print") as output:
            self.assertFalse(asyncio.run(ai_check.run()))
        printed = " ".join(str(call.args[0]) for call in output.call_args_list)
        self.assertEqual(4, printed.count("OK "))
        self.assertIn("coach (azure): add AZURE_OPENAI_COACH_DEPLOYMENT", printed)
        self.assertNotIn("secret", printed)


if __name__ == "__main__":
    unittest.main()
