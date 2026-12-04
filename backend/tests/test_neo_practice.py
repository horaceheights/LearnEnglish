import os
import unittest
from unittest.mock import AsyncMock, patch

from backend.app import neo_practice as neo
from backend.tests import test_lesson_tutor as fixture

ENV = {"NEO_PILOT_ENABLED": "true", "ELEVENLABS_AGENTS_API_KEY": "k", "NEO_AGENT_ID": "agent", "SIMLI_API_KEY": "s",
       "NEO_SIMLI_FACE_ID": "face", "CLERK_QA_SUBJECTS": "other, learner"}
PASSES = {"simli_token": "simli-pass", "signed_url": "wss://example.test/signed"}


class NeoPracticeTests(unittest.TestCase):
    def setUp(self):
        fixture.LessonTutorTests.setUp(self)
        self.clock = 1_800_000_000
        self.extra = [patch.dict(os.environ, ENV), patch.object(neo.time, "time", side_effect=lambda: self.clock),
                      patch.object(neo, "provider_passes", new_callable=AsyncMock, return_value=dict(PASSES))]
        self.providers = None
        for item in self.extra:
            started = item.start()
            if isinstance(started, AsyncMock):
                self.providers = started
        neo._variables.clear()

    def tearDown(self):
        for item in reversed(self.extra):
            item.stop()
        fixture.LessonTutorTests.tearDown(self)

    def status(self, unit="unit-1"):
        return self.client.get("/api/account/neo/status", params={"unit_id": unit}, headers=self.headers)

    def ticket(self, unit="unit-1"):
        response = self.client.post("/api/account/neo/session", headers=self.headers, json={"unit_id": unit})
        self.assertEqual(200, response.status_code, response.text)
        path = response.json()["path"]
        self.assertTrue(path.startswith("/neo/practice#t="))
        return path.split("#t=")[1]

    def start(self, ticket):
        return self.client.post("/neo/practice/start", json={"ticket": ticket})

    def run_session(self, seconds):
        ticket = self.ticket()
        self.assertEqual(200, self.start(ticket).status_code)
        self.clock += seconds
        self.assertEqual(204, self.client.post("/neo/practice/end", json={"ticket": ticket}).status_code)
        return ticket

    def test_only_signed_in_qa_accounts_with_the_pilot_on_see_neo(self):
        self.assertEqual(401, self.client.get("/api/account/neo/status", params={"unit_id": "unit-1"}).status_code)
        self.assertEqual(401, self.client.post("/api/account/neo/session", json={"unit_id": "unit-1"}).status_code)
        self.assertEqual({"available": True, "remaining": 1, "limit": 0, "reply_limit": 6}, self.status().json())
        with patch.object(neo, "WEEKLY_SESSIONS", 2):
            self.assertEqual({"available": True, "remaining": 2, "limit": 2, "reply_limit": 6}, self.status().json())
        self.assertFalse(self.status("unit-2").json()["available"])
        for change in ({"CLERK_QA_SUBJECTS": "someone-else"}, {"NEO_PILOT_ENABLED": "false"}, {"NEO_SIMLI_FACE_ID": ""}):
            with patch.dict(os.environ, change):
                self.assertFalse(self.status().json()["available"], change)
                response = self.client.post("/api/account/neo/session", headers=self.headers, json={"unit_id": "unit-1"})
                self.assertEqual(403, response.status_code, change)
        self.assertEqual(403, self.client.post("/api/account/neo/session", headers=self.headers,
                                               json={"unit_id": "unit-2"}).status_code)

    def test_ticket_works_once_and_returns_server_content_without_keys(self):
        ticket = self.ticket()
        result = self.start(ticket)
        self.assertEqual(200, result.status_code, result.text)
        body = result.json()
        self.assertEqual(PASSES, {key: body[key] for key in PASSES})
        self.assertEqual((6, 240), (body["reply_limit"], body["max_seconds"]))
        self.assertEqual((50, neo.WRAP_UP_NOTE), (body["wrap_up_seconds"], body["wrap_up_note"]))
        self.assertIn("People", body["dynamic_variables"]["unit_title"])
        self.assertIn("He is a boy.", body["dynamic_variables"]["unit_content"])
        self.assertNotIn("agent", result.text.replace("agent_response", ""))
        self.assertEqual(410, self.start(ticket).status_code)
        self.assertEqual(410, self.start("x" * 40).status_code)
        stale = self.ticket()
        self.clock += neo.TICKET_SECONDS + 1
        self.assertEqual(410, self.start(stale).status_code)

    def test_no_weekly_limit_for_now(self):
        self.assertEqual(0, neo.WEEKLY_SESSIONS)  # user, 2026-12-04: no weekly limit while testing
        for _ in range(4):
            self.run_session(180)
        self.assertEqual(1, self.status().json()["remaining"])
        self.ticket()

    @patch.object(neo, "WEEKLY_SESSIONS", 2)
    def test_two_conversations_a_week_and_failed_starts_are_free(self):
        self.run_session(10)  # dropped at once: does not use up the week
        self.assertEqual(2, self.status().json()["remaining"])
        self.run_session(180)
        self.assertEqual(1, self.status().json()["remaining"])
        open_ticket = self.ticket()
        self.assertEqual(200, self.start(open_ticket).status_code)  # never reports its end
        self.assertEqual(0, self.status().json()["remaining"])
        refused = self.client.post("/api/account/neo/session", headers=self.headers, json={"unit_id": "unit-1"})
        self.assertEqual(409, refused.status_code)
        self.clock += neo.WEEK_SECONDS + 1
        self.assertEqual(2, self.status().json()["remaining"])

    @patch.object(neo, "WEEKLY_SESSIONS", 2)
    def test_tickets_issued_together_cannot_exceed_the_week(self):
        tickets = [self.ticket() for _ in range(3)]
        self.assertEqual([200, 200, 409], [self.start(ticket).status_code for ticket in tickets])

    def test_provider_failure_gives_the_ticket_back(self):
        from fastapi import HTTPException
        ticket = self.ticket()
        self.providers.side_effect = HTTPException(503, neo.UNAVAILABLE)
        self.assertEqual(503, self.start(ticket).status_code)
        self.assertEqual(1, self.status().json()["remaining"])
        self.providers.side_effect = None
        self.assertEqual(200, self.start(ticket).status_code)

    def test_daily_ticket_bound(self):
        for _ in range(neo.DAILY_TICKETS):
            self.ticket()
        response = self.client.post("/api/account/neo/session", headers=self.headers, json={"unit_id": "unit-1"})
        self.assertEqual(429, response.status_code)

    def test_page_and_agent_contract(self):
        page = self.client.get("/neo/practice")
        self.assertEqual(200, page.status_code)
        self.assertEqual("no-store", page.headers["cache-control"])
        self.assertIn("Neo es una IA", page.text)
        self.assertIn("simli-client@3.2.0", page.text)  # pinned, never a floating version
        # A video call: hang up, mute, hold-to-talk and subtitles, and the app screen closes on request.
        for control in ('id="finish"', 'id="mute"', 'id="hold"', 'id="cc"', "ReactNativeWebView?.postMessage('close')"):
            self.assertIn(control, page.text)
        # It rings at once inside the app, and a finished call beeps and returns to the lessons.
        for behavior in ("else if (inApp) start();", "ring();", "hangUpSound();", "if (inApp && !bad) setTimeout(leave, 1100);"):
            self.assertIn(behavior, page.text)
        with patch.dict(os.environ, {"NEO_PILOT_ENABLED": "false"}):
            self.assertEqual(503, self.start("x" * 40).status_code)
        body = neo.agent_body("voice")
        self.assertTrue(body["platform_settings"]["auth"]["enable_auth"])
        self.assertEqual("pcm_16000", body["conversation_config"]["tts"]["agent_output_audio_format"])
        self.assertEqual(neo.MAX_SECONDS, body["conversation_config"]["conversation"]["max_duration_seconds"])
        self.assertIn("You are an AI", neo.PROMPT)
        # A call lasts its four minutes: replies are not counted, and Neo closes when the page sends the TIME note.
        self.assertNotIn("reply number", neo.PROMPT)
        self.assertIn('starts with "TIME:"', neo.PROMPT)
        self.assertTrue(neo.WRAP_UP_NOTE.startswith("TIME:"))
        self.assertIn("type: 'contextual_update', text: state.wrapNote", page.text)
        self.assertNotIn("state.limit", page.text)
        self.assertIn("no pictures", neo.PROMPT)
        self.assertIn("Never comment on pronunciation", neo.PROMPT)
        self.assertEqual({"unit-1": "a1"}, neo.NEO_UNITS)


if __name__ == "__main__":
    unittest.main()
