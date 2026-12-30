"""Practice reminders sent from the server (user decision 2026-12-30).

A phone that wants reminders registers its Expo push token with the days, time and
time zone. A small background thread hands each due reminder to Expo's push service,
which passes it to Google or Apple. Plan: docs/planning/server-reminders-plan.md.
Settings: docs/operations/server-reminders.md.
"""
import json
import logging
import os
import threading
import time
from datetime import date, datetime, timedelta, timezone
from typing import Literal
from zoneinfo import ZoneInfo

import httpx
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import text

from . import accounts, tracking

logger = logging.getLogger(__name__)
router = APIRouter()

PUSH_URL = "https://exp.host/--/api/v2/push/send"
RECEIPTS_URL = "https://exp.host/--/api/v2/push/getReceipts"
TOKEN_PATTERN = r"^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,120}\]$"
# The app creates this channel (mobile/src/reminders/reminders.ts). Android drops a
# message for a channel that does not exist, so both names must stay the same.
ANDROID_CHANNEL = "practice-reminders-popup"
BATCH = 100
DEVICES_PER_LEARNER = 10

LATE_SECONDS = 60 * 60          # A restart catches up this far back; older ones are dropped.
LIFETIME_SECONDS = 2 * 60 * 60  # An offline phone still gets it this long after its time.
WINDOW_SECONDS = 14 * 86400     # Reminders stop after two weeks without opening the app.
FORGET_SECONDS = 60 * 86400     # A phone not seen for this long is deleted.
RECEIPT_DELAY = 15 * 60
RETRY_SECONDS = 60
RELOAD_SECONDS = 6 * 60 * 60
# During a deploy the old copy of the server still takes registrations for a moment.
FIRST_RELOAD_SECONDS = 10 * 60

LANGUAGES = {
    "en": "🇺🇸 English", "es": "🇲🇽 Español", "de": "🇩🇪 Deutsch",
    "fr": "🇫🇷 Français", "it": "🇮🇹 Italiano", "pt": "🇧🇷 Português",
}
# The same texts, in the same order, as `reminderMessage` in the app; a test compares them.
BODIES = {
    "es": ("Tu meta de hoy: {minutes} minutos.", "¿Una lección corta? Tu curso te espera.",
           "Buen momento para practicar un poco.", "Unos minutos hoy te hacen avanzar."),
    "en": ("Today’s goal: {minutes} minutes.", "A short lesson? Your course is ready for you.",
           "A good moment to practice a little.", "A few minutes today move you forward."),
    "de": ("Dein Ziel für heute: {minutes} Minuten.", "Eine kurze Lektion? Dein Kurs wartet auf dich.",
           "Ein guter Moment, um ein bisschen zu üben.", "Ein paar Minuten heute bringen dich weiter."),
    "fr": ("Ton objectif du jour : {minutes} minutes.", "Une petite leçon ? Ton cours t’attend.",
           "C’est le bon moment pour pratiquer un peu.", "Quelques minutes aujourd’hui te font avancer."),
}
DEFAULT_DAILY_MINUTES = 10


def sending_to(subject: str) -> bool:
    """REMINDER_PUSH_ACCOUNTS: empty sends to nobody, `all` to everyone, otherwise listed Clerk ids."""
    allowed = {entry.strip() for entry in os.getenv("REMINDER_PUSH_ACCOUNTS", "").split(",") if entry.strip()}
    return "all" in allowed or subject in allowed


def sending_enabled() -> bool:
    return bool(os.getenv("REMINDER_PUSH_ACCOUNTS", "").replace(",", "").strip())


# --- When ------------------------------------------------------------------

def upcoming(device, now: float) -> tuple[int, date] | None:
    """The first reminder not handled yet, as (epoch seconds, learner's day); it may be slightly late."""
    zone = ZoneInfo(device["timezone"])
    days = {int(day) for day in device["days"].split(",")}
    today = datetime.fromtimestamp(now, zone).date()
    # From yesterday: a reminder shortly before midnight can still be late after it.
    for offset in range(-1, 9):
        day = today + timedelta(days=offset)
        if day.weekday() not in days:
            continue
        # Built from the calendar day, so a clock change keeps the chosen hour.
        moment = int(datetime(day.year, day.month, day.day, device["minute_of_day"] // 60,
                              device["minute_of_day"] % 60, tzinfo=zone).timestamp())
        if moment <= device["handled_until"] or moment < now - LATE_SECONDS:
            continue
        return (moment, day) if moment <= device["opened_at"] + WINDOW_SECONDS else None
    return None


