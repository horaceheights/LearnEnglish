# Lesson AI tutor

The shared tutor is available on every canonical lesson in all units, including reviews and missions, and is inherited by future engine-authored lessons. There is no lesson-ID allowlist. Unknown lessons/cards and stale revisions are rejected by the backend. Lesson content, assets, grading and release fingerprints are unchanged.

The authenticated FastAPI endpoints are `POST /api/account/tutor/chat`, `/transcribe`, `/speech-stream` and the legacy `/speech`. They load the canonical lesson by ID, revision and stable slide ID. Only a submitted, complete selection is accepted as a standard-card attempt. Mission searches additionally accept `mission_cue_index` (the authored index, after applying playback shuffle) and `mission_target_id` for a submitted scene tap; the server checks both and reveals only that clue after an attempt. Omit the target before a tap. The tutor does not receive screen geometry or media URLs. Before an attempt, recognition/listening answers, image filenames, translations and teaching notes are excluded from the provider context. The tutor cannot modify progress or call tools.

## Backend configuration

Each AI feature can also run on Azure OpenAI or Google Cloud, switched off by default: see [postpaid AI providers](postpaid-ai-providers.md).

Configure the existing Render service through its environment settings. Credentials never belong in Expo, Vercel frontend variables, Git, screenshots or logs.

| Variable | Default / purpose |
| --- | --- |
| `OPENROUTER_API_KEY` | Required server-only OpenRouter credential |
| `LESSON_TUTOR_ENABLED` | `true`; set `false` for the server kill switch |
| `OPENROUTER_TUTOR_MODEL` | `openai/gpt-6-luna`, without reasoning. OpenAI retires GPT-4.1 mini on 2027-01-14 |
| `OPENROUTER_TUTOR_STT_MODEL` | `openai/whisper-large-v3-turbo` |
| `OPENROUTER_TUTOR_TTS_MODEL` | `google/gemini-3.8-flash-tts` |
| `OPENROUTER_TUTOR_VOICE` | `Sulafat` — Voice A, approved by the user on 2026-10-12 |
| `GEMINI_API_KEY` | Already used by the backend. When set, Gemini speech (same model and voice) is called on Google's API instead of OpenRouter |
| `TUTOR_TTS_DIRECT_GOOGLE` | `true`; set `false` to send tutor speech through OpenRouter again |

Chat and transcription route through OpenRouter with `data_collection: deny`. Since 2026-11-29 tutor speech goes directly to Google's Gemini API when `GEMINI_API_KEY` is set (same `gemini-3.8-flash-tts` model and Sulafat voice): OpenRouter returned the first audio only after the whole clip was finished (~3–5 s), while Google streams it (~0.7 s), which the user asked for so the tutor starts talking sooner. Only the reply text and speech instructions are sent; the key travels in a header, never the URL. The speech instructions are sent as director's notes before the transcript because this model rejects a separate developer instruction; matching audio lengths confirmed they are not read aloud. No retry or OpenRouter fallback happens on a Google failure. This routing preference is not a promise of zero retention. No learner identity is included in model requests. Chat history remains in memory, clears on card/attempt/account changes, and is limited to the most recent 12 messages. Temporary mobile audio files and browser object URLs are removed when stopped or closed. Text/recordings are not written to the progress database; raw provider error bodies are not logged or returned. The privacy page describes the optional processing.

Each account may make 20 paid requests per minute and 180 per rolling day, shared across chat, transcription and speech. Since 2026-12-31 the counts survive a restart (`backend/app/ai_usage.py`): the table keeps only the account id, the limit and the time, for a day. This is still not a billing ceiling: keep a spending limit on the OpenRouter key, and a spend cap and budget alerts on the postpaid providers. Requests have bounded payloads, at most 350 output tokens, 40-second provider timeouts and no automatic paid retries. Initial replies target 30–55 words (roughly half a phone screen), opening with a sentence of at most 8 words so speech can start early; explicitly requested deeper explanations may reach 90 words. Recording ends after 60 seconds and accepts at most 4 MiB. A failed service leaves standard help and the lesson available.

