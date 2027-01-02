# Lesson dictation

Optional step after every lesson (approved 2026-12-03). Product rules live in the
[guardrails](../product/project-guardrails.md#optional-end-of-lesson-dictation--approved-2026-12-03).

## Flow

0. The offer plays Neo's video in Spanish and English: `mobile/assets/dictation/neo-invite-<es|en>-v1.mp4`, with word times in `mobile/src/generated/dictation-invite.json`. To change the words, edit `scripts/dictation_invite_script.json`, then run `scripts/build_welcome_video.py` with `--video dictation`: `record` (paid, ElevenLabs and Simli) and `assemble` (free). German and French play the squirrel's `invite-<de|fr>-v2.mp3` (ElevenLabs `eleven_v4`, seed 1101, `[cheerful and encouraging]`); their picture times are in `mobile/src/dictation/dictationInvite.ts`.
1. The app picks a round of five taught, recorded lines (`mobile/src/dictation/dictationItems.ts`) and plays them one at a time from the course audio (`Siguiente frase`).
2. The learner writes each line on paper with its number and, after the fifth, taps `Listo, tomar foto`. The guided camera opens inside the app (`mobile/src/components/GuidedDictationCamera.tsx`, `expo-camera`), cuts the photo to the frame (`frameCrop` in `mobile/src/dictation/dictationCamera.ts`) and shows the cut-out to check. Builds without `expo-camera` open the phone's camera app (`expo-image-picker`) and send the whole photo. Either way the photo is resized to 1280 px on its longest side as JPEG quality 0.6 (`expo-image-manipulator`).
3. The app posts `{lesson_id, content_revision, lines: [{slide_id, asset_id}, …], image}` to `POST /api/account/dictation/grade-set` with the learner's Clerk token (`mobile/src/tutorApi.ts`).
4. The server (`backend/app/lesson_dictation.py`) finds every expected line in canonical content, asks the model only to transcribe each handwritten line, pairs each expected line with the written line most like it (so a skipped, swapped or extra line never shifts the others), joining up to four neighbouring rows when a sentence continues below, and compares the words itself. The result lists the lines in the order sent.
5. The learner then chooses `Otras 5 frases` (a new round, lines not yet dictated first) or `Continuar` (the lesson's result screen).

`POST /api/account/dictation/grade` (one line per photo) stays for builds that still send it.

## Configuration (Render)

| Variable | Default | Purpose |
| --- | --- | --- |
| `OPENROUTER_API_KEY` | none | Shared with the tutor. Without it the endpoint returns 503. |
| `LESSON_TUTOR_ENABLED` | `true` | The shared OpenRouter client honours the tutor switch, so `false` also stops dictation. |
| `LESSON_DICTATION_ENABLED` | `true` | Dictation's own kill switch. |
| `OPENROUTER_DICTATION_MODEL` | `google/gemini-3.8-flash` | Vision model that reads the photo. `google/gemini-2.5-flash` was retired on OpenRouter in 2026-12; a retired model fails every photo, and Render logs `dictation provider failed: model=… status=…`. A reply the server cannot parse logs `dictation reply unreadable: <error> finish=<finish_reason> length=<characters>` (never the learner's text); `finish=length` means the model ran out of `max_tokens`. |

No new variable is required to launch.

## Limits and cost

- One model call per photo, about 1,300 input tokens and a few hundred output tokens. On Gemini 3.8 Flash with minimal reasoning, that is about US$0.0012–0.002 per photo, a few seconds. A five-line round is usually one or two calls (a retake is another call).
- Each photo counts against the shared per-account AI quota (20 per minute, 180 per day, in process memory). Invalid requests are rejected before the quota is charged or the provider is called.
- `AI_DICTATION_PROVIDER=google` reads the photo on Google Cloud instead: [postpaid AI providers](postpaid-ai-providers.md).
- The quota is not a billing ceiling. Keep a spending limit on the OpenRouter key.
- Images are capped at 2 MiB decoded and must be JPEG. Requests use `temperature 0`, `max_tokens 1200` for a round (600 for a single line), `reasoning.effort: minimal`, structured JSON output and `provider.data_collection: deny`.

## Privacy

The photo and the transcription are never stored. They only pass through OpenRouter and the model provider. The privacy page's "Dictado opcional" paragraph (`backend/app/legal.py`) says so, and `backend/tests/test_legal.py` pins it.

## Release

The camera modules and the camera permission need a native build. OTA updates to older builds hide the offer, because the modules are looked up optionally. The guided camera (`expo-camera`, 2026-12-24) needs a native build made after it; older builds keep the phone's camera app. Test on a new Preview build before any Production promotion.
