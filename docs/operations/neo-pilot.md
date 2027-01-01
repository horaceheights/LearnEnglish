# Neo conversation pilot

Neo is a live talking face a learner can practise with after a unit's lessons. This pilot is open to **every signed-in account on every channel**, Production included (user decision 2026-12-07, "all accounts"; it was QA accounts in Preview only before), for **every unit of every course** (user decision 2026-12-31): English A1, A1+ and A2, Spanish A1 and A1+, and German, French, Portuguese and Italian A1. It was English A1 Unit 1 from 2026-12-03 and Unit 1 of every course from 2026-12-06. It has no price yet.

## What the learner sees

- A card "Practica la Unidad 3 con Neo" above each unit's lesson list. It says Neo is an AI. It stays **locked until every lesson of the unit is passed** (user decision 2026-12-29) and says how many are done.
- The same card on the result screen when the unit's last lesson finishes the unit, in every language course. If an earlier lesson is still missing, the result screen shows no card. Engine QA shows it after the last lesson without that check, so testers can reach Neo.
- The app applies this rule from the learner's saved progress; the server does not check it.
- The button opens Neo **inside the app** (user decision 2026-12-04) as a **video call** (user request 2026-12-04): a dark contact screen with a green call button, then Neo's face filling the screen with his name and call time on top, subtitles, and round controls for microphone, hold-to-talk, subtitles and a red hang-up. The app asks for the microphone. Hanging up or Android's back button returns to the lesson list. On a build made before the web view was added, it opens in the phone's browser tab instead.
- Neo greets the learner by first name, shows six photos from the unit's own lessons one at a time (a small card over the call; tap to enlarge) and asks about each: who it is and what they are doing, or, when the photo is about something else, what it is, where, how much, what time, or the question the unit taught with it. He stays inside what the unit and the units before it taught, and closes with one strength and one next step after the last photo. A call takes about 2:30 to 6:30; eight minutes is the hard stop (user decision 2026-12-29; at five, slower calls were cut at photo 5 of 6).
- **Neo plays on the loudspeaker** (user, 2027-01-01: his volume was very low), at the phone's media volume. The page asks for the microphone with echo cancellation, noise suppression and automatic gain all off, because any of them puts Android in phone-call mode. Instead, the microphone stays closed while Neo's voice can be heard, and holding the talk button silences him.
- **When the time is up** (user, 2026-12-29) Neo ends the call himself, in the learner's help language: "Hey, our time is up for this call!", friendly feedback on what the learner said, "I need to go now." and goodbye. At 7:00 the page waits for Neo to finish his turn (at most 20 seconds more for an answer he is waiting for), sends his agent the turn `[TIME IS UP]`, closes the microphone, and hangs up when he has finished. The rule is `TIME_RULE` in `scripts/neo_demo/courses.py`.
- Neo speaks the course's language and explains in the learner's help language: Spanish for the English course, English for the Spanish course, and Spanish or English for German, French, Portuguese and Italian (English when the learner's help language is neither). The call page's own words follow the same language.
- His opening tells the learner they may ask questions in their help language at any time and need not hurry.
- A wrong word is corrected by naming the exact mistake ("Dijiste He en vez de They") and giving the right sentence once. A true answer that people really say is accepted as said, even when the lesson words it another way ("Ils sont les parents" for "Ce sont les parents"); Neo may add the lesson's wording as one more way.
- The whole call's transcript stays on screen under Neo's chin, never over his face.
- Neo's rules, greeting, voice and model are the ones approved in the comparison demo (`scripts/neo_demo`). They live in one ElevenLabs agent per language taught and help language ("Neo units [fr+en]"), which reviews every unit of that language; the unit's name, content and photos go with each call. `python scripts/neo_pilot_agent.py` rebuilds the agents and `backend/app/neo_courses.json`, the file the server reads (agent ids, and for every unit what it taught, its name in Neo's greeting and the photos a call may show). Run it and commit the file after changing the demo's rules or a unit's Learn cards; `--offline` is enough when only units changed, and needs no key. The rules for the other languages are rewritten from the English ones and cached in `scripts/neo_demo/.cache`; a rule change needs that rewrite again (Gemini credit, or by hand).
- **Adding a unit:** add its topic in Spanish and English to `TOPICS` in `scripts/neo_units.py`, run `python scripts/neo_pilot_agent.py --offline`, and commit `neo_courses.json`. The Neo tests fail until a shipped unit has its call.
- The Unit 1 agents used before 2026-12-31 ("Neo pilot [en]" and so on) are no longer called once the server serves this version. They were left in the ElevenLabs account.
- Hands-free by default; a "hold to talk" switch is on the page.
- No weekly limit while the pilot is tested (user, 2026-12-04). The two-a-week allowance chosen on 2026-12-03 for paying learners is switched off with `WEEKLY_SESSIONS = 0` in `backend/app/neo_practice.py`; set it back to 2 to restore it. When a limit is on, a conversation that drops in its first 30 seconds does not count.

## In the app, with a browser fallback

The first pilot (2026-12-03) opened Neo in a browser tab so it could ship without a native build. The user expected it inside the app, so `react-native-webview` was added on 2026-12-04; that needs a native Preview build. The same server page is shown either way. The library is looked up optionally (`mobile/src/neoWebView.ts`) and never imported at load, so an update cannot crash a build that lacks it. The web view may only stay on the server that issued the ticket.

## How it works

1. The app asks `GET /api/account/neo/status?unit_id=unit-1` (signed-in account, app key). The card shows only when the server answers `available: true`.
2. On tap the app asks `POST /api/account/neo/session` and receives `/neo/practice#t=<ticket>`. The ticket is random, works once and expires in 2 minutes. It travels in the URL fragment, which browsers do not send to servers or log.
3. The page posts the ticket to `POST /neo/practice/start`. The server checks the weekly allowance again and returns a Simli session token, an ElevenLabs signed link for that course's agent, the unit content, the photos for this call and the learner's first name inside Neo's greeting. Provider keys never leave the server.
4. The page reports `POST /neo/practice/end` when the conversation stops.

Code: `backend/app/neo_practice.py`, `backend/app/neo_practice.html`, `mobile/src/neoPractice.ts`, `mobile/src/neoApi.ts`, `mobile/src/components/NeoPracticeEntry.tsx`. Tests: `backend/tests/test_neo_practice.py`, `mobile/tests/neo-practice.test.cjs`.

## Who can use it

All of these must hold: `NEO_PILOT_ENABLED=true`; every key below is set; the learner is signed in; the unit has a call in `backend/app/neo_courses.json`. Neither the account's QA status nor the update channel matters since 2026-12-07. Otherwise the card does not appear and the endpoints refuse.

## Render settings

| Name | Value |
| --- | --- |
| `NEO_PILOT_ENABLED` | `true` to switch the pilot on; anything else is off |
| `ELEVENLABS_AGENTS_API_KEY` | ElevenLabs key with Agents access |
| `SIMLI_API_KEY` | Simli key |

`NEO_AGENT_ID` and `NEO_SIMLI_FACE_ID` are no longer read (2026-12-06): the agent ids and Neo's face id are in `backend/app/neo_courses.json`. They are ids, not keys; a call still needs the server's signed link. `NEO_VOICE_ID` is read only by `scripts/neo_pilot_agent.py` (local), to choose the agents' voice.

## Cost limits

- Simli about $0.01/min plus ElevenLabs Agents $0.08/min: about $0.09/min, so an 8-minute conversation costs at most about $0.72. The agents now think with `gemini-3.8-flash` and speak with `eleven_v4_turbo`; check the real per-minute cost on the ElevenLabs dashboard after a few calls.
- Per account: no weekly limit for now; 20 tickets per day as a safety bound.
- Per conversation: 480 s on the server-issued Simli token and on each agent.
- Each agent: signed links required, 3 conversations at once, 60 per day.
- Simli bills connected time with a one-minute minimum. Its Hobby plan ($10/month) includes 1,000 minutes and one custom face a month.

## Policy notes

- Simli requires telling people they talk to an AI at first contact: the card and the page both say it.
- Simli and ElevenLabs do not allow services aimed at children; the app's learners are adults.
- No transcript or audio is stored by the app (ElevenLabs keeps its own conversation history under the account's retention setting). The learner's first name is sent to ElevenLabs for the greeting; nothing else of the profile is. The table `neo_sessions` holds only ticket, account id, unit and three times.
- The privacy page's "Conversación opcional con Neo" section (`backend/app/legal.py`, Spanish and English) says all of this, and `backend/tests/test_legal.py` pins it. Deleting an account does not remove its `neo_sessions` rows; the deletion page says so.

## Not decided yet

The price and the allowance for paying learners. Each needs its own decision.
