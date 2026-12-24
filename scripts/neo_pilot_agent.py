#!/usr/bin/env python3
"""Build the Neo call of every course and save its ElevenLabs agents. Safe to run again.

    python scripts/neo_pilot_agent.py [--env backend/.env] [--offline]

Neo's rules, greeting and voice settings are the ones approved in the comparison demo
(scripts/neo_demo): one agent for every course and help language. This script writes what the
server needs for a call to backend/app/neo_courses.json (the server on Render carries neither
the course catalogs nor the demo): each agent's id, what the unit taught, and the photos a call
can show. Run it again after changing the demo's rules or a Unit 1, then commit the file.

--offline rebuilds the file without touching ElevenLabs (the agent ids are kept).
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "scripts" / "neo_demo"))
from backend.app import neo_practice as pilot  # noqa: E402
import courses  # noqa: E402
import neo_common as demo  # noqa: E402

# Neo's own face at Simli (the user's choice in the demo, 2026-12-05). An id, not a key.
FACE_ID = "839a3ee0-bb47-4ed7-b578-08962abd1c9b"


def photo_choices(course: str) -> list[list[dict]]:
    """For each lesson of the unit, the Learn photos a call may show, with everything the unit taught on each.

    The same choice the demo makes (courses.photo_deck), left open: the server picks one photo a lesson per call.
    """
    unit, taught, actions, out = courses.lessons(course), {}, courses.action_photos(), []
    for lesson in unit:
        for url, text in courses.learn_cards(lesson):
            if "?" not in text and text not in taught.setdefault(url, []):
                taught[url].append(text)
    for lesson in unit:
        photos: dict[str, list[str]] = {}
        for url, text in courses.learn_cards(lesson):
            photos.setdefault(url, []).append(text)
        usable = [{"url": url, "shows": " / ".join(taught.get(url, texts)), "action": url in actions}
                  for url, texts in photos.items()
                  if any(len(text.split()) >= 3 for text in texts) and not any("?" in text for text in texts)
                  and (demo.PHOTO_IMAGE_DIR / url.split("/")[-1]).is_file()]
        if usable and "review" not in lesson["id"]:
            out.append(usable)
    return out


def course_entry(key: str) -> tuple[dict, dict]:
    """(what the server keeps, the ElevenLabs agent) for one course and help language."""
    config = courses.COURSES[key]
    body = courses.agent_body(key)
    body["name"], body["tags"] = f"Neo pilot [{key}]", ["neo-pilot"]
    settings = body["conversation_config"]
    settings["conversation"]["max_duration_seconds"] = pilot.MAX_SECONDS
    if os.getenv("NEO_VOICE_ID"):
        settings["tts"]["voice_id"] = os.environ["NEO_VOICE_ID"]
    # Signed links only, and the page may not change the voice.
    body["platform_settings"] = {"auth": {"enable_auth": True},
                                 "call_limits": {"agent_concurrency_limit": 3, "daily_limit": 60, "bursting_enabled": False}}
    agent = settings["agent"]
    told = courses.variables(key)
    agent["dynamic_variables"]["dynamic_variable_placeholders"] = {
        "unit_title": told["unit_title"], "unit_content": told["unit_content"], "hello": courses.hello(key)}
    entry = {
        "agent_id": "", "unit_id": config["unit"], "target": config["target"][1], "help": config["help"][1],
        "cue": config["cue"], "goodbye": config["goodbye"], "hello": courses.hello(key).rstrip("!"),
        "unit_title": told["unit_title"], "unit_content": told["unit_content"], "lessons": photo_choices(key),
        "first_message": agent["first_message"], "llm": agent["prompt"]["llm"], "voice_model": settings["tts"]["model_id"],
        "prompt_sha256": hashlib.sha256(agent["prompt"]["prompt"].encode("utf-8")).hexdigest(), "prompt": agent["prompt"]["prompt"],
    }
    return entry, body


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--env", default=str(ROOT / "backend" / ".env"))
    parser.add_argument("--offline", action="store_true", help="rebuild the file without saving the agents")
    args = parser.parse_args()
    if Path(args.env).is_file():
        demo.load_env(args.env)
    known = json.loads(pilot.COURSES_FILE.read_text(encoding="utf-8"))["courses"] if pilot.COURSES_FILE.is_file() else {}
    built = {key: course_entry(key) for key in courses.COURSES}
    for key, (entry, _) in built.items():
        entry["agent_id"] = known.get(key, {}).get("agent_id", "")
    if not args.offline:
        key = demo.elevenlabs_key()
        if not key:
            raise SystemExit("Set ELEVENLABS_AGENTS_API_KEY first.")
        with httpx.Client(base_url=pilot.ELEVENLABS_API, headers={"xi-api-key": key}, timeout=60) as client:
            listing = client.get("/v1/convai/agents", params={"search": "Neo pilot", "page_size": 100})
            if listing.status_code != 200:
                raise SystemExit(f"Listing agents failed: HTTP {listing.status_code} {listing.text[:300]}")
            existing = {item["name"]: item["agent_id"] for item in listing.json().get("agents", [])}
            for name, (entry, body) in built.items():
                agent_id = existing.get(body["name"])
                response = (client.patch(f"/v1/convai/agents/{agent_id}", json=body) if agent_id
                            else client.post("/v1/convai/agents/create", json=body))
                if response.status_code != 200:
                    raise SystemExit(f"Saving {body['name']} failed: HTTP {response.status_code} {response.text[:300]}")
                entry["agent_id"] = agent_id or response.json()["agent_id"]
                print(f"{'Updated' if agent_id else 'Created'} {body['name']}.")
    missing = [key for key, (entry, _) in built.items() if not entry["agent_id"]]
    if missing:
        raise SystemExit("No agent yet for: " + ", ".join(missing) + ". Run without --offline.")
    data = {"face_id": FACE_ID, "courses": {key: entry for key, (entry, _) in built.items()}}
    pilot.COURSES_FILE.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"Wrote {pilot.COURSES_FILE.relative_to(ROOT)}: {len(built)} calls.")


if __name__ == "__main__":
    main()
