# Lesson dictation

Optional step after every lesson (approved 2026-12-03). Product rules live in the
[guardrails](../product/project-guardrails.md#optional-end-of-lesson-dictation--approved-2026-12-03).

## Flow

0. The offer plays the squirrel's invitation from `mobile/assets/dictation/invite-<help language>-v1.mp3` (ElevenLabs `eleven_v4`, seed 1101, `[cheerful and encouraging]`, each language's male co-teacher narrator; see `mobile/src/dictation/dictationInvite.ts`). To change the words, record all four languages again with a new `-vN` file name and update the matching `ui()` text.
1. The app picks up to three taught, recorded lines (`mobile/src/dictation/dictationItems.ts`) and plays each one from the course audio.
2. The learner writes it on paper and taps `Listo, tomar foto`. The camera opens (`expo-image-picker`); the photo is resized to 1280 px on its longest side as JPEG quality 0.6 (`expo-image-manipulator`).
3. The app posts `{lesson_id, content_revision, slide_id, asset_id, image}` to `POST /api/account/dictation/grade` with the learner's Clerk token (`mobile/src/tutorApi.ts`).
4. The server (`backend/app/lesson_dictation.py`) finds the expected line in canonical content, asks the model only to transcribe the handwriting, and compares the words itself.

## Configuration (Render)

| Variable | Default | Purpose |
| --- | --- | --- |
| `OPENROUTER_API_KEY` | none | Shared with the tutor. Without it the endpoint returns 503. |
| `LESSON_TUTOR_ENABLED` | `true` | The shared OpenRouter client honours the tutor switch, so `false` also stops dictation. |
| `LESSON_DICTATION_ENABLED` | `true` | Dictation's own kill switch. |
| `OPENROUTER_DICTATION_MODEL` | `google/gemini-3.8-flash` | Vision model that reads the photo. `google/gemini-2.5-flash` was retired on OpenRouter in 2026-12; a retired model fails every photo, and Render logs `dictation provider failed: model=… status=…`. A reply the server cannot parse logs `dictation reply unreadable: <error> finish=<finish_reason> length=<characters>` (never the learner's text); `finish=length` means the model ran out of `max_tokens`. |

No new variable is required to launch.

## Limits and cost

- One model call per photo, about 1,300 input tokens and under 100 output tokens. On Gemini 3.8 Flash with minimal reasoning (30–60 reasoning tokens), that is about US$0.0012 per photo, three to four seconds. A full three-line run is usually three to six calls.
- Each photo counts against the shared per-account AI quota (20 per minute, 180 per day, in process memory). Invalid requests are rejected before the quota is charged or the provider is called.
- The quota is not a billing ceiling. Keep a spending limit on the OpenRouter key.
- Images are capped at 2 MiB decoded and must be JPEG. Requests use `temperature 0`, `max_tokens 600`, `reasoning.effort: minimal`, structured JSON output and `provider.data_collection: deny`.

## Privacy

The photo and the transcription are never stored. They only pass through OpenRouter and the model provider. The privacy page's "Dictado opcional" paragraph (`backend/app/legal.py`) says so, and `backend/tests/test_legal.py` pins it.

## Release

The camera modules and the camera permission need a native build. OTA updates to older builds hide the offer, because the modules are looked up optionally. Test on a new Preview build before any Production promotion.
