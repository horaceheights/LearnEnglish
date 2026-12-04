# Neo conversation pilot

Neo is a live talking face a learner can practise with after a unit's lessons. This is a **QA-only pilot in Preview** for English A1 Unit 1 (user go-ahead 2026-12-03). It is not a Production feature and has no price yet.

## What the learner sees

- A card "Practica la Unidad 1 con Neo" on the Unit 1 lesson list and after the unit's last lesson. It says Neo is an AI.
- The button opens Neo **inside the app** (user decision 2026-12-04) as a **video call** (user request 2026-12-04): a dark contact screen with a green call button, then Neo's face filling the screen with his name and call time on top, subtitles, and round controls for microphone, hold-to-talk, subtitles and a red hang-up. The app asks for the microphone. Hanging up or Android's back button returns to the lesson list. On a build made before the web view was added, it opens in the phone's browser tab instead.
- Neo greets, talks about Unit 1 content only, and closes with one strength and one next step near the end of a 4-minute call. Replies are not counted (2026-12-04: the earlier 6-reply limit cut calls at about 1:30); 50 seconds before the end the page sends Neo a `TIME:` note and he wraps up. After changing the prompt in `backend/app/neo_practice.py`, run `python scripts/neo_pilot_agent.py` again.
- Hands-free by default; a "hold to talk" switch is on the page.
- No weekly limit while the pilot is tested (user, 2026-12-04). The two-a-week allowance chosen on 2026-12-03 for paying learners is switched off with `WEEKLY_SESSIONS = 0` in `backend/app/neo_practice.py`; set it back to 2 to restore it. When a limit is on, a conversation that drops in its first 30 seconds does not count.

## In the app, with a browser fallback

The first pilot (2026-12-03) opened Neo in a browser tab so it could ship without a native build. The user expected it inside the app, so `react-native-webview` was added on 2026-12-04; that needs a native Preview build. The same server page is shown either way. The library is looked up optionally (`mobile/src/neoWebView.ts`) and never imported at load, so an update cannot crash a build that lacks it. The web view may only stay on the server that issued the ticket.

## How it works

1. The app asks `GET /api/account/neo/status?unit_id=unit-1` (signed-in account, app key). The card shows only when the server answers `available: true`.
2. On tap the app asks `POST /api/account/neo/session` and receives `/neo/practice#t=<ticket>`. The ticket is random, works once and expires in 2 minutes. It travels in the URL fragment, which browsers do not send to servers or log.
3. The page posts the ticket to `POST /neo/practice/start`. The server checks the weekly allowance again and returns a Simli session token, an ElevenLabs signed link and the unit content. Provider keys never leave the server.
4. The page reports `POST /neo/practice/end` when the conversation stops.

Code: `backend/app/neo_practice.py`, `backend/app/neo_practice.html`, `mobile/src/neoPractice.ts`, `mobile/src/neoApi.ts`, `mobile/src/components/NeoPracticeEntry.tsx`. Tests: `backend/tests/test_neo_practice.py`, `mobile/tests/neo-practice.test.cjs`.

## Who can use it

All of these must hold: `NEO_PILOT_ENABLED=true`; every key below is set; the account's Clerk id is in `CLERK_QA_SUBJECTS`; the unit is in `NEO_UNITS`; the app runs on the Preview channel. Otherwise the card does not appear and the endpoints refuse.

## Render settings

| Name | Value |
| --- | --- |
| `NEO_PILOT_ENABLED` | `true` to switch the pilot on; anything else is off |
| `ELEVENLABS_AGENTS_API_KEY` | ElevenLabs key with Agents access |
| `NEO_AGENT_ID` | printed by `python scripts/neo_pilot_agent.py` |
| `SIMLI_API_KEY` | Simli key |
| `NEO_SIMLI_FACE_ID` | Simli face id for Neo |

`NEO_VOICE_ID` is read only by `scripts/neo_pilot_agent.py` (local), to choose the agent's voice.

## Cost limits

- Simli about $0.01/min plus ElevenLabs Agents $0.08/min: about $0.09/min, so a 4-minute conversation costs at most about $0.36.
- Per account: no weekly limit for now; 20 tickets per day as a safety bound.
- Per conversation: 240 s on the server-issued Simli token and on the agent.
- Agent: signed links required, 2 conversations at once, 40 per day.
- Simli bills connected time with a one-minute minimum. Its Hobby plan ($10/month) includes 1,000 minutes and one custom face a month.

## Policy notes

- Simli requires telling people they talk to an AI at first contact: the card and the page both say it.
- Simli and ElevenLabs do not allow services aimed at children; the pilot is for adult QA accounts.
- No transcript or audio is stored by the app. The table `neo_sessions` holds only ticket, account id, unit and three times.

## Not decided yet

Neo's final face and voice, the price, the allowance for paying learners, other units and languages, and Production. Each needs its own decision.
