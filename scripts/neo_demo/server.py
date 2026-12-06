#!/usr/bin/env python3
"""Local page for comparing two live lip-synced faces for Neo. Never deployed.

    python scripts/neo_demo/server.py            # then open http://127.0.0.1:8765

Provider keys stay in this process; the page only receives short-lived session tokens.
"""
from __future__ import annotations

import argparse
import os
import re
import time
import sys
from pathlib import Path

import httpx
import uvicorn
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse
from starlette.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import courses
import neo_common as neo
import reply_timer
import voice_bridge

app = FastAPI(title="Neo avatar demo", docs_url=None, redoc_url=None, openapi_url=None)
PAGE = Path(__file__).with_name("index.html")
state: dict = {}


# 2026-12-06: ElevenLabs was chosen as Neo's voice. The other voices stay in the code for comparison and are
# offered again with NEO_DEMO_ALL_VOICES=1.
ALL_VOICES = os.getenv("NEO_DEMO_ALL_VOICES") == "1"


def prepare_courses():
    """Rewrite the other courses' rules before anyone calls.

    Each rewrite takes about a minute and is redone whenever the rules change. Left to the first call,
    Neo sat silent for that minute.
    """
    import hybrid_voice
    for course in courses.COURSES:
        if course == "en":
            continue
        try:
            variables, deck = courses.variables(course), courses.photo_deck(course)
            builds = [lambda: courses.agent_body(course)]
            if ALL_VOICES:
                builds += [lambda: hybrid_voice.instructions(variables, deck, course),
                           lambda: voice_bridge.course_instructions(variables, deck, course)]
            for build in builds:
                build()
            state.setdefault("ready_courses", set()).add(course)
        except Exception as error:  # the call itself reports it again if it is still wrong then
            print(f"Could not prepare the {course} course: {error}", flush=True)
    print("Other courses ready.", flush=True)


@app.on_event("startup")
async def warm_courses():
    import threading
    threading.Thread(target=prepare_courses, daemon=True).start()


def variables() -> dict:
    if "variables" not in state:
        state["variables"] = neo.unit_variables()
    return state["variables"]


def missing(provider: str) -> list[str]:
    needed = {"liveavatar": ["LIVEAVATAR_API_KEY", "LIVEAVATAR_ELEVENLABS_SECRET_ID"],
              "simli": ["SIMLI_API_KEY"], "head": []}[provider]
    names = [name for name in needed if not os.getenv(name)]
    if not neo.elevenlabs_key():
        names.insert(0, "ELEVENLABS_AGENTS_API_KEY")
    return names


def provider_error(response: httpx.Response, what: str):
    # Provider text only; request headers (the keys) are never echoed.
    raise HTTPException(502, f"{what}: HTTP {response.status_code} {response.text[:300]}")


async def agent_id(provider: str) -> str:
    agents = state.setdefault("agents", {})
    if provider not in agents:
        async with httpx.AsyncClient(timeout=20) as client:
            response = await client.get(f"{neo.ELEVENLABS_API}/v1/convai/agents",
                                        headers={"xi-api-key": neo.elevenlabs_key()},
                                        params={"search": "Neo demo", "page_size": 100})
        if response.status_code != 200:
            provider_error(response, "ElevenLabs agent lookup")
        for item in response.json().get("agents", []):
            for name in neo.AGENT_FORMATS:
                if item["name"] == neo.agent_name(name):
                    agents[name] = item["agent_id"]
    if provider not in agents:
        raise HTTPException(409, "Run python scripts/neo_demo/setup_agent.py first.")
    return agents[provider]


async def course_agent(course: str) -> str:
    """The ElevenLabs demo agent of another course: made on first use, brought up to date on every later one."""
    known = state.setdefault("course_agents", {})
    body = await run_in_threadpool(courses.agent_body, course)
    headers = {"xi-api-key": neo.elevenlabs_key()}
    async with httpx.AsyncClient(timeout=40) as client:
        if course not in known:
            found = await client.get(f"{neo.ELEVENLABS_API}/v1/convai/agents", headers=headers,
                                     params={"search": "Neo demo", "page_size": 100})
            if found.status_code != 200:
                provider_error(found, "ElevenLabs agent lookup")
            for item in found.json().get("agents", []):
                if item["name"] == courses.agent_name(course):
                    known[course] = item["agent_id"]
        if course in known:
            saved = await client.patch(f"{neo.ELEVENLABS_API}/v1/convai/agents/{known[course]}", headers=headers, json=body)
        else:
            saved = await client.post(f"{neo.ELEVENLABS_API}/v1/convai/agents/create", headers=headers, json=body)
        if saved.status_code >= 300:
            provider_error(saved, "ElevenLabs agent for " + course)
        known[course] = saved.json().get("agent_id", known.get(course))
    return known[course]


