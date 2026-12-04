# Neo avatar demo — local comparison of two live faces

**Status, 2026-12-01:** evaluation only. Nothing here is deployed or reachable by learners.

## Why

The drawn Liam portrait (mouth opening with loudness) did not feel good. Neo is its successor: a realistic face with true lip sync that a premium learner can talk to. ElevenLabs' own Avatars product only makes pre-rendered videos, so a live Neo needs two parts:

- **ElevenLabs Agents** listens, writes the reply and speaks it.
- **A face provider** turns that speech into live lip-synced video.

The demo runs the same Neo with two face providers so the owner can judge look, delay and cost before any app work.

| | HeyGen LiveAvatar | Simli |
|---|---|---|
| Relation to ElevenLabs | Documented integration | Sample project |
| Rough cost per minute, all-in | about $0.17 | about $0.09 |
| How it connects | LiveAvatar joins the agent itself; the page only joins a video room | The page talks to the agent and forwards its audio to the face |
| Free allowance | 10 minutes; a free one-minute test face | check the Simli dashboard |

Costs are estimates (ElevenLabs agent $0.08/min plus the face). Read the real figures from each dashboard after a few sessions.

## Keys

Add to the local `backend/.env`. None of these go to Render.

```
ELEVENLABS_AGENTS_API_KEY=        # paid plan; ElevenLabs Agents read and write
LIVEAVATAR_API_KEY=
LIVEAVATAR_ELEVENLABS_SECRET_ID=  # printed by the setup step below
SIMLI_API_KEY=
```

Optional: `LIVEAVATAR_AVATAR_ID` (default face), `LIVEAVATAR_ELEVENLABS_KEY` (a narrower ElevenLabs key for LiveAvatar with only `convai_read`, `user_read`, `voices_read`), `NEO_DEMO_VOICE_ID`, `NEO_DEMO_LLM`, `NEO_DEMO_TTS_MODEL`.

## Run

```
python scripts/neo_demo/setup_agent.py
python scripts/neo_demo/setup_agent.py --register-liveavatar-secret
python scripts/neo_demo/server.py
```

1. The first command creates or updates two ElevenLabs agents named `Neo demo (liveavatar)` and `Neo demo (simli)`. They differ only in audio format (24 kHz and 16 kHz).
2. The second hands an ElevenLabs key to LiveAvatar, which stores it encrypted, and prints the `LIVEAVATAR_ELEVENLABS_SECRET_ID` line. This is how their integration works; use the narrower key if you prefer.
3. The third starts the page at `http://127.0.0.1:8765`. The first load takes a while because it reads the whole course.

One face runs at a time. Use headphones so Neo is not picked up by the microphone.

The Simli agent only accepts conversations started with a signed link from this server. The LiveAvatar copy cannot be locked that way: LiveAvatar connects with the agent ID alone and ElevenLabs answers "This agent requires authorization to access" when the lock is on. It was opened for the comparison on 2026-12-03 and locked again once Simli was chosen, so the LiveAvatar panel now fails until `OPEN_AGENTS` in `neo_common.py` lists `liveavatar` and `setup_agent.py` is run again. While open it is bounded by the call limits (40 a day, 2 at once, 10 minutes each). LiveAvatar's stored ElevenLabs key needs `convai_read`, `user_read` and `voices_read`; a key without `user_read` is rejected as invalid.

The third panel is a **3D character** drawn by the browser itself, so it has no face fee: only the ElevenLabs conversation is billed (about $0.08 a minute). It uses the open-source TalkingHead and HeadAudio libraries (both MIT), loaded from public CDNs; HeadAudio listens to Neo's voice and picks the mouth shapes, and its model is trained on English. Two stock heads are offered. The stylised one is licensed for non-commercial use only (CC BY-NC 4.0, made with Ready Player Me) and is there for a private look at the motion; it must never ship. The plain one is CC0. Neither is Neo: a real 3D Neo would need its own character art. The panel needs no extra key.

The Simli and 3D panels have two ways of talking. **Hold to talk** (the default) only lets Neo hear you while the button or the space bar is held, so a learner can think without being answered; the reply delay is counted from letting go. **Hands-free** leaves the microphone open and Neo decides when you have finished. Neo waits 30 seconds of silence before asking again.

## What Neo does

- Reviews Unit 1 only. The taught words and sentences are built on the server by the same code as the Liam review (`backend/app/lesson_practice.py`) and passed to the agent for each session.
- Speaks short A1 English, gives a Spanish hint when the learner is stuck, and corrects at most one thing per turn.
- After six learner replies, names one thing done well and one thing to practise, then says goodbye.
- Says it is an AI when asked, and never comments on pronunciation.

Neo's greeting names the unit. If Neo says "your unit" instead of the real title, the face provider did not pass the per-session content through.

## Safety and limits

- The server listens on `127.0.0.1` only; the page can start paid sessions.
- Provider keys stay in the server process. The page receives only short-lived session tokens.
- Agents require a signed URL, allow 2 conversations at once and 40 a day, and end after 10 minutes.
- Sessions use stock faces. A custom Neo face is a paid add-on and is chosen after a provider wins.

## Questions the demo answers

- Does Neo look and feel right?
- Reply delay per provider (shown on the page).
- Lip-sync quality in English and in the Spanish hints.
- Whether LiveAvatar passes the unit content per session.
- Real cost per minute.

## Verdict (2026-12-03)

The user chose Simli: fast and natural, at about half LiveAvatar's cost. LiveAvatar articulates best; the stock 3D head was clearly worse. The app pilot is described in [Neo pilot](neo-pilot.md).

## Before any learner sees Neo

Each needs its own approval: provider choice, Neo's face and voice, a native app build (live video libraries, new microphone wording), premium entitlement, durable per-account usage limits, provider spending limits, and telling learners Neo is an AI. ElevenLabs does not allow apps aimed at under-18s without written approval, and keeps conversations for two years unless retention is changed.

## Cheaper voices on the Simli face (2026-12-04)

ElevenLabs is about $0.08 of Neo's $0.09 a minute, so the Simli panel has a **Talks with** selector to hear the same face with a cheaper voice:

- **ElevenLabs** - today's Neo.
- **Gemini Live** (`gemini-3.8-live`, needs `GEMINI_API_KEY`) - roughly $0.012-0.025 a minute.
- **OpenAI Realtime** (`gpt-realtime-2.1-mini`, needs `OPENAI_API_KEY` with credit) - roughly $0.015-0.02 a minute. Written from the documentation; not yet run, because the account had no credit.

`scripts/neo_demo/voice_bridge.py` connects to the provider from the local server and speaks the ElevenLabs message shape to the page, resampling 24 kHz audio to the 16 kHz Simli needs. The keys stay in the server process. The same prompt and unit content are used; the course voices apply to ElevenLabs only. Models and voices can be changed with `NEO_DEMO_GEMINI_MODEL`, `NEO_DEMO_GEMINI_VOICE`, `NEO_DEMO_OPENAI_MODEL`, `NEO_DEMO_OPENAI_VOICE`. Prices are estimates from published rates; nothing in the app uses these voices.

## Lesson photos in the call (2026-12-04)

Without a picture Neo kept asking "Who is she?" about people the learner could not see. The Simli panel's **Show lesson photos** box shows six of Unit 1's own Learn photos, one from each of several lessons, under the face. The server tells Neo what each photo shows (the sentences the lessons taught on it) and Neo says "Next photo." to move on; the page follows his words, so the photo and the question stay together with any voice. For ElevenLabs the photo rules travel inside the unit content, because that agent's prompt is fixed. Demo only: photos in the app's call are a separate decision.
