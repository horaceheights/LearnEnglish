#!/usr/bin/env python3
"""Create or update the two ElevenLabs "Neo demo" agents. Safe to run again.

    python scripts/neo_demo/setup_agent.py
    python scripts/neo_demo/setup_agent.py --register-liveavatar-secret

The second form hands an ElevenLabs key to HeyGen LiveAvatar (their documented
integration stores it encrypted) and prints the secret ID to put in backend/.env.
"""
from __future__ import annotations

import argparse
import os
import sys

import httpx

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import neo_common as neo


def fail(response: httpx.Response, what: str):
    raise SystemExit(f"{what} failed: HTTP {response.status_code} {response.text[:400]}")


def find_agents(client: httpx.Client) -> dict:
    response = client.get("/v1/convai/agents", params={"search": "Neo demo", "page_size": 100})
    if response.status_code != 200:
        fail(response, "Listing ElevenLabs agents")
    return {item["name"]: item["agent_id"] for item in response.json().get("agents", [])}


def ensure_agents() -> dict:
    key = neo.elevenlabs_key()
    if not key:
        raise SystemExit("Set ELEVENLABS_AGENTS_API_KEY in backend/.env first.")
    variables = neo.unit_variables(refresh=True)
    result = {}
    with httpx.Client(base_url=neo.ELEVENLABS_API, headers={"xi-api-key": key}, timeout=30) as client:
        existing = find_agents(client)
        for provider in neo.AGENT_FORMATS:
            body = neo.agent_body(provider, variables)
            agent_id = existing.get(body["name"])
            if agent_id:
                response = client.patch(f"/v1/convai/agents/{agent_id}", json=body)
            else:
                response = client.post("/v1/convai/agents/create", json=body)
            if response.status_code != 200:
                fail(response, f"Saving agent {body['name']}")
            result[provider] = agent_id or response.json()["agent_id"]
            print(f"{'Updated' if agent_id else 'Created'} {body['name']}: {result[provider]}")
    print(f"Unit: {variables['unit_title']} ({len(variables['unit_content'])} characters of taught content)")
    return result


def register_liveavatar_secret():
    liveavatar_key = os.getenv("LIVEAVATAR_API_KEY")
    # A narrower key (convai_read, user_read, voices_read) is enough for LiveAvatar.
    elevenlabs_key = os.getenv("LIVEAVATAR_ELEVENLABS_KEY") or neo.elevenlabs_key()
    if not liveavatar_key or not elevenlabs_key:
        raise SystemExit("Set LIVEAVATAR_API_KEY and an ElevenLabs key in backend/.env first.")
    response = httpx.post(f"{neo.LIVEAVATAR_API}/v1/secrets", timeout=30,
                          headers={"X-API-KEY": liveavatar_key},
                          json={"secret_type": "ELEVENLABS_API_KEY", "secret_value": elevenlabs_key,
                                "secret_name": "Neo demo ElevenLabs key"})
    if response.status_code >= 300:
        fail(response, "Registering the key with LiveAvatar")
    print("Add this line to backend/.env:")
    print(f"LIVEAVATAR_ELEVENLABS_SECRET_ID={response.json()['data']['id']}")


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--env", help="path to the .env file (default: backend/.env)")
    parser.add_argument("--register-liveavatar-secret", action="store_true")
    args = parser.parse_args()
    neo.load_env(args.env)
    if args.register_liveavatar_secret:
        register_liveavatar_secret()
    else:
        ensure_agents()


if __name__ == "__main__":
    main()