def ready(provider: str):
    names = missing(provider)
    if names:
        raise HTTPException(409, "Missing in backend/.env: " + ", ".join(names))


@app.get("/")
def page():
    return FileResponse(PAGE, headers={"Cache-Control": "no-store"})


@app.get("/lesson-assets/{name}")
def lesson_photo(name: str):
    path = neo.PHOTO_IMAGE_DIR / Path(name).name
    if path.suffix != ".webp" or not path.is_file():
        raise HTTPException(404)
    return FileResponse(path)


@app.get("/config")
async def config():
    avatars = []
    if os.getenv("LIVEAVATAR_API_KEY"):
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                response = await client.get(f"{neo.LIVEAVATAR_API}/v1/avatars/public",
                                            headers={"X-API-KEY": os.environ["LIVEAVATAR_API_KEY"]},
                                            params={"page_size": 100})
            if response.status_code == 200:
                avatars = [{"id": item["id"], "name": item.get("name") or item["id"],
                            "preview": item.get("preview_url")}
                           for item in response.json()["data"]["results"] if item.get("status") == "ACTIVE"]
        except (httpx.HTTPError, KeyError, TypeError, ValueError):
            avatars = []
    return {
        "unit_title": variables()["unit_title"],
        "reply_limit": neo.REPLY_LIMIT,
        "voices": neo.voices(),
        "cost_per_minute": neo.COST_PER_MINUTE,
        "liveavatar": {"missing": missing("liveavatar"), "avatars": avatars,
                       "default_avatar": os.getenv("LIVEAVATAR_AVATAR_ID", "")},
        "simli": {"missing": missing("simli"), "faces": neo.SIMLI_FACES,
                  # Other voices for the same face; each needs its own key.
                  # Only the courses whose rules are ready: the others could not start a call.
                  "courses": [item for item in courses.listing()
                              if item["id"] == "en" or item["id"] in state.get("ready_courses", ())],
                  "engines": [{"id": "elevenlabs", "name": "ElevenLabs (today's Neo)", "cost": neo.COST_PER_MINUTE["simli"]}]
                  + ([{"id": name, "name": engine["name"], "cost": neo.ENGINE_COST_PER_MINUTE[name],
                       "missing": [] if os.getenv(engine["key"]) else [engine["key"]]}
                      for name, engine in voice_bridge.ENGINES.items()] if ALL_VOICES else [])},
        "head": {"missing": missing("head"), "faces": neo.HEAD_FACES},
    }


class LiveAvatarStart(BaseModel):
    avatar_id: str = Field(default="", max_length=80)
    voice_id: str = Field(default="", max_length=80)
    sandbox: bool = False


