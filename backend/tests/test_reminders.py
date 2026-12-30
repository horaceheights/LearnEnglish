"""Practice reminders sent from the server (docs/planning/server-reminders-plan.md)."""
import json
import re
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch

import httpx
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.pool import StaticPool

from backend.app import clerk_webhooks, learner_auth, legal, main, reminders, tracking

ROOT = Path(__file__).resolve().parents[2]
ISSUER = "https://test.clerk.accounts.dev"
PHONE = "ExponentPushToken[alice-phone-0001]"
TABLET = "ExponentPushToken[alice-tablet-001]"


def at(value: str) -> float:
    return datetime.fromisoformat(value).replace(tzinfo=timezone.utc).timestamp()


# Monday 4 January 2027. Seven in the evening in Mexico City is 01:00 UTC the next day.
MORNING = at("2027-01-04T15:00:00")
DUE = at("2027-01-05T01:00:00")


class FakeExpo:
    """Answers like Expo's push service and keeps what it was asked to send."""

    def __init__(self):
        self.sent, self.receipts, self.errors, self.status, self.failure = [], {}, {}, 200, None
        self.client = httpx.Client(transport=httpx.MockTransport(self.answer))

    def answer(self, request):
        body = json.loads(request.content)
        if str(request.url) == reminders.RECEIPTS_URL:
            return httpx.Response(200, json={"data": {key: self.receipts.get(key, {"status": "ok"}) for key in body["ids"]}})
        if self.failure:
            raise self.failure
        if self.status != 200:
            return httpx.Response(self.status, json={"errors": []})
        tickets = []
        for entry in body:
            error = self.errors.get(entry["to"])
            if error:
                tickets.append({"status": "error", "message": entry["to"], "details": {"error": error}})
            else:
                self.sent.append(entry)
                tickets.append({"status": "ok", "id": f"ticket-{len(self.sent)}"})
        return httpx.Response(200, json={"data": tickets})


class ReminderTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        self.sender = reminders.ReminderSender()
        self.now = MORNING
        for item in (patch.object(tracking, "engine", self.engine), patch.object(main, "APP_API_KEY", ""),
                     patch.object(learner_auth, "authenticate", side_effect=self.identity),
                     patch.object(learner_auth, "first_name", return_value=None),
                     patch.object(reminders, "sender", self.sender),
                     patch.object(reminders.time, "time", side_effect=lambda: self.now),
                     patch.dict("os.environ", {"REMINDER_PUSH_ACCOUNTS": "all"})):
            item.start()
            self.addCleanup(item.stop)
        self.addCleanup(self.engine.dispose)
        tracking.init_db()
        self.client = TestClient(main.app)
        self.addCleanup(self.client.close)
        self.expo = FakeExpo()
        self.addCleanup(self.expo.client.close)
        self.profile("alice", 10)

    @staticmethod
    def identity(request):
        token = request.headers.get("authorization", "").removeprefix("Bearer ")
        if token not in ("alice", "bob"):
            raise HTTPException(401, "No session")
        return learner_auth.Identity(ISSUER, token)

    def account(self, person="alice"):
        return self.client.get("/api/account", headers={"Authorization": f"Bearer {person}"}).json()

    def profile(self, person, minutes, target="en"):
        account = self.account(person)
        response = self.client.put(
            "/api/account/profile",
            headers={"Authorization": f"Bearer {person}", "X-Progress-Generation": account["generation"]},
            json={"display_name": "Ana", "version": account["profileVersion"],
                  "profile": {"languages": [{"target": target, "help": "es", "dailyMinutes": minutes, "daysPerWeek": 5}]}})
        self.assertEqual(200, response.status_code)

    def practice(self, seconds, day, target="en"):
        account = self.account()
        self.assertEqual(200, self.client.put(
            "/api/account/practice",
            headers={"Authorization": "Bearer alice", "X-Progress-Generation": account["generation"]},
            json={"target": target, "day": day, "seconds": seconds}).status_code)

    def register(self, person="alice", **changes):
        payload = {"token": PHONE, "platform": "android", "timezone": "America/Mexico_City",
                   "days": [0, 1, 2, 3, 4], "hour": 19, "minute": 0, "target": "en", "help": "es", **changes}
        return self.client.put("/api/account/reminder", headers={"Authorization": f"Bearer {person}"}, json=payload)

    def tokens(self):
        with self.engine.connect() as db:
            return sorted(db.execute(text("SELECT token FROM reminder_devices")).scalars())

    def run_at(self, moment, sender=None):
        self.now = moment
        return (sender or self.sender).run_once(self.expo.client, moment)

    # --- Registration

    def test_registration_answers_with_the_next_reminder(self):
        self.assertEqual({"sending": True, "next": DUE}, self.register().json())
        self.assertEqual([PHONE], self.tokens())

    def test_registration_needs_a_session_and_valid_values(self):
        self.assertEqual(401, self.register(person="nobody").status_code)
        for bad in ({"token": "abc"}, {"token": "https://example.com"}, {"timezone": "Mars/Base"},
                    {"timezone": "../etc/passwd"}, {"days": []}, {"days": [7]}, {"hour": 24}, {"minute": 60},
                    {"help": "it"}, {"target": "xx"}, {"platform": "web"}):
            self.assertEqual(422, self.register(**bad).status_code, bad)
        self.assertEqual([], self.tokens())

    def test_nobody_is_sent_anything_until_the_setting_allows_it(self):
        for value in ("", " , ", "user_other"):
            with patch.dict("os.environ", {"REMINDER_PUSH_ACCOUNTS": value}):
                self.assertFalse(self.register().json()["sending"])
                self.run_at(DUE)
        self.assertEqual([], self.expo.sent)
        with patch.dict("os.environ", {"REMINDER_PUSH_ACCOUNTS": ""}):
            self.assertFalse(reminders.sending_enabled())
        self.now = MORNING
        with patch.dict("os.environ", {"REMINDER_PUSH_ACCOUNTS": "user_other, alice"}):
            self.assertTrue(self.register().json()["sending"])
            self.assertFalse(self.register("bob", token=TABLET).json()["sending"])
            self.run_at(DUE)
        self.assertEqual([PHONE], [entry["to"] for entry in self.expo.sent])

    def test_a_phone_belongs_to_the_last_account_that_registered_it(self):
        self.register()
        self.profile("bob", 10, "de")
        self.register("bob", target="de")
        self.run_at(DUE)
        self.assertEqual(["🇩🇪 Deutsch"], [entry["title"] for entry in self.expo.sent])

    def test_removal_works_without_a_session(self):
        self.register()
        self.register(token=TABLET)
        self.assertEqual(200, self.client.post("/api/reminders/remove", json={"token": PHONE}).status_code)
        self.assertEqual([TABLET], self.tokens())
        self.assertEqual(200, self.client.post("/api/reminders/remove", json={"token": PHONE}).status_code)
        self.assertEqual(422, self.client.post("/api/reminders/remove", json={"token": "%"}).status_code)

    def test_removal_still_needs_the_app_key(self):
        with patch.object(main, "APP_API_KEY", "app"):
            self.assertEqual(401, self.client.post("/api/reminders/remove", json={"token": PHONE}).status_code)

    def test_deleting_the_account_forgets_its_phones(self):
        self.register()
        self.register("bob", token=TABLET)
        clerk_webhooks.erase_identity(ISSUER, "alice")
        self.assertEqual([TABLET], self.tokens())
        self.assertEqual(410, self.register().status_code)
        self.assertEqual([TABLET], self.tokens())

    def test_an_account_keeps_only_its_latest_phones(self):
        for number in range(reminders.DEVICES_PER_LEARNER + 3):
            self.now = MORNING + number
            self.register(token=f"ExponentPushToken[phone-number-{number:03}]")
        kept = self.tokens()
        self.assertEqual(reminders.DEVICES_PER_LEARNER, len(kept))
        self.assertEqual("ExponentPushToken[phone-number-003]", kept[0])

    # --- When

    def test_a_reminder_is_sent_once_at_its_time(self):
        self.register()
        self.assertEqual(DUE, self.run_at(DUE - 3600))
        self.assertEqual([], self.expo.sent)
        self.run_at(DUE)
        self.run_at(DUE + 60)
        [sent] = self.expo.sent
        self.assertEqual({"to": PHONE, "title": "🇺🇸 English", "sound": "default", "priority": "high",
                          "channelId": "practice-reminders-popup", "expiration": DUE + 7200},
                         {key: value for key, value in sent.items() if key != "body"})
        self.assertIn(sent["body"], [body.format(minutes=10) for body in reminders.BODIES["es"]])
        self.run_at(DUE + 86400)
        self.assertEqual(2, len(self.expo.sent))
        self.assertNotEqual(self.expo.sent[0]["body"], self.expo.sent[1]["body"])

    def test_two_copies_of_the_server_send_one_reminder(self):
        self.register()
        other = reminders.ReminderSender()
        stale = other.devices()
        self.run_at(DUE)
        with patch.object(other, "devices", return_value=stale):
            self.run_at(DUE, other)
        self.assertEqual(1, len(self.expo.sent))

    def test_only_the_chosen_days(self):
        # Friday 8 January; Saturday and Sunday are not chosen.
        self.register()
        friday = DUE + 4 * 86400
        for day in range(7):
            self.run_at(friday + day * 86400)
        self.assertEqual(5, len(self.expo.sent))
        self.assertEqual({friday + offset * 86400 + 7200 for offset in (0, 3, 4, 5, 6)},
                         {entry["expiration"] for entry in self.expo.sent})

    def test_a_met_goal_skips_only_that_day(self):
        self.register()
        self.practice(599, "2027-01-04")
        self.assertEqual(DUE, self.register().json()["next"])
        self.practice(600, "2027-01-04")
        self.practice(9000, "2027-01-05", "de")
        self.assertEqual(DUE + 86400, self.register().json()["next"])
        self.run_at(DUE)
        self.assertEqual([], self.expo.sent)
        self.run_at(DUE + 86400)
        self.assertEqual(1, len(self.expo.sent))

    def test_a_short_outage_is_caught_up_and_a_long_one_is_not(self):
        self.register()
        self.run_at(DUE + 59 * 60)
        self.assertEqual(1, len(self.expo.sent))
        self.run_at(DUE + 86400 + 61 * 60)
        self.assertEqual(1, len(self.expo.sent))

    def test_a_reminder_before_midnight_can_be_late_after_it(self):
        late = at("2027-01-05T05:30:00")
        self.assertEqual(late, self.register(hour=23, minute=30, days=[0]).json()["next"])
        self.practice(0, "2027-01-05")
        self.run_at(late + 45 * 60)
        self.assertEqual(1, len(self.expo.sent))

    def test_a_new_time_already_past_waits_for_the_next_day(self):
        self.now = DUE + 600
        self.assertEqual(DUE + 86400, self.register().json()["next"])
        self.run_at(DUE + 700)
        self.assertEqual([], self.expo.sent)

    def test_opening_the_app_neither_repeats_nor_loses_a_reminder(self):
        self.register()
        self.now = DUE + 120
        self.assertEqual(DUE, self.register().json()["next"])
        self.run_at(DUE + 180)
        self.now = DUE + 240
        self.assertEqual(DUE + 86400, self.register().json()["next"])
        self.run_at(DUE + 300)
        self.assertEqual(1, len(self.expo.sent))

    def test_a_later_time_chosen_the_same_day_counts(self):
        self.register()
        self.run_at(DUE)
        self.now = DUE + 300
        self.assertEqual(DUE + 1800, self.register(minute=30).json()["next"])
        self.run_at(DUE + 1800)
        self.assertEqual(2, len(self.expo.sent))

    def test_a_clock_change_keeps_the_chosen_hour(self):
        # New York moves its clocks on Sunday 14 March 2027.
        self.now = at("2027-03-13T12:00:00")
        every_day = {"timezone": "America/New_York", "days": list(range(7))}
        self.assertEqual(at("2027-03-14T00:00:00"), self.register(**every_day).json()["next"])
        self.now = at("2027-03-14T12:00:00")
        self.assertEqual(at("2027-03-14T23:00:00"), self.register(**every_day).json()["next"])

    def test_reminders_stop_after_two_weeks_and_the_phone_is_forgotten_after_sixty_days(self):
        self.register()
        self.run_at(DUE + 14 * 86400)
        self.assertEqual([], self.expo.sent)
        self.assertEqual([PHONE], self.tokens())
        self.run_at(MORNING + 61 * 86400)
        self.assertEqual([], self.tokens())

    def test_the_sender_sleeps_until_something_is_due(self):
        self.assertEqual(MORNING + reminders.RELOAD_SECONDS, self.run_at(MORNING))
        self.assertFalse(self.sender.wake.is_set())
        self.register()
        self.assertFalse(self.sender.wake.is_set())
        # Nine in the morning in Mexico City: ten is sooner than the planned pass.
        self.register(hour=10)
        self.assertTrue(self.sender.wake.is_set())
        self.assertEqual(MORNING + 3600, self.sender.next_at)

    def test_the_loop_survives_a_failure_and_stops(self):
        passes = []

        def one_pass(_client, now):
            passes.append(now)
            if len(passes) == 1:
                self.sender.wake.set()
                raise RuntimeError("database asleep")
            self.sender.stop()
            return now

        with patch.object(self.sender, "run_once", side_effect=one_pass), self.assertLogs(reminders.logger, "ERROR"):
            self.sender.run()
        self.assertEqual(2, len(passes))

    def test_the_background_thread_starts_only_when_allowed(self):
        with patch.object(reminders.threading, "Thread") as thread:
            with patch.dict("os.environ", {"REMINDER_PUSH_ACCOUNTS": ""}):
                self.sender.start()
            thread.assert_not_called()
            self.sender.start()
            thread.assert_called_once()

    # --- Failures

    def test_a_refused_batch_is_tried_again_within_the_hour(self):
        self.register()
        for problem in ({"status": 503}, {"status": 429}, {"failure": httpx.ConnectError("down")}):
            self.expo.status, self.expo.failure = problem.get("status", 200), problem.get("failure")
            self.assertEqual(DUE + reminders.RETRY_SECONDS, self.run_at(DUE))
        self.expo.status, self.expo.failure = 200, None
        self.run_at(DUE + 60)
        self.run_at(DUE + 120)
        self.assertEqual(1, len(self.expo.sent))

    def test_an_unknown_outcome_is_never_sent_twice(self):
        self.register()
        self.expo.failure = httpx.ReadTimeout("slow")
        with self.assertLogs(reminders.logger, "ERROR"):
            self.run_at(DUE)
        self.expo.failure = None
        self.run_at(DUE + 60)
        self.assertEqual([], self.expo.sent)

    def test_a_phone_without_the_app_is_forgotten(self):
        self.register()
        self.register(token=TABLET)
        self.expo.errors[PHONE] = "DeviceNotRegistered"
        self.assertEqual(DUE + reminders.RECEIPT_DELAY, self.run_at(DUE))
        self.assertEqual([TABLET], self.tokens())
        self.expo.receipts["ticket-1"] = {"status": "error", "details": {"error": "DeviceNotRegistered"}}
        self.run_at(DUE + reminders.RECEIPT_DELAY)
        self.assertEqual([], self.tokens())
        self.assertEqual({}, self.sender.receipts)

    def test_delivery_problems_are_reported_without_the_token(self):
        self.register()
        self.expo.receipts["ticket-1"] = {"status": "error", "message": PHONE, "details": {"error": "InvalidCredentials"}}
        self.run_at(DUE)
        with self.assertLogs(reminders.logger, "ERROR") as logs:
            self.run_at(DUE + reminders.RECEIPT_DELAY)
            self.expo.errors[PHONE] = "MessageTooBig"
            self.run_at(DUE + 86400)
        self.assertIn("InvalidCredentials", logs.output[0])
        self.assertIn("MessageTooBig", logs.output[1])
        self.assertNotIn(PHONE, "".join(logs.output))
        self.assertEqual([PHONE], self.tokens())

    def test_large_groups_are_split(self):
        with self.engine.begin() as db:
            user_id = db.execute(text("SELECT user_id FROM learner_accounts WHERE subject='alice'")).scalar_one()
            for number in range(150):
                db.execute(text("""INSERT INTO reminder_devices VALUES
                    (:token,:user,'android','America/Mexico_City','0',1140,'en','es',:now,:now)"""),
                           {"token": f"ExponentPushToken[phone-number-{number:03}]", "user": user_id, "now": int(MORNING)})
        with patch.object(self.expo.client, "post", wraps=self.expo.client.post) as post:
            self.run_at(DUE)
        self.assertEqual([100, 50], [len(call.kwargs["json"]) for call in post.call_args_list])

    # --- Agreement with the app and the privacy policy

    def test_texts_and_channel_match_the_app(self):
        app = (ROOT / "mobile/src/reminders/reminders.ts").read_text(encoding="utf-8")
        self.assertIn(f"const CHANNEL = '{reminders.ANDROID_CHANNEL}'", app)
        plan = (ROOT / "mobile/src/reminders/reminderPlan.ts").read_text(encoding="utf-8")
        body = plan[plan.index("export function reminderMessage"):]
        self.assertEqual(list(reminders.BODIES["es"]), re.findall(r"ui\(lang, '([^']+)'", body))
        screen = (ROOT / "mobile/src/uiText.ts").read_text(encoding="utf-8")
        for index, spanish in enumerate(reminders.BODIES["es"]):
            self.assertEqual([reminders.BODIES[lang][index] for lang in ("en", "de", "fr")],
                             re.findall(rf"^\s*'{re.escape(spanish)}': '([^']+)'", screen, re.M))
        names = (ROOT / "mobile/src/learnerLanguages.ts").read_text(encoding="utf-8")
        for code, title in reminders.LANGUAGES.items():
            flag, name = title.split(" ")
            self.assertIn(f"  {code}: '{flag}',", names)
            self.assertIn(f"  {code}: '{name}',", names)

    def test_privacy_policy_explains_reminders(self):
        for lang, word in (("es", "Recordatorios de práctica"), ("en", "Practice reminders")):
            page = legal.privacy_policy_html(lang)
            self.assertIn(f"<h2>{word}</h2>", page)
            self.assertIn("Expo", page)
            self.assertIn("60", page)


if __name__ == "__main__":
    unittest.main()
