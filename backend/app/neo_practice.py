"""Neo live conversation pilot: a spoken unit review with a lip-synced face.

Every signed-in account (user, 2026-12-07), off unless NEO_PILOT_ENABLED=true. It never writes grades,
progress or entitlements. The app asks for a one-time ticket with the learner's
session; the Neo page (opened in the phone's browser) redeems it for short-lived
provider passes, so no provider key and no learner token ever reaches the page.
"""
from __future__ import annotations

import json
import os
import random
import re
import secrets
import time
from pathlib import Path

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field
from sqlalchemy import text
from starlette.concurrency import run_in_threadpool

from . import accounts, tracking

router = APIRouter(prefix="/api/account/neo", tags=["neo-practice"])
pages = APIRouter(prefix="/neo", include_in_schema=False)

WEEKLY_SESSIONS = 0          # 0 = no weekly limit (user, 2026-12-04, "for now" while testing); 2 was approved 2026-12-03 for paying learners
REPLY_LIMIT = 6              # no longer ends a call (user, 2026-12-04: calls were cut at about 1:30); kept for apps that read it
MAX_SECONDS = 480            # hard stop at both providers (user, 2026-12-29: at 300 a slower call was cut at photo 5 of 6)
WRAP_SECONDS = 420           # from here Neo says the time is up, gives feedback and says goodbye, once he has finished his turn
TIME_UP = "[TIME IS UP]"     # what the page sends Neo then; his rules (courses.TIME_RULE in the demo) say what to do
PHOTO_COUNT = 6              # photos in one call, one from each of several lessons
TICKET_SECONDS = 120         # a ticket must be redeemed soon after the app issues it
DAILY_TICKETS = 20           # bounds retries; tickets are free until redeemed
SHORT_SESSION_SECONDS = 30   # a conversation that failed to start does not use up the week
WEEK_SECONDS = 7 * 86400
ELEVENLABS_API = "https://api.elevenlabs.io"
SIMLI_API = "https://api.simli.ai"
PAGE = Path(__file__).with_name("neo_practice.html")
UNAVAILABLE = "Neo no está disponible ahora. Inténtalo más tarde."

# Every call Neo can hold, written by scripts/neo_pilot_agent.py from the rules approved in the comparison demo:
# "courses" has one ElevenLabs agent for each language taught and help language (its rules and greeting live
# there), and "units" every unit of every course (user, 2026-12-31; Unit 1 only before). The server carries no
# course catalog, so a unit holds what a call needs: what it taught, its name and the photos a call may show.
COURSES_FILE = Path(__file__).with_name("neo_courses.json")
_catalog: dict = {}


def catalog() -> dict:
    if not _catalog and COURSES_FILE.is_file():
        _catalog.update(json.loads(COURSES_FILE.read_text(encoding="utf-8")))
    return _catalog


def course_key(unit_id: str, help_language: str = "") -> str:
    """The agent for a unit in the learner's help language; see below when Neo has no such call."""
    unit = catalog().get("units", {}).get(unit_id)
    calls = [key for key, course in catalog().get("courses", {}).items() if unit and course["target"] == unit["course"]]
    wanted = [key for key in calls if catalog()["courses"][key]["help"] == help_language]
    # Another help language than Neo speaks: English when the unit has it (the app's first help language for
    # every course but English itself), else the unit's only call.
    spare = [key for key in calls if catalog()["courses"][key]["help"] == "en"]
    return (wanted or spare or calls or [""])[0]


def photo_deck(unit_id: str) -> list[dict]:
    """A few of the unit's own Learn photos for one call: one from each of several lessons, in course order."""
    lessons = catalog()["units"][unit_id]["lessons"]
    choices: list[tuple[int, dict]] = []
    # One round gives one photo a lesson; a unit with few lessons to show gives a second photo of some.
    while len(choices) < PHOTO_COUNT:
        found = []
        for place, photos in enumerate(lessons):
            # Two lessons can teach the same thing on different photos; a call shows it once.
            seen = {value for _, photo in choices + found for value in (photo["url"], photo["shows"])}
            usable = [photo for photo in photos if photo["url"] not in seen and photo["shows"] not in seen]
            # A photo with an action gives Neo more to ask: who it is and what they are doing.
            usable = [photo for photo in usable if photo.get("action")] or usable
            if usable:
                found.append((place, random.choice(usable)))
        if not found:
            break
        choices += random.sample(found, min(len(found), PHOTO_COUNT - len(choices)))
    return [{"url": photo["url"], "shows": photo["shows"]} for _, photo in sorted(choices, key=lambda choice: choice[0])]


