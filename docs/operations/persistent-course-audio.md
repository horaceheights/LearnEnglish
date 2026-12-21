# Persistent Course Audio

Learner playback is read-only. Cloudflare R2 is the default for course audio and every other course-media type. Clients request `https://cdn.learnspanglish.app/course-audio/elevenlabs-v2/{asset_id}.mp3` directly. Render runs API compute and redirects already-shipped asset URLs to R2; it has no course-media disk dependency. See [Cloudflare publication and migration](cloudflare-course-media.md).

The shared Render backend temporarily retains the legacy course-audio routes solely for the already-shipped Production app. This is a migration compatibility window, not a fallback for Preview: Preview uses immutable assets, while Production continues using its established routes until a separately approved Production release migrates it. Remove the legacy routes only after every active Production client has moved to immutable IDs.

## Canonical bindings and approved takes

Every course-audio asset ID is derived from its canonical lesson and card position, semantic purpose, approved text, playback mode and variant, exact image reference (or stable rendered-card reference for text-only cards), audio profile, speaker role, and per-card revision. Changing any of those fields creates a different immutable ID. Web and mobile request that ID directly, so an audio clip cannot drift from the image/card it was approved for.

The reviewed repository source is `backend/approved-course-audio/`:

- `registry.json` separates logical takes from card bindings.
- `takes/<sha256>.mp3` stores each distinct MP3 by its SHA-256 content hash.
- Multiple card asset IDs may bind to one logical take and reuse the exact bytes only when the pinned voice, spoken text, mode, and variant are compatible. Each card still owns its independent image-bound asset ID and audit record.

The approved A1 cast is conservative:

- Nichalia is the neutral teacher voice for teacher, question, and answer narration. From Unit 3 onward (user direction, 2026-09-25) the engine alternates neutral narration card by card between Nichalia and the `male-teacher` narrator (Eric); lesson content records the semantic role `co-teacher` on the second narrator's cards and nothing on Nichalia's. `scripts/review_speaking_voices.py` accepts either narrator for a line reviewed as narration.
- Ana always uses Sarah.
- A pictured or otherwise explicitly known man who speaks the authored line uses Liam. Brian remains only in unbound audit history and is never an active A1 route.
- A pictured woman who speaks the authored line uses the approved female character voice, or Ana's or Sofia's voice when it is them. Because the neutral narrator is a woman, a line said by a pictured man or boy is never left neutral (user direction, 2026-09-18). A question asked by the one other person in the picture is that person's line, and a mission *who says it* clue uses the voice of the person who says it. `backend/tests/test_speaking_voice_review.py` holds every spoken line over a picture to a reviewed record in `docs/qa/speaking-voice-review-v1.json`.
- Assign a character voice only when canonical media or authored dialogue establishes the speaker. A person merely shown or described in the third person is not automatically the speaker.
- Object-only, third-person, true narration, and genuinely unknown-speaker cards remain neutral. Every identifiable conversation turn uses its gender-consistent character voice. A multi-speaker exchange is authored and stored as ordered per-speaker turn assets, each bound to the exact image shown for that turn. Web and mobile advance the image only when that turn begins and advance the lesson or open the microphone only after the final turn ends. On a Recognize or Listen answer-choice card without its own prompt picture, the turn images are not shown (they covered the choices and showed the answer); the voices still take turns. Never stitch a conversation into one mixed audio file, force the exchange into one voice, or neutralize an identifiable speaker.

Provider voice IDs and exact request settings remain in the versioned audio profile, not in lesson content. Lesson authoring records only the semantic speaker role.

## Runtime verification

At service startup, the shared backend validates its exact versioned catalog against the committed Cloudflare inventory in a background worker. It checks remote receipt hashes and canonical provenance plus MP3 sizes and ETags; it never copies or generates audio. Protected release CI downloads and checks every active MP3 checksum and media probe too. Provider-unknown legacy files cannot enter the verified inventory. Existing immutable objects are never replaced.

The catalog is exported from the checked-out release candidate (`python scripts/export_persistent_audio_catalog.py`, which reads the working tree), rather than from the live Production lesson loader. It records `source_sha256`, a hash of the line-ending-normalized complete lesson catalog (not the release manifest, which also pins UI files), never a commit ID, so it stays valid after a squash merge. A PR that changes lesson audio exports the catalog and updates `catalog_sha256` in `docs/product/course-audio-upload-manifest.json` in that same PR; no follow-up bind PR is needed. While Preview and Production share the backend on `main`, that exact `main` head must be fully deployed before a mobile update is published. Historical superseded registry bindings remain audit history but are not active catalog assets.

The cache-busted `elevenlabs-v2` catalog reuses exact approved ElevenLabs takes first. An explicitly approved operator migration may render each remaining contract once with the pinned ElevenLabs Premium profile and immediately persist the resulting bytes and provider receipt. Learner requests never start generation, and provider-unknown legacy files are never admitted into this catalog.

Each installed MP3 has an immutable JSON receipt beside it. The receipt binds the audio SHA-256 and byte count to the canonical asset ID, profile, semantic and speaker roles, revision, purpose, text, mode, variant, image reference, provider/model/voice settings, stored-media probe, processing history, timestamps, approval, and any available provider request, trace, and character-cost metadata. A missing receipt, undecodable MP3, checksum mismatch, profile mismatch, registry mismatch, or canonical-contract mismatch makes the asset invalid rather than available.