@app.post("/session/liveavatar")
async def start_liveavatar(payload: LiveAvatarStart):
    ready("liveavatar")
    agent = {"secret_id": os.environ["LIVEAVATAR_ELEVENLABS_SECRET_ID"],
             "agent_id": await agent_id("liveavatar"), "dynamic_variables": variables()}
    if payload.voice_id:
        agent["voice_id"] = payload.voice_id
    avatar = neo.LIVEAVATAR_SANDBOX_AVATAR if payload.sandbox else payload.avatar_id
    if not avatar:
        raise HTTPException(422, "Choose a face first.")
    body = {"mode": "LITE", "avatar_id": avatar, "is_sandbox": payload.sandbox,
            "max_session_duration": neo.MAX_SESSION_SECONDS, "elevenlabs_agent_config": agent}
    async with httpx.AsyncClient(timeout=40) as client:
        token = await client.post(f"{neo.LIVEAVATAR_API}/v1/sessions/token", json=body,
                                  headers={"X-API-KEY": os.environ["LIVEAVATAR_API_KEY"]})
        # The longest session depends on the LiveAvatar plan (60 s for the free test face,
        # 120 s on the free plan), and the refusal names the limit: ask again with it.
        allowed = re.search(r"maximum allowed \((\d+)s\)", token.text) if token.status_code == 400 else None
        if allowed:
            body["max_session_duration"] = int(allowed.group(1))
            token = await client.post(f"{neo.LIVEAVATAR_API}/v1/sessions/token", json=body,
                                      headers={"X-API-KEY": os.environ["LIVEAVATAR_API_KEY"]})
        if token.status_code >= 300:
            provider_error(token, "LiveAvatar session token")
        session = token.json()["data"]
        started = await client.post(f"{neo.LIVEAVATAR_API}/v1/sessions/start",
                                    headers={"Authorization": f"Bearer {session['session_token']}"})
        if started.status_code >= 300:
            provider_error(started, "LiveAvatar session start")
    data = started.json()["data"]
    return {"session_id": session["session_id"], "livekit_url": data["livekit_url"],
            "livekit_token": data["livekit_client_token"], "max_seconds": body["max_session_duration"]}


class LiveAvatarStop(BaseModel):
    session_id: str = Field(min_length=1, max_length=80)


@app.post("/session/liveavatar/stop")
async def stop_liveavatar(payload: LiveAvatarStop):
    ready("liveavatar")
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.post(f"{neo.LIVEAVATAR_API}/v1/sessions/stop",
                                     headers={"X-API-KEY": os.environ["LIVEAVATAR_API_KEY"]},
                                     json={"session_id": payload.session_id, "reason": "USER_CLOSED"})
    return {"stopped": response.status_code < 300}


class SimliStart(BaseModel):
    face_id: str = Field(min_length=1, max_length=80)
    engine: str = Field(default="elevenlabs", max_length=20)
    photos: bool = False
    course: str = Field(default="en", max_length=8)


@app.post("/session/simli")
async def start_simli(payload: SimliStart):
    ready("simli")
    bridged = voice_bridge.ENGINES.get(payload.engine)
    if payload.engine != "elevenlabs" and not bridged:
        raise HTTPException(422, "Unknown voice.")
    if payload.course not in courses.COURSES:
        raise HTTPException(422, "Unknown course.")
    if bridged and not os.getenv(bridged["key"]):
        raise HTTPException(409, "Missing in backend/.env: " + bridged["key"])
    # Lesson photos on screen: Neo is told what each one shows and says "Next photo." to move on.
    # The same six photos for every call of a course while this server runs, so the voices are compared on
    # equal calls; restart the server for a new set.
    decks = state.setdefault("decks", {})
    if payload.photos and payload.course not in decks:
        decks[payload.course] = await run_in_threadpool(courses.photo_deck, payload.course)
    deck = decks[payload.course] if payload.photos else []
    state["course"] = payload.course
    state["course_variables"] = variables() if payload.course == "en" else await run_in_threadpool(courses.variables, payload.course)
    state["photo_rules"] = neo.photo_rules(deck) if deck else ""
    state["deck"] = deck
    # Gemini changes the photo through a function call; the other voices by saying "Next photo."
    extra = {"photos": deck, "photo_tool": bool(bridged), "photo_cue": courses.COURSES[payload.course]["cue"]}
    agent = None if bridged else await (agent_id("simli") if payload.course == "en" and not deck else course_agent(payload.course))
    async with httpx.AsyncClient(timeout=40) as client:
        token = await client.post(f"{neo.SIMLI_API}/compose/token",
                                  headers={"x-simli-api-key": os.environ["SIMLI_API_KEY"]},
                                  json={"faceId": payload.face_id, "handleSilence": True,
                                        "maxSessionLength": neo.MAX_SESSION_SECONDS, "maxIdleTime": 180})
        if token.status_code >= 300:
            provider_error(token, "Simli session token")
        if bridged:
            # The page reaches this voice through the local bridge below, in the ElevenLabs message shape.
            return {"simli_token": token.json()["session_token"], "signed_url": f"/voice/{payload.engine}",
                    "dynamic_variables": variables(), **extra}
        signed = await client.get(f"{neo.ELEVENLABS_API}/v1/convai/conversation/get-signed-url",
                                  headers={"xi-api-key": neo.elevenlabs_key()}, params={"agent_id": agent})
        if signed.status_code != 200:
            provider_error(signed, "ElevenLabs signed URL")
    if payload.course != "en" or deck:
        told = courses.agent_variables(payload.course, deck)
    else:
        told = dict(variables())
    return {"simli_token": token.json()["session_token"], "signed_url": signed.json()["signed_url"],
            "dynamic_variables": told, **extra}