def daily_minutes(profile_json: str, target: str) -> int:
    try:
        languages = json.loads(profile_json).get("languages")
        for entry in languages if isinstance(languages, list) else []:
            if isinstance(entry, dict) and entry.get("target") == target:
                minutes = entry.get("dailyMinutes")
                if isinstance(minutes, (int, float)) and not isinstance(minutes, bool) and 0 < minutes <= 1440:
                    return int(minutes)
    except (ValueError, AttributeError):
        pass
    return DEFAULT_DAILY_MINUTES


def goal_met(db, user_id: str, target: str, day: date, minutes: int) -> bool:
    seconds = db.execute(text("SELECT seconds FROM practice_days WHERE user_id=:id AND target=:target AND day=:day"),
                         {"id": user_id, "target": target, "day": day.isoformat()}).scalar()
    return (seconds or 0) >= minutes * 60


def message(device, moment: int, day: date, minutes: int) -> dict:
    bodies = BODIES[device["help"]]
    return {
        "to": device["token"],
        "title": LANGUAGES[device["target"]],
        "body": bodies[(day - date(1970, 1, 1)).days % len(bodies)].format(minutes=minutes),
        "sound": "default",
        "priority": "high",
        "channelId": ANDROID_CHANNEL,
        "expiration": moment + LIFETIME_SECONDS,
    }


# --- Registration ------------------------------------------------------------

class ReminderDevice(BaseModel):
    token: str = Field(pattern=TOKEN_PATTERN)
    platform: Literal["android", "ios"]
    timezone: str = Field(min_length=1, max_length=64)
    days: list[int] = Field(min_length=1, max_length=7)
    hour: int = Field(ge=0, le=23)
    minute: int = Field(ge=0, le=59)
    target: Literal["en", "es", "de", "fr", "it", "pt"]
    help: Literal["en", "es", "de", "fr"]

    @field_validator("timezone")
    @classmethod
    def known_timezone(cls, value: str) -> str:
        try:
            ZoneInfo(value)
        except (OSError, ValueError, KeyError) as error:
            raise ValueError("Unknown time zone") from error
        return value

    @field_validator("days")
    @classmethod
    def weekdays(cls, value: list[int]) -> list[int]:
        if any(day not in range(7) for day in value):
            raise ValueError("Days run from Monday 0 to Sunday 6")
        return sorted(set(value))


class ReminderToken(BaseModel):
    token: str = Field(pattern=TOKEN_PATTERN)


def save_device(account, payload: ReminderDevice, now: float) -> dict:
    row = {
        "token": payload.token, "user_id": account["user_id"], "platform": payload.platform,
        "timezone": payload.timezone, "days": ",".join(map(str, payload.days)),
        "minute_of_day": payload.hour * 60 + payload.minute, "target": payload.target, "help": payload.help,
        "opened_at": int(now), "handled_until": int(now),
    }
    with tracking.engine.begin() as db:
        # The lock a deletion also takes, so a late registration cannot outlive the account.
        db.execute(text("UPDATE learner_accounts SET user_id=user_id WHERE user_id=:user_id"), row)
        if db.execute(text("SELECT deleted FROM learner_accounts WHERE user_id=:user_id"), row).scalar_one():
            raise HTTPException(410, "Esta cuenta fue eliminada.")
        # A new schedule starts now. The same one keeps what was already handled, so
        # opening the app neither repeats a reminder nor loses one that is a little late.
        db.execute(text("""INSERT INTO reminder_devices
            (token,user_id,platform,timezone,days,minute_of_day,target,help,opened_at,handled_until)
            VALUES (:token,:user_id,:platform,:timezone,:days,:minute_of_day,:target,:help,:opened_at,:handled_until)
            ON CONFLICT (token) DO UPDATE SET
              handled_until = CASE WHEN reminder_devices.user_id = excluded.user_id
                AND reminder_devices.timezone = excluded.timezone AND reminder_devices.days = excluded.days
                AND reminder_devices.minute_of_day = excluded.minute_of_day
                THEN reminder_devices.handled_until ELSE excluded.handled_until END,
              user_id=excluded.user_id, platform=excluded.platform, timezone=excluded.timezone, days=excluded.days,
              minute_of_day=excluded.minute_of_day, target=excluded.target, help=excluded.help,
              opened_at=excluded.opened_at"""), row)
        db.execute(text("""DELETE FROM reminder_devices WHERE user_id=:user_id AND token NOT IN (
            SELECT token FROM reminder_devices WHERE user_id=:user_id
            ORDER BY opened_at DESC, token LIMIT :limit) AND token<>:token"""),
                   {**row, "limit": DEVICES_PER_LEARNER})
        stored = db.execute(text("SELECT * FROM reminder_devices WHERE token=:token"), row).mappings().one()
        profile = db.execute(text("SELECT profile_json FROM users WHERE id=:user_id"), row).scalar() or "{}"
        following = upcoming(stored, now)
        if following and goal_met(db, account["user_id"], payload.target, following[1],
                                  daily_minutes(profile, payload.target)):
            following = upcoming({**stored, "handled_until": following[0]}, now)
    return {"next": following[0] if following else None}