def call_variables(key: str, unit_id: str, deck: list[dict], name: str = "") -> dict:
    """What Neo is told for one call: the unit, the photos in order, and how to greet the learner."""
    course, unit = catalog()["courses"][key], catalog()["units"][unit_id]
    content = unit["unit_content"] + "\n\n" + "\n".join(
        f"Photo {number} shows: {photo['shows']}" for number, photo in enumerate(deck, 1))
    # Letters only, first name only: the greeting is spoken, and nothing else of the profile leaves the server.
    first = (re.findall(r"[^\W\d_]+", name or "") or [""])[0][:30]
    hello = f"{course['hello']}, {first}!" if first and first.lower() != "student" else f"{course['hello']}!"
    return {"unit_title": unit["unit_title"], "unit_content": content, "hello": hello, "unit_intro": unit["intro"][course["help"]]}


async def neo_account(request: Request):
    """The signed-in learner. Kept apart from the tutor module so this one loads without the lessons."""
    identity = getattr(request.state, "identity", None)
    if identity is None:
        raise HTTPException(401, "Inicia sesión para hablar con Neo.")
    return await run_in_threadpool(accounts.ensure_account, identity)


def configured() -> bool:
    return (os.getenv("NEO_PILOT_ENABLED", "false").lower() == "true"
            and all(os.getenv(name) for name in ("ELEVENLABS_AGENTS_API_KEY", "SIMLI_API_KEY"))
            and bool(catalog().get("face_id") and catalog().get("courses") and catalog().get("units")))


def ensure_table(db):
    db.execute(text("""CREATE TABLE IF NOT EXISTS neo_sessions (
        ticket TEXT PRIMARY KEY, user_id TEXT NOT NULL, unit_id TEXT NOT NULL,
        created_at INTEGER NOT NULL, started_at INTEGER, ended_at INTEGER)"""))


def used_this_week(db, user_id: str, now: int) -> int:
    # Durable, so the weekly limit survives restarts and holds across devices.
    return db.execute(text("""SELECT COUNT(*) FROM neo_sessions WHERE user_id=:id AND started_at>=:since
        AND (ended_at IS NULL OR ended_at-started_at>=:short)"""),
                      {"id": user_id, "since": now - WEEK_SECONDS, "short": SHORT_SESSION_SECONDS}).scalar_one()


def status_for(account, unit_id: str) -> dict:
    available = configured() and bool(course_key(unit_id))
    remaining = 0
    if available:
        with tracking.engine.begin() as db:
            ensure_table(db)
            # With no weekly limit the app still needs a positive number to open the button.
            remaining = max(0, WEEKLY_SESSIONS - used_this_week(db, account["user_id"], int(time.time()))) if WEEKLY_SESSIONS else 1
    return {"available": available, "remaining": remaining, "limit": WEEKLY_SESSIONS, "reply_limit": REPLY_LIMIT}


def issue_ticket(account, unit_id: str) -> str:
    now = int(time.time())
    with tracking.engine.begin() as db:
        ensure_table(db)
        if used_this_week(db, account["user_id"], now) >= WEEKLY_SESSIONS > 0:
            raise HTTPException(409, f"Ya usaste tus {WEEKLY_SESSIONS} conversaciones con Neo de esta semana.")
        issued = db.execute(text("SELECT COUNT(*) FROM neo_sessions WHERE user_id=:id AND created_at>=:since"),
                            {"id": account["user_id"], "since": now - 86400}).scalar_one()
        if issued >= DAILY_TICKETS:
            raise HTTPException(429, "Neo necesita una pausa. Inténtalo mañana.")
        ticket = secrets.token_urlsafe(32)
        db.execute(text("INSERT INTO neo_sessions (ticket,user_id,unit_id,created_at) VALUES (:ticket,:id,:unit,:now)"),
                   {"ticket": ticket, "id": account["user_id"], "unit": unit_id, "now": now})
    return ticket


def redeem_ticket(ticket: str) -> tuple[str, str]:
    """Marks the conversation started and returns its unit and the learner's name. A ticket works once."""
    now = int(time.time())
    with tracking.engine.begin() as db:
        ensure_table(db)
        row = db.execute(text("SELECT * FROM neo_sessions WHERE ticket=:ticket"), {"ticket": ticket}).mappings().first()
        if not row or row["started_at"] is not None or now - row["created_at"] > TICKET_SECONDS:
            raise HTTPException(410, "Este enlace ya no sirve. Vuelve a la app y abre a Neo otra vez.")
        # Checked again here: two tickets issued together must not both become conversations.
        if used_this_week(db, row["user_id"], now) >= WEEKLY_SESSIONS > 0:
            raise HTTPException(409, f"Ya usaste tus {WEEKLY_SESSIONS} conversaciones con Neo de esta semana.")
        db.execute(text("UPDATE neo_sessions SET started_at=:now WHERE ticket=:ticket AND started_at IS NULL"),
                   {"now": now, "ticket": ticket})
        name = db.execute(text("SELECT display_name FROM users WHERE id=:id"), {"id": row["user_id"]}).scalar()
        return row["unit_id"], name or ""


