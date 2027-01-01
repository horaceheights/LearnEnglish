#!/usr/bin/env python3
"""Build the Neo call of every unit and save the ElevenLabs agents. Safe to run again.

    python scripts/neo_pilot_agent.py [--env backend/.env] [--offline]

Neo's rules, greeting and voice settings are the ones approved in the comparison demo
(scripts/neo_demo): one agent for every course and help language, which reviews all units of its
language. This script writes what the server needs for a call to backend/app/neo_courses.json (the
server on Render carries neither the course catalogs nor the demo): each agent's id and, for every
unit, what it taught, how Neo announces it and the photos a call can show (scripts/neo_units.py).
Run it again after changing the demo's rules or a unit's Learn cards, then commit the file.

--offline rebuilds the file without touching ElevenLabs (the agent ids are kept).
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "scripts" / "neo_demo"))
import courses  # noqa: E402
import neo_common as demo  # noqa: E402
import neo_units  # noqa: E402

# Neo's own face at Simli (the user's choice in the demo, 2026-12-05). An id, not a key.
FACE_ID = "839a3ee0-bb47-4ed7-b578-08962abd1c9b"
COURSES_FILE = ROOT / "backend" / "app" / "neo_courses.json"
# Read, not imported: importing the server module loads every lesson, which takes minutes.
MAX_SECONDS = int(re.search(r"^MAX_SECONDS = (\d+)", (ROOT / "backend" / "app" / "neo_practice.py").read_text(encoding="utf-8"), re.M).group(1))
# The agents that review every unit. The Unit 1 ones ("Neo pilot [en]") stay untouched: a server that has not
# been deployed yet still calls them, and they know nothing of {{unit_intro}}.
AGENT_NAME = "Neo units"


def unit_one_photos(course: str) -> list[list[dict]]:
    """For each lesson of Unit 1, the Learn photos a call may show, with everything the unit taught on each.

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


def unit_one(key: str) -> dict:
    """Unit 1 of an A1 course, as approved in the demo, with the name Neo gives it."""
    unit_id = courses.COURSES[key]["unit"]
    return {"course": key.split("+")[0], **courses.variables(key), "intro": neo_units.intro("A1", 1, unit_id)}


def every_unit() -> dict[str, dict]:
    out = {}
    for language in neo_units.LEVELS:
        out[courses.COURSES[language]["unit"]] = {**unit_one(language), "lessons": unit_one_photos(language)}
        out.update(neo_units.units(language))
    return out


def course_entry(key: str) -> tuple[dict, dict]:
    """(what the server keeps, the ElevenLabs agent) for one course and help language."""
    config = courses.COURSES[key]
    body = courses.agent_body(key)
    body["name"], body["tags"] = f"{AGENT_NAME} [{key}]", ["neo-units"]
    settings = body["conversation_config"]
    settings["conversation"]["max_duration_seconds"] = MAX_SECONDS
    if os.getenv("NEO_VOICE_ID"):
        settings["tts"]["voice_id"] = os.environ["NEO_VOICE_ID"]
    # Signed links only, and the page may not change the voice.
    body["platform_settings"] = {"auth": {"enable_auth": True},
                                 "call_limits": {"agent_concurrency_limit": 3, "daily_limit": 60, "bursting_enabled": False}}
    agent = settings["agent"]
    told = unit_one(key)
    # Each unit's own name goes into the greeting: "Hoy repasamos la Unidad 3: tú, yo y otras personas."
    first = agent["first_message"].replace(told["intro"][config["help"][1]], "{{unit_intro}}")
    if "{{unit_intro}}" not in first:
        raise SystemExit(f"The greeting of {key} does not name Unit 1 as scripts/neo_units.py does.")
    agent["first_message"] = first
    agent["dynamic_variables"]["dynamic_variable_placeholders"] = {
        "unit_title": told["unit_title"], "unit_content": told["unit_content"], "hello": courses.hello(key),
        "unit_intro": told["intro"][config["help"][1]]}
    entry = {
        "agent_id": "", "target": config["target"][1], "help": config["help"][1],
        "cue": config["cue"], "goodbye": config["goodbye"], "hello": courses.hello(key).rstrip("!"),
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
    known = json.loads(COURSES_FILE.read_text(encoding="utf-8"))["courses"] if COURSES_FILE.is_file() else {}
    built = {key: course_entry(key) for key in courses.COURSES}
    for key, (entry, _) in built.items():
        entry["agent_id"] = known.get(key, {}).get("agent_id", "")
    if not args.offline:
        key = demo.elevenlabs_key()
        if not key:
            raise SystemExit("Set ELEVENLABS_AGENTS_API_KEY first.")
        with httpx.Client(base_url=demo.ELEVENLABS_API, headers={"xi-api-key": key}, timeout=60) as client:
            listing = client.get("/v1/convai/agents", params={"search": AGENT_NAME, "page_size": 100})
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
    data = {"face_id": FACE_ID, "courses": {key: entry for key, (entry, _) in built.items()}, "units": every_unit()}
    COURSES_FILE.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"Wrote {COURSES_FILE.relative_to(ROOT)}: {len(built)} agents, {len(data['units'])} units.")


if __name__ == "__main__":
    main()