No native dependency, app permission or Expo configuration was added. Preview uses the protected workflow from current `main` after the backend deploys that exact commit. Physical Android/iOS microphone, audio-route, keyboard and interruption testing is still required on that Preview; browser and Yoga checks do not establish native-device success.

Speech instructions request neutral native Latin American Spanish and American English for embedded words/examples without changing the learner-visible text. Gemini requires `pcm` on the tested route (the MP3 request returned 400); the backend converts its 24 kHz mono signed 16-bit audio to MP3 with the already-installed imageio-ffmpeg encoder, preserving existing mobile clients. Encoding is bounded to 180 seconds of input and a 10-second subprocess timeout. No paid retry or model fallback occurs on failure. Check the encoder before calling the provider. Changing model/voice overrides requires another bilingual audition; older overrides such as Liam do not inherit the new default. Other model families retain the MP3 passthrough contract.

Replies autoplay after manual opening, with a remembered top sound/mute control. The preference uses `spanglish:tutor:voice:v1` in device/browser storage; missing storage defaults on, while a stored mute is loaded before playback. Browser opening primes one reusable silent audio element from the tap; blocked autoplay still offers explicit replay. Dictation does not enable spoken replies. Temporary speech remains uncached and separate from the immutable course catalog.

`POST /speech-stream` sends bounded NDJSON audio events followed by `done`. It synthesizes at most two complete-sentence groups concurrently and delivers their MP3 bytes in order; existing installed clients can still use `/speech`. Each synthesis consumes one quota slot, reserved before either request starts. There is no automatic paid retry. The clients read segments as they arrive and queue playback without overlap, deleting temporary files/URLs afterwards. Failed or truncated streams are recoverable. Closing, muting or backgrounding cancels streaming and playback. A 45-second network deadline and a 10-second player-start deadline prevent indefinite preparation.

With voice on, the newest reply and suggestions are revealed only on Android's loaded/nonbuffering playing status or the browser's `playing` event. The animated preparation state remains visible until then. Mute, explicit stop or failure reveals text; voice failure provides `Reintentar voz`. Previously revealed history stays visible. Account ownership uses an identity epoch, stable through normal 30-second snapshot refreshes and profile/token updates, invalidated by sign-out, a different account or progress generation. It is checked after token acquisition, response decoding and each streamed segment; never compare account snapshot object references.

Provider contracts: [chat](https://openrouter.ai/docs/quickstart), [speech recognition](https://openrouter.ai/docs/guides/overview/multimodal/audio), [text-to-speech parameters and formats](https://openrouter.ai/docs/guides/overview/multimodal/tts), [Gemini voice and style controls](https://ai.google.dev/gemini-api/docs/speech-generation).

## End-of-lesson coach

`POST /api/account/coach/lesson` (`backend/app/lesson_coach.py`) serves English A1 Unit 1 with Spanish help. It receives the lesson, its revision, the missed slide IDs with the first wrong option IDs, and the ungraded slide IDs. The server turns them into the lesson's own words, so no learner text, name or account reaches a provider. OpenRouter writes the message with `data_collection: deny`; ElevenLabs `eleven_v4` speaks it in the squirrel's voice. A message that is too long, uses English outside the lesson, assumes the learner's gender or claims an improvement that did not happen is asked for once more, then dropped. The app plays a recorded closing after any error.

| Variable | Default / purpose |
| --- | --- |
| `ELEVENLABS_API_KEY` | Required for the voice. Without it nothing is requested and the recorded closing plays |
| `LESSON_COACH_ENABLED` | `true`; set `false` to turn the coach off |
| `OPENROUTER_COACH_MODEL` | `openai/gpt-6-luna`, without reasoning. OpenAI retires GPT-4.1 on 2027-01-14 |

One message costs about 200 ElevenLabs credits. Besides the tutor's own per-account limit, each account gets 15 messages a day and all learners together 300; both counts survive a restart.
