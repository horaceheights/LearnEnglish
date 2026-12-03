#!/usr/bin/env python3
"""Create or update the ElevenLabs agent of the Neo app pilot. Safe to run again.

    python scripts/neo_pilot_agent.py [--env backend/.env]

Prints the NEO_AGENT_ID line to set on the server. The agent's prompt and limits live in
backend/app/neo_practice.py; run this again after changing them.
"""
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from backend.app import neo_practice as neo  # noqa: E402

DEFAULT_VOICE = "TX3LPaxmHKxFdv7VOQHJ"  # the course voice named Liam, used in the comparison demo


def load_env(path: Path):
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--env", default=str(ROOT / "backend" / ".env"))
    args = parser.parse_args()
    if Path(args.env).is_file():
        load_env(Path(args.env))
    key = os.getenv("ELEVENLABS_AGENTS_API_KEY") or os.getenv("ELEVENLABS_API_KEY")
    if not key:
        raise SystemExit("Set ELEVENLABS_AGENTS_API_KEY first.")
    body = neo.agent_body(os.getenv("NEO_VOICE_ID") or DEFAULT_VOICE)
    with httpx.Client(base_url=neo.ELEVENLABS_API, headers={"xi-api-key": key}, timeout=30) as client:
        listing = client.get("/v1/convai/agents", params={"search": body["name"], "page_size": 100})
        if listing.status_code != 200:
            raise SystemExit(f"Listing agents failed: HTTP {listing.status_code} {listing.text[:300]}")
        existing = next((item["agent_id"] for item in listing.json().get("agents", []) if item["name"] == body["name"]), None)
        response = (client.patch(f"/v1/convai/agents/{existing}", json=body) if existing
                    else client.post("/v1/convai/agents/create", json=body))
        if response.status_code != 200:
            raise SystemExit(f"Saving the agent failed: HTTP {response.status_code} {response.text[:300]}")
        agent_id = existing or response.json()["agent_id"]
    print(f"{'Updated' if existing else 'Created'} {body['name']}.")
    print(f"NEO_AGENT_ID={agent_id}")


if __name__ == "__main__":
    main()