Storage publication is operator-only through `scripts/sync_course_audio_to_r2.py`; it reuses previously published validated recordings and installs new approved repository takes. Missing audio stops publication without calling a provider.

## Inventory and reviewed repository source

Use the admin inventory with the `X-Admin-Key` header:

`GET /api/admin/audio/assets`

It returns separate legacy and `elevenlabs_v2` inventories. Treat any missing, invalid, or provider-error entry in the v2 inventory as a release blocker. Reviewed repository takes enter through the versioned `backend/approved-course-audio/` catalog, registry, and content-addressed MP3 files; migration-generated takes are persisted once with their provider receipts. Learner requests never call a speech provider.

## Bounded offline rendering

`scripts/render_course_audio_assets.py` is operator-only and dry-runs by default. Select exact assets or lessons, `--all-named-speakers`, or `--all-missing-after-reviewed-seed`; inspect the reported asset, unique-take, provider-request, staged-fragment, and estimated-character totals before spending credits. New recordings use ElevenLabs `eleven_v4` with the established voices, stability 0.55, similarity 0.80 and seed 1101. Use native pacing; do not send unsupported speed, style, speaker-boost or SSML controls. Since 2026-12-21 every active clip is a v4 recording: the pre-v4 clip IDs listed in `backend/app/course_audio_v4_replacements.json` are retired (their contracts carry revision + 100), and reuse never picks an older model's take. Paid execution requires `--execute` and a positive `--max-character-cost` ceiling.

The renderer makes one paid attempt per planned request. Every completed v4 render is saved as an unbound take pending listening review; discarding a paid response is not an allowed mode. After listening, run the same exact asset selection with `--promote --reviewed-take SHA256` and without `--execute`. Approval is bound to those exact MP3 bytes; settings alone cannot approve pronunciation. Ordinary v4 clips keep the provider bytes unchanged. It performs no automatic provider retry and no provider fallback. Each billed direct-provider response is written immediately to the local ignored `.render-staging` request cache before MP3 validation, normalization, stitching, or a later fragment can fail, so the same operator checkout can resume without buying valid exact bytes twice and retains invalid bytes as provider-refund evidence. Staging keys include both the pinned profile model and any deliberate per-fragment model. Completed takes are written after every take; v4 bindings are installed only after listening approval. The budget is checked before every unstaged fragment and again against the provider-reported cost before another fragment can be purchased. Receipts preserve the total audited character cost while separately recording the incremental cost newly charged during a resumed run. If a request fails or returns the wrong provider, stop, inspect the staged fragments and partial registry state, and decide explicitly whether another paid attempt is justified. A migration-only configured backend source may be used only while that compatibility path exists; normal future rendering uses the pinned provider profile directly.

A completion whose blank covers the entire spoken line has no learner-visible fragments. Its deterministic silence is encoded locally with zero character cost and no provider request. Different completion contracts retain distinct logical take records even when they reference that same SHA-addressed silent MP3. If every pending take is blank-only silence, `--execute --promote` can install it without an API credential; a positive budget argument is still required by the execution interface, but none is spent. This local path retains the existing silence receipt and cannot approve v4 speech.

## Replacing a rejected take

Never overwrite an installed asset. Increase that card's audio revision (or deliberately introduce a new profile), rebuild canonical and mobile lesson payloads, approve the replacement take, and bind it to the new asset ID. The old binding is superseded. Do not globally delete the old content-addressed MP3 when another approved binding uses the same exact bytes; any later garbage collection must first prove that the blob has no live approved reference.

A mobile release is blocked until the shared backend reports `environment=production`, branch `main`, the exact current `origin/main` commit, the exact candidate catalog SHA-256 after normalizing CRLF to LF and its declared asset count, `missing == 0`, `invalid == 0`, provider errors empty, and receipts matching the current profile and revisions. Regenerated mobile payloads must contain the same IDs as the backend. Do not publish a mobile client that requests `/api/audio/assets-v2/` before this backend gate passes.

If a dedicated Preview backend is introduced later, it reads the same immutable Cloudflare objects with paid TTS disabled; do not regenerate an existing catalog merely to populate a second environment.

Do not publish from a task branch. After inventory coverage is complete and the task is merged, use the protected Preview or Production GitHub Actions workflow from the exact `origin/main` head described in the release guardrails.

### Locating the existing operator credential path

Use the direct bounded offline credential workflow for new paid recordings. Hosted legacy learner routes are frozen redirects and no longer provide generation, including the renderer's old `--legacy-backend-base-url` migration path. Reuse approved repository takes and validated Cloudflare objects first. Never retrieve or print hosted credentials, restore paid learner routes, or regenerate audio merely to move storage.

The `assets-v2` route and `course-audio/elevenlabs-v2/` namespace version the immutable delivery protocol, not the generation model. They remain unchanged for v4.

### Authored natural delivery

An optional `delivery: quick|clear` on a `CourseAudioTurn` or mission cue selects a separate native v4 performance. `natural_delivery_text` records the exact native audio-tag direction in the provider request while learner-visible text remains unchanged. Immutable IDs, receipts and take matching include the direction; unmarked legacy assets are unchanged. The renderer rejects mixed-delivery jobs and non-v4 directed takes. No digital time-stretch or runtime rate change is permitted. Listen to both exact takes in sequence before promoting them; a direction is a request, not proof that the intended contrast was produced. See [ElevenLabs native audio-tag documentation](https://elevenlabs.io/docs/help-center/product/core-capabilities/text-to-speech/how-do-audio-tags-work-with-eleven-v3-and-v4).