@app.websocket("/voice/{engine}")
async def voice(socket: WebSocket, engine: str):
    """Gemini Live or OpenAI Realtime, spoken to the page like an ElevenLabs agent."""
    bridge = voice_bridge.BRIDGES.get(engine)
    # Loopback pages only: this socket starts a paid conversation.
    origin = socket.headers.get("origin", "")
    if not bridge or not re.fullmatch(r"http://(127\.0\.0\.1|localhost):\d+", origin):
        await socket.close(code=1008)
        return
    await socket.accept()

    timer = reply_timer.ReplyTimer()

    async def receive():
        message = await socket.receive_json()
        timer.heard(message)
        return message

    # ElevenLabs keeps its own transcripts; these voices do not, so the call's words are kept here
    # (git-ignored) to compare the voices afterwards.
    neo.CACHE_DIR.mkdir(exist_ok=True)
    log = neo.CACHE_DIR / f"call-{engine}-{state.get('course', 'en')}-{time.strftime('%Y%m%d-%H%M%S')}.txt"
    photo_lines = [line for line in state.get("photo_rules", "").splitlines() if line.startswith("Photo ")]
    log.write_text("".join(line + "\n" for line in photo_lines), encoding="utf-8")

    async def send(message: dict):
        delay = timer.spoke(message)
        if delay is not None:
            with log.open("a", encoding="utf-8") as file:
                file.write(f"[Neo started {delay:.2f} s after you stopped]" + chr(10))
        if message.get("type") == "photo_goto":
            with log.open("a", encoding="utf-8") as file:
                file.write(f"[screen: photo {message['index'] + 1}]" + chr(10))
        said = ((message.get("user_transcription_event") or {}).get("user_transcript")
                or (message.get("agent_response_event") or {}).get("agent_response"))
        if said:
            with log.open("a", encoding="utf-8") as file:
                file.write(("YOU: " if message["type"] == "user_transcript" else "NEO: ") + said + "\n")
        await socket.send_json(message)

    try:
        await bridge(receive, send, state.get("course_variables") or variables(), state.get("photo_rules", ""),
                     state.get("deck") or None, state.get("course", "en"))
    except WebSocketDisconnect:
        return
    except Exception as error:  # provider text only; keys are never echoed
        try:
            await socket.send_json({"type": "client_error", "message": f"{type(error).__name__}: {str(error)[:200]}"})
        except Exception:
            pass
    finally:
        with log.open("a", encoding="utf-8") as file:
            file.write(timer.summary() + chr(10))
    try:
        await socket.close()
    except Exception:
        pass


@app.post("/session/head")
async def start_head():
    """The 3D head is drawn in the browser, so it only needs the conversation."""
    ready("head")
    # Same 16 kHz agent as Simli: the browser plays its audio and moves the mouth from it.
    agent = await agent_id("simli")
    async with httpx.AsyncClient(timeout=40) as client:
        signed = await client.get(f"{neo.ELEVENLABS_API}/v1/convai/conversation/get-signed-url",
                                  headers={"xi-api-key": neo.elevenlabs_key()}, params={"agent_id": agent})
    if signed.status_code != 200:
        provider_error(signed, "ElevenLabs signed URL")
    return {"signed_url": signed.json()["signed_url"], "dynamic_variables": variables()}


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--env", help="path to the .env file (default: backend/.env)")
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    loaded = neo.load_env(args.env)
    print(f"Keys file: {loaded or 'none found'}")
    print(f"Open http://127.0.0.1:{args.port}")
    # Loopback only: this page can start paid sessions.
    uvicorn.run(app, host="127.0.0.1", port=args.port, log_level="warning")


if __name__ == "__main__":
    main()