def release_ticket(ticket: str):
    """A provider failure must not cost the learner one of the week's conversations."""
    with tracking.engine.begin() as db:
        db.execute(text("UPDATE neo_sessions SET started_at=NULL WHERE ticket=:ticket AND ended_at IS NULL"), {"ticket": ticket})


def end_ticket(ticket: str):
    with tracking.engine.begin() as db:
        ensure_table(db)
        db.execute(text("""UPDATE neo_sessions SET ended_at=:now WHERE ticket=:ticket
            AND started_at IS NOT NULL AND ended_at IS NULL"""), {"now": int(time.time()), "ticket": ticket})


async def provider_passes(key: str) -> dict:
    """Short-lived passes for one conversation. Provider keys stay on the server."""
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(30, connect=10)) as client:
            face = await client.post(f"{SIMLI_API}/compose/token",
                                     headers={"x-simli-api-key": os.environ["SIMLI_API_KEY"]},
                                     json={"faceId": catalog()["face_id"], "handleSilence": True,
                                           "maxSessionLength": MAX_SECONDS, "maxIdleTime": 60})
            signed = await client.get(f"{ELEVENLABS_API}/v1/convai/conversation/get-signed-url",
                                      headers={"xi-api-key": os.environ["ELEVENLABS_AGENTS_API_KEY"]},
                                      params={"agent_id": catalog()["courses"][key]["agent_id"]})
        if face.status_code >= 300 or signed.status_code != 200:
            raise ValueError("provider refused")
        return {"simli_token": face.json()["session_token"], "signed_url": signed.json()["signed_url"]}
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        # Provider text is never forwarded: it can carry account details.
        raise HTTPException(503, UNAVAILABLE) from None


class SessionRequest(BaseModel):
    unit_id: str = Field(min_length=1, max_length=120)
    help: str = Field(default="", max_length=8)   # the learner's help language; older apps do not send it


class Ticket(BaseModel):
    ticket: str = Field(min_length=20, max_length=120)
    help: str = Field(default="", max_length=8)


@router.get("/status")
async def status(unit_id: str, account=Depends(neo_account)):
    return await run_in_threadpool(status_for, account, unit_id)


@router.post("/session")
async def session(payload: SessionRequest, account=Depends(neo_account)):
    key = course_key(payload.unit_id, payload.help)
    if not (configured() and key):
        raise HTTPException(403, UNAVAILABLE)
    ticket = await run_in_threadpool(issue_ticket, account, payload.unit_id)
    # The ticket travels in the fragment, which browsers do not send or log. The help language rides along
    # so the page can speak it before the call starts; it only chooses between Neo's own calls.
    return {"path": f"/neo/practice#t={ticket}&h={catalog()['courses'][key]['help']}", "expires_in": TICKET_SECONDS}


@pages.get("/practice", response_class=HTMLResponse)
def page():
    return HTMLResponse(PAGE.read_text(encoding="utf-8"),
                        headers={"Cache-Control": "no-store", "Referrer-Policy": "no-referrer"})


@pages.post("/practice/start")
async def start(payload: Ticket):
    if not configured():
        raise HTTPException(503, UNAVAILABLE)
    unit_id, name = await run_in_threadpool(redeem_ticket, payload.ticket)
    try:
        key = course_key(unit_id, payload.help)
        if not key:
            raise HTTPException(422, UNAVAILABLE)
        passes = await provider_passes(key)
        deck = photo_deck(unit_id)
        variables = call_variables(key, unit_id, deck, name)
    except HTTPException:
        await run_in_threadpool(release_ticket, payload.ticket)
        raise
    course = catalog()["courses"][key]
    # The page shows the photos and listens for Neo's own words: his cue moves to the next photo, his goodbye ends the call.
    return {**passes, "dynamic_variables": variables, "reply_limit": REPLY_LIMIT, "max_seconds": MAX_SECONDS,
            "wrap_seconds": WRAP_SECONDS, "time_up": TIME_UP,
            "photos": [photo["url"] for photo in deck], "photo_cue": course["cue"], "goodbye": course["goodbye"],
            "help": course["help"], "target": course["target"]}


@pages.post("/practice/end", status_code=204)
async def end(payload: Ticket):
    await run_in_threadpool(end_ticket, payload.ticket)