@router.put("/api/account/reminder")
def register_reminder(payload: ReminderDevice, request: Request):
    """`sending: false` tells the app to keep using the phone's own alarms."""
    identity = request.state.identity
    account = accounts.ensure_account(identity)
    saved = save_device(account, payload, time.time())
    sending = sending_to(identity.subject)
    if sending and saved["next"]:
        sender.expect(saved["next"])
    return {"sending": sending, "next": saved["next"]}


@router.post("/api/reminders/remove")
def remove_reminder(payload: ReminderToken):
    """Works without a session: a phone that signed out offline still has to stop its reminders.
    Only that phone knows its token."""
    with tracking.engine.begin() as db:
        db.execute(text("DELETE FROM reminder_devices WHERE token=:token"), {"token": payload.token})
    return {"removed": True}


# --- Sending -------------------------------------------------------------------

class ReminderSender:
    """Sleeps until the next reminder, so an idle database can stay asleep."""

    def __init__(self):
        self.wake = threading.Event()
        self.stopping = threading.Event()
        self.lock = threading.Lock()
        self.next_at = 0.0
        self.receipts: dict[str, tuple[str, float]] = {}

    def expect(self, moment: float) -> None:
        with self.lock:
            earlier = moment < self.next_at
            if earlier:
                self.next_at = moment
        if earlier:
            self.wake.set()

    def devices(self):
        with tracking.engine.connect() as db:
            rows = db.execute(text("""SELECT d.*, a.subject, u.profile_json FROM reminder_devices d
                JOIN learner_accounts a ON a.user_id=d.user_id AND a.deleted=0
                JOIN users u ON u.id=d.user_id""")).mappings().all()
        return [row for row in rows if sending_to(row["subject"])]

    def claim(self, now: float) -> tuple[list[tuple[dict, dict, int]], float | None]:
        """Marks every due reminder as handled before it is sent, so two copies of the
        server cannot both send it. Returns what to send and when the next one is due."""
        claimed, following = [], []
        for device in self.devices():
            found = upcoming(device, now)
            while found and found[0] <= now:
                moment, day = found
                with tracking.engine.begin() as db:
                    # The schedule must still be the one just read.
                    won = db.execute(text("""UPDATE reminder_devices SET handled_until=:moment
                        WHERE token=:token AND user_id=:user_id AND timezone=:timezone AND days=:days
                          AND minute_of_day=:minute_of_day AND handled_until=:handled_until"""),
                                     {**device, "moment": moment}).rowcount
                    minutes = daily_minutes(device["profile_json"], device["target"])
                    if won and not goal_met(db, device["user_id"], device["target"], day, minutes):
                        claimed.append((dict(device), message(device, moment, day, minutes), moment))
                device = {**device, "handled_until": moment}
                found = upcoming(device, now)
            if found:
                following.append(found[0])
        return claimed, min(following, default=None)

    @staticmethod
    def release(entries) -> None:
        """Expo certainly did not take these, so the next pass may try again."""
        with tracking.engine.begin() as db:
            for device, _, moment in entries:
                db.execute(text("""UPDATE reminder_devices SET handled_until=:before
                    WHERE token=:token AND handled_until=:moment"""),
                           {"before": device["handled_until"], "token": device["token"], "moment": moment})

    @staticmethod
    def forget(tokens) -> None:
        with tracking.engine.begin() as db:
            for token in tokens:
                db.execute(text("DELETE FROM reminder_devices WHERE token=:token"), {"token": token})

    @staticmethod
    def headers() -> dict:
        access = os.getenv("EXPO_PUSH_ACCESS_TOKEN", "").strip()
        return {"Authorization": f"Bearer {access}"} if access else {}

    def send(self, client: httpx.Client, entries, now: float) -> bool:
        """False when something should be tried again in a minute."""
        complete = True
        for start in range(0, len(entries), BATCH):
            batch = entries[start:start + BATCH]
            try:
                response = client.post(PUSH_URL, json=[entry[1] for entry in batch], headers=self.headers())
            except (httpx.ConnectError, httpx.ConnectTimeout, httpx.PoolTimeout) as error:
                logger.warning("Expo push service unreachable: %r", error)
                self.release(batch)
                complete = False
                continue
            except httpx.HTTPError as error:
                # Expo may have taken it. One missed reminder is better than two.
                logger.error("Reminder batch has no answer: %r", error)
                continue
            if response.status_code == 429 or response.status_code >= 500:
                logger.warning("Expo push service answered %s", response.status_code)
                self.release(batch)
                complete = False
                continue
            try:
                tickets = response.json().get("data")
            except (ValueError, AttributeError):
                tickets = None
            if response.status_code != 200 or not isinstance(tickets, list) or len(tickets) != len(batch):
                logger.error("Expo refused a reminder batch with status %s", response.status_code)
                continue
            self.read_tickets(batch, tickets, now)
        return complete

    def read_tickets(self, batch, tickets, now: float) -> None:
        gone = []
        for (device, _, _), ticket in zip(batch, tickets):
            if ticket.get("status") == "ok" and ticket.get("id"):
                self.receipts[ticket["id"]] = (device["token"], now + RECEIPT_DELAY)
            elif self.reason(ticket) == "DeviceNotRegistered":
                gone.append(device["token"])
            else:
                logger.error("Reminder not accepted: %s", self.reason(ticket))
        self.forget(gone)

    @staticmethod
    def reason(result: dict) -> str:
        # Never the message itself: it can contain the token.
        return str((result.get("details") or {}).get("error") or "unknown")

    def check_receipts(self, client: httpx.Client, now: float) -> None:
        """Whether Google and Apple took them; a phone without the app is forgotten."""
        ready = [ticket for ticket, (_, due) in self.receipts.items() if due <= now][:1000]
        if not ready:
            return
        tokens = {ticket: self.receipts.pop(ticket)[0] for ticket in ready}
        try:
            response = client.post(RECEIPTS_URL, json={"ids": ready}, headers=self.headers())
            response.raise_for_status()
            results = response.json()["data"]
        except (httpx.HTTPError, ValueError, KeyError, TypeError) as error:
            logger.warning("Reminder receipts unavailable: %s", type(error).__name__)
            return
        gone = []
        for ticket, result in results.items():
            if result.get("status") != "error":
                continue
            if self.reason(result) == "DeviceNotRegistered":
                gone.append(tokens[ticket])
            else:
                logger.error("Reminder not delivered: %s", self.reason(result))
        self.forget(gone)

    def run_once(self, client: httpx.Client, now: float) -> float:
        """One pass; returns when the next one is needed."""
        with self.lock:
            # Anything registered from here on may only bring the next pass forward.
            self.next_at = now + RELOAD_SECONDS
        with tracking.engine.begin() as db:
            db.execute(text("DELETE FROM reminder_devices WHERE opened_at<:limit"), {"limit": int(now - FORGET_SECONDS)})
        claimed, following = self.claim(now)
        complete = self.send(client, claimed, now)
        self.check_receipts(client, now)
        times = [now + RELOAD_SECONDS, *(due for _, due in self.receipts.values())]
        if following:
            times.append(following)
        if not complete:
            times.append(now + RETRY_SECONDS)
        with self.lock:
            self.next_at = min(self.next_at, *times)
            return self.next_at

    def run(self) -> None:
        started = time.time()
        with httpx.Client(timeout=20) as client:
            while not self.stopping.is_set():
                self.wake.clear()
                now = time.time()
                try:
                    self.run_once(client, now)
                except Exception:
                    logger.exception("Reminder pass failed")
                    with self.lock:
                        self.next_at = now + RETRY_SECONDS
                with self.lock:
                    if now < started + FIRST_RELOAD_SECONDS:
                        self.next_at = min(self.next_at, started + FIRST_RELOAD_SECONDS)
                    pause = self.next_at - time.time()
                self.wake.wait(max(1.0, pause))

    def start(self) -> None:
        if sending_enabled():
            threading.Thread(target=self.run, name="practice-reminders", daemon=True).start()

    def stop(self) -> None:
        self.stopping.set()
        self.wake.set()


sender = ReminderSender()
