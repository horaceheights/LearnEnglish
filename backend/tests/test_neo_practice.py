import json
import os
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

from backend.app import neo_practice as neo
from backend.tests import test_lesson_tutor as fixture

ENV = {"NEO_PILOT_ENABLED": "true", "ELEVENLABS_AGENTS_API_KEY": "k", "SIMLI_API_KEY": "s"}
FIRST_UNITS = {"unit-1": "en", "es-a1-unit-1": "es", "de-a1-unit-1": "de", "fr-a1-unit-1": "fr", "pt-a1-unit-1": "pt", "it-a1-unit-1": "it"}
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

    def tearDown(self):
        for item in reversed(self.extra):
            item.stop()
        fixture.LessonTutorTests.tearDown(self)

    def status(self, unit="unit-1"):
        return self.client.get("/api/account/neo/status", params={"unit_id": unit}, headers=self.headers)

    def ticket(self, unit="unit-1", help=None):
        body = {"unit_id": unit} if help is None else {"unit_id": unit, "help": help}
        response = self.client.post("/api/account/neo/session", headers=self.headers, json=body)
        self.assertEqual(200, response.status_code, response.text)
        path = response.json()["path"]
        self.assertTrue(path.startswith("/neo/practice#t="))
        ticket, self.page_help = path.split("#t=")[1].split("&h=")
        return ticket

    def start(self, ticket, help=None):
        return self.client.post("/neo/practice/start", json={"ticket": ticket} if help is None else {"ticket": ticket, "help": help})

    def run_session(self, seconds):
        ticket = self.ticket()
        self.assertEqual(200, self.start(ticket).status_code)
        self.clock += seconds
        self.assertEqual(204, self.client.post("/neo/practice/end", json={"ticket": ticket}).status_code)
        return ticket

    def test_every_signed_in_account_with_the_pilot_on_sees_neo(self):
        self.assertEqual(401, self.client.get("/api/account/neo/status", params={"unit_id": "unit-1"}).status_code)
        self.assertEqual(401, self.client.post("/api/account/neo/session", json={"unit_id": "unit-1"}).status_code)
        self.assertEqual({"available": True, "remaining": 1, "limit": 0, "reply_limit": 6}, self.status().json())
        with patch.object(neo, "WEEKLY_SESSIONS", 2):
            self.assertEqual({"available": True, "remaining": 2, "limit": 2, "reply_limit": 6}, self.status().json())
        self.assertFalse(self.status("unit-99").json()["available"])
        # Not only QA accounts any more (user, 2026-12-07: "all accounts").
        with patch.dict(os.environ, {"CLERK_QA_SUBJECTS": "someone-else"}):
            self.assertTrue(self.status().json()["available"])
        for change in ({"NEO_PILOT_ENABLED": "false"}, {"SIMLI_API_KEY": ""}):
            with patch.dict(os.environ, change):
                self.assertFalse(self.status().json()["available"], change)
                response = self.client.post("/api/account/neo/session", headers=self.headers, json={"unit_id": "unit-1"})
                self.assertEqual(403, response.status_code, change)
        self.assertEqual(403, self.client.post("/api/account/neo/session", headers=self.headers,
                                               json={"unit_id": "unit-99"}).status_code)

    def test_ticket_works_once_and_returns_server_content_without_keys(self):
        ticket = self.ticket()
        result = self.start(ticket)
        self.assertEqual(200, result.status_code, result.text)
        body = result.json()
        self.assertEqual(PASSES, {key: body[key] for key in PASSES})
        self.assertEqual((6, 480), (body["reply_limit"], body["max_seconds"]))
        # User, 2026-12-29: a call that runs long ends with Neo's own goodbye, with a minute left to say it.
        self.assertEqual((420, "[TIME IS UP]"), (body["wrap_seconds"], body["time_up"]))
        self.assertIn("People", body["dynamic_variables"]["unit_title"])
        self.assertIn("He is a boy.", body["dynamic_variables"]["unit_content"])
        # The photos on screen, in the order Neo is told, and his own words for moving on and for ending.
        self.assertTrue(3 <= len(body["photos"]) <= neo.PHOTO_COUNT)
        self.assertEqual(len(body["photos"]), len(set(body["photos"])))
        for number, url in enumerate(body["photos"], 1):
            self.assertRegex(url, r"^/lesson-assets/[\w.-]+\.webp$")
            self.assertIn(f"Photo {number} shows: ", body["dynamic_variables"]["unit_content"])
        self.assertEqual(("Next photo.", "Goodbye!", "es", "en"), (body["photo_cue"], body["goodbye"], body["help"], body["target"]))
        self.assertTrue(body["dynamic_variables"]["hello"].startswith("¡Hola"))
        self.providers.assert_awaited_with("en")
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
        # The page shows the lesson photo, keeps the whole transcript, drops voice directions such as [happy],
        # and speaks English to a learner whose help language is English.
        for part in ('id="photo"', "function cue(text)", "$('subs').scrollTop = $('subs').scrollHeight", "const english = opened.get('h') === 'en'",
                     "replace(/\\[[^\\]]{1,24}\\]/g, ' ')", "plain(state.lastNeo).includes(state.goodbye)"):
            self.assertIn(part, page.text)
        # Nothing is sent to Neo while he talks: a mid-call note made him stall and repeat himself.
        self.assertNotIn("contextual_update", page.text)
        self.assertNotIn("state.limit", page.text)
        # Neo plays on the loudspeaker at the media volume: any voice processing puts Android in phone-call mode.
        self.assertIn("echoCancellation: false, noiseSuppression: false, autoGainControl: false", page.text)
        # Without an echo canceller the microphone stays closed while his voice can still be heard.
        for part in ("now > state.playUntil + 700 && now > state.heardAt + 400", "$('audio').muted = down"):
            self.assertIn(part, page.text)
        # The time-up signal waits until he has finished his turn, is never shown, and his goodbye cannot be cut off.
        for part in ("now > state.playUntil + 600", "type: 'user_message', text: state.timeUpText", "if (state.timeUp) closing = true;",
                     "message.type === 'user_transcript' && !state.timeUp", "!state.muted && !state.timeUp && ("):
            self.assertIn(part, page.text)

    def test_every_language_course_has_its_call_in_the_learners_help_language(self):
        courses = neo.catalog()["courses"]
        self.assertEqual({"en", "es", "de", "fr", "pt", "it", "de+en", "fr+en", "pt+en", "it+en"}, set(courses))
        self.assertEqual(len(courses), len({course["agent_id"] for course in courses.values()}))
        for unit, target in FIRST_UNITS.items():
            self.assertTrue(self.status(unit).json()["available"], unit)
            self.assertEqual(target, courses[neo.course_key(unit)]["target"])
        # English is taught with Spanish help and Spanish with English help; the others in either.
        self.assertEqual(("en", "en", "es"), (neo.course_key("unit-1", "en"), neo.course_key("unit-1", "es"), neo.course_key("es-a1-unit-1", "es")))
        for base in ("de", "fr", "pt", "it"):
            unit = f"{base}-a1-unit-1"
            self.assertEqual((base, f"{base}+en"), (neo.course_key(unit, "es"), neo.course_key(unit, "en")))
            # A help language Neo does not speak, or none from an older app: English.
            self.assertEqual((f"{base}+en", f"{base}+en"), (neo.course_key(unit, "de"), neo.course_key(unit)))
        self.assertEqual("", neo.course_key("unit-99"))
        for key, course in courses.items():
            prompt = course["prompt"]
            self.assertTrue(course["first_message"].startswith("{{hello}} "), key)
            self.assertEqual(1, course["first_message"].count("{{unit_intro}}"), key)
            self.assertNotRegex(course["first_message"], r"\d", key)  # no unit number of its own
            self.assertEqual(("gemini-3.8-flash", "eleven_v4_turbo"), (course["llm"], course["voice_model"]), key)
            for rule in ("You are an AI", "{{unit_content}}", "ACCEPT WHAT A NATIVE SPEAKER WOULD UNDERSTAND AS RIGHT", "WHEN THE CALL ENDS",
                         "PHOTOS THAT ARE NOT ABOUT WHO SOMEONE IS",
                         course["cue"], "Never comment on pronunciation"):
                self.assertIn(rule, prompt, (key, rule))
            # The goodbye when the time is up, in the learner's help language (user's words, 2026-12-29).
            time_up = {"es": ("se nos acabó el tiempo", "¡Me tengo que ir!"), "en": ("our time is up for this call", "I need to go now.")}
            for words in (neo.TIME_UP, *time_up[course["help"]], course["goodbye"]):
                self.assertIn(words, prompt.split("- WHEN THE TIME IS UP.")[1], (key, words))
            for mark in ("<es>", "</es>", "{cue}", "{goodbye}"):
                self.assertNotIn(mark, prompt + course["first_message"], (key, mark))

    def test_every_unit_of_every_course_has_a_call(self):
        # User, 2026-12-31: "Neo needs to be available for every unit not just unit 1 for all languages".
        # A new unit fails here until scripts/neo_pilot_agent.py is run again (--offline is enough).
        generated = Path(__file__).resolve().parents[2] / "mobile" / "src" / "generated" / "all-courses.json"
        shipped = {lesson["unit_id"] for lesson in json.loads(generated.read_text(encoding="utf-8"))}
        units = neo.catalog()["units"]
        self.assertEqual(shipped, set(units))
        for unit_id, unit in units.items():
            self.assertTrue(neo.course_key(unit_id, "es") and neo.course_key(unit_id, "en"), unit_id)
            self.assertLessEqual(len(unit["unit_content"]), 7000, unit_id)
            number = unit_id.rsplit("-", 1)[1]
            self.assertTrue(unit["intro"]["es"].startswith(f"la Unidad {number}: "), unit_id)
            self.assertTrue(unit["intro"]["en"].startswith(f"Unit {number}: "), unit_id)
            for _ in range(5):
                deck = neo.photo_deck(unit_id)
                self.assertEqual(neo.PHOTO_COUNT, len(deck), unit_id)
                for part in ("url", "shows"):
                    self.assertEqual(neo.PHOTO_COUNT, len({photo[part] for photo in deck}), (unit_id, part))
                for photo in deck:
                    self.assertRegex(photo["url"], r"^/lesson-assets/[\w.-]+\.webp$")
                    # A question alone gives the learner nothing to answer from the photo.
                    self.assertFalse(photo["shows"].endswith("?"), (unit_id, photo["shows"]))

    def test_a_question_goes_with_the_photo_of_its_answer(self):
        shows = {photo["url"]: photo["shows"] for lesson in neo.catalog()["units"]["unit-7"]["lessons"] for photo in lesson}
        self.assertEqual("How is the weather today? It is sunny.", shows["/lesson-assets/a1_sunny.webp"])
        self.assertNotIn("/lesson-assets/a1_photo_u7_approved_weather_question_v1.webp", shows)

    def test_a_later_unit_is_announced_by_its_own_name(self):
        ticket = self.ticket("a1plus-unit-4", "es")
        body = self.start(ticket, "es").json()
        self.assertEqual("la Unidad 4: la vida en casa, hoy y ayer", body["dynamic_variables"]["unit_intro"])
        self.assertIn("Course level: A1+. Earlier units the learner has studied: A1 Unit 1", body["dynamic_variables"]["unit_content"])
        self.providers.assert_awaited_with("en")
        self.assertEqual("Unit 5: food, drinks and shopping",
                         neo.call_variables("de+en", "de-a1-unit-5", [])["unit_intro"])

    def test_a_french_call_with_english_help(self):
        ticket = self.ticket("fr-a1-unit-1", "en")
        self.assertEqual("en", self.page_help)
        body = self.start(ticket, "en").json()
        self.assertEqual(("Photo suivante.", "Au revoir !", "en", "fr"), (body["photo_cue"], body["goodbye"], body["help"], body["target"]))
        self.assertTrue(body["dynamic_variables"]["hello"].startswith("Hi"))
        self.providers.assert_awaited_with("fr+en")
        self.ticket("fr-a1-unit-1", "es")
        self.assertEqual("es", self.page_help)

    def test_neo_greets_by_first_name_only(self):
        hello = lambda name: neo.call_variables("en", "unit-1", [], name)["hello"]
        self.assertEqual("¡Hola, Ana!", hello("Ana María López"))
        self.assertEqual("¡Hola, José!", hello("  José_99 <b>"))
        self.assertEqual("¡Hola!", hello("Student"))  # the untouched signup placeholder is not a name
        self.assertEqual("¡Hola!", hello(""))
        self.assertEqual("Hi, Ana!", neo.call_variables("fr+en", "fr-a1-unit-1", [], "Ana")["hello"])


if __name__ == "__main__":
    unittest.main()
