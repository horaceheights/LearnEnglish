# SpanGlish Product Roadmap

Last reviewed: 2026-10-05

This is the persistent source of truth for product priorities. When work is
completed, update this file in the same commit and move its Jira item to
Finalizado.

The Jira `SCRUM` backlog
(<https://learnspanglish.atlassian.net/jira/software/projects/SCRUM/boards/1/backlog>)
holds the working order: one item per open line here, grouped in epics by
priority tier, with a description, "done when" criteria, and blocking links.
When asked "what is next?", take the highest-ranked unblocked Jira item. New
work gets a line here first, then its Jira item. If the two disagree, this file
wins; correct the Jira item.

Statuses normally reflect checked-in implementation, automated guardrails, and
recorded QA. A phase may also close through explicit product acceptance when
the remaining manual coverage moves to ongoing regression work. Record that
decision without presenting an unperformed check as observed evidence.

## Product vision

SpanGlish will combine the strongest qualities of immersive, image-led
learning and highly engaging, adaptive practice, while adding capabilities
that existing language apps do not currently provide well.

The product should:

- Teach meaning directly through images, sound, context, and interaction
- Make practice feel playful without sacrificing instructional quality
- Adapt to each learner's vocabulary, grammar, listening, and pronunciation
- Give specific, actionable help instead of only marking answers wrong
- Support beginners with Spanish when necessary, then gradually remove it
- Use animation, audio, haptics, and visual coaching as teaching tools
- Preserve a clear path from beginner recognition to real conversation
- Eventually provide differentiated pronunciation and visual mouth coaching

Recent delivery: standard lessons now open with a section briefing and show another at every stage boundary, derived from the authored stage boundaries without changing any lesson content. Learn announces its automatic pacing with a visible countdown, Speak warns about the microphone before the permission dialog, the first full construction explains its new mechanic once, and placed Completa words travel into their slots. Mobile only; installed-device review of the pacing and the tile flight remains part of Preview testing. See `docs/qa/lesson-section-briefings-2026-09-09.md`. Since 2026-12-25 the squirrel speaks each briefing in the help language, with personal messages for English A1 Unit 1 as a pilot. Since 2026-12-26 that unit also reacts to the learner's answers and closes each lesson with a live coach; extending all three to other units and courses waits for the user's Preview test.

Recent delivery: the approved Lesson 1.1 Completa progression extends to 28 eligible final-section cards in Lessons 1.2–1.9. Earlier guided completion and out-of-range targets remain intact; installed-device review of the new long-word banks remains part of Preview testing. See `docs/qa/unit-1-completa-rollout.md`.

Deferred after MVP (user decision, 2026-10-19): remove Liam's avatar/conversation review from the app so it does not delay the MVP. Both clients' unit-menu and lesson-result entries are disabled. Preserve the local shoulders-up HTML prototype and Unit 1 POC for a separately approved later phase; no further avatar, conversation or premium-tier expansion belongs to the current MVP. The existing card tutor and ordinary course practice remain unchanged. Historical POC evidence: `docs/qa/liam-unit-1-review.md`; deferral verification: `docs/qa/liam-mvp-deferral.md`. Update 2026-12-01: the user asked for a successor, "Neo", a live lip-synced avatar for premium conversation practice. Only a local comparison of two face providers is approved (`docs/operations/neo-avatar-demo.md`); it is an evaluation, not a learner feature, and the deferral stands for the app. Update 2026-12-03: the user chose Simli at two conversations a week and approved a QA-only Preview pilot for English A1 Unit 1 (`docs/operations/neo-pilot.md`); learners in Production still see nothing.

## Engine-first strategy

Lesson 4.10 correction (2026-10-03): complete asking/telling-time exchanges replace isolated “o'clock” and routine-at-time practice. Whole hours, day periods and a.m./p.m. use locally prepared photographs without image-generation services. Later review and mission retrieval follow the revised scope. Installed-device review remains pending. See `docs/qa/lesson-4-10-time-exchanges-2026-10-03.md`.

Phone viewport correction (2026-09-17): shared portrait image grids size from the remaining safe-area height, including feedback; standard phone landscape uses a navigation/prompt rail beside the activity. Wide phones, phrase answers, constructions, ordinary pronunciation states, and rotation have native Yoga coverage enforced by release preflight. Contextual Help for portrait image banks uses the options sheet. Actual Android review remains pending. See `docs/qa/phone-viewport-fit-2026-09-17.md`.

Contextual-help correction (2026-09-17): partial and full Completa now explain the submitted word-order relationship through one shared web/mobile resolver. Wrong constructions wait for an explicit `Reintentar` button; listening help states the ear-training goal and the real replay control. A release-enforced generation guardrail covers every construction slot and reachable swap across the complete manifest-pinned course, rejecting unsupported teaching patterns. Installed-device review of the hints, Retry button and listening popup remains pending. See `docs/qa/contextual-help-2026-09-17.md`.

Current media correction: PR #155 rebinds 153 Use prompts to relevant sentence imagery, including four new GPT photorealistic replacements for inadequate composites. Existing Gemini images and original asset bytes remain preserved. The four new images have agent pixel review and receipt/hash tests; human and installed-device review remains pending. Known sentence/image contradictions now block Preview as well as Production. See `docs/qa/use-photoreal-repairs-2026-09-17.md` for scope, costs, and remaining review.

The complete manifest-pinned A1 curriculum is now authored and serves as the engine's
verification catalog. Do not begin another mass content expansion until the
reusable learning engine is robust; otherwise new content would multiply
inconsistent interactions, incomplete analytics, and future migration work.

The near-term product is therefore the engine itself:

1. Reliable lesson state and navigation
2. Reusable activity definitions
3. Shared animation, audio, haptic, and feedback behavior
4. Progress persistence and resuming
5. Mistake, mastery, and review data
6. Accessibility and device-responsive layouts
7. Offline/error behavior
8. Content validation and an efficient authoring workflow

### Content-scaling gate

Further mass content production begins only when:

- [ ] Existing lessons complete reliably across the supported device matrix
- [x] Core activities are represented by reusable schemas, not lesson-specific code
- [x] A new lesson can be assembled mostly from data and existing activity types
- [~] Progress, retries, and first-attempt scores persist locally across connectivity loss; help and mastery signals remain incomplete
- [~] Shared audio, image, animation, and feedback behavior is guarded; haptics remain incomplete
- [x] Interrupted lesson state resumes locally across tested lock, app-switch, force-close, ordinary-exit, and airplane-mode recovery paths
- [~] Backend/network failures retain the latest local checkpoint and pending completion; full queued analytics synchronization remains P6 work
- [~] Reduced-motion and responsive layout behavior exist; the accessibility/device matrix remains incomplete
- [x] Automated content validation catches broken cards and missing media
- [x] Regression and release checklists are repeatable

After this gate passes, the same engine can support rapid, large-scale course
creation without proportionally increasing engineering effort.

A1 rework (approved 2026-09-23) is the engine's proving path, not a mass
expansion. It happens in four phases:

1. The practice and pacing standards plus a ratcheted checker
   (`scripts/audit_content_practice.py`).
2. A data-driven engine that reproduces today's A1 exactly.
3. Release counts taken from the course plan instead of a fixed 70.
4. A1 rebuilt one unit per PR, Units 1 → 7, retiring each unit's legacy
   builder scripts.

Progress (2026-09-26): phases 1-3 are done. Units 1 and 2 are rebuilt (Unit 1 has
11 lessons, Unit 2 has 12), including the Unit 2 reuse pass: numbers and colors
practise known nouns, and 2.10 These and Those is new (#202-#211). Unit 3 is rebuilt
with 14 lessons: yes/no questions with *be*, ages 16-20, Canada and Spain, and
our/their/'s are new lessons, 3.12 adds mine/yours, and neutral narration alternates
two narrators (#214). Unit 4 is rebuilt with 12 lessons (the course has 79): 4.8 Do
You...? is new, and the overloaded Days and Time splits into 4.9 Days of the Week and
4.10 What Time Is It?. Unit 5 is rebuilt with 12 lessons (the course has 81): 5.3 Drinks
splits from food, 5.4 adds How many?, 5.5 adds Me too, and 5.10 Can I Have...? is new.
Unit 6 is rebuilt with 10 lessons: 6.3 Near and Far and 6.4 Left and Right each teach one
contrast on photo pairs, and 6.2 adds walk. Unit 7 is rebuilt with 10 lessons: 7.7 adds
Let's and OK., and feelings are practised on the Unit 1 family. Every A1 unit now runs on the engine.

A1+ and later levels wait until that path is proven.

## Status key

- `[ ]` Not started
- `[~]` In progress or partially implemented
- `[x]` Completed and verified
- `[R]` Research item

## Current baseline

- Android internal-preview build with EAS over-the-air updates
- Protected Preview and Production publication from the exact `main` commit, with release-integrity checks
- Visible app version and seven-character release commit in update surfaces
- Render-hosted backend with automatic deployment
- Unit-first course browser with progress states for the current and completed lessons
- Complete A1 curriculum: currently 81 lessons across seven content-sized units; standard and comprehensive-review lessons use Learn -> Recognize -> Listen -> Speak -> Use, while declared mission lessons use one continuous chaptered challenge
- Canonical YAML lessons plus an embedded mobile catalog bound to fail-closed release-integrity checks
- Shared automatic pronunciation flow with Azure scoring
- Local in-progress lesson resume with first-attempt state preserved
- Consolidated lesson header, shared 3:2 course imagery, and confirmed lesson exit
- Grammar answers animate toward sentence blanks and repeat the completed sentence
- Completion prompts synthesize only the visible prefix and suffix fragments, stitched around at least 550 ms of digital silence; the missing answer never enters prompt TTS
- In-app error boundary replaces unexplained blank screens
- Internal Engine QA hub can jump directly to every manifest-pinned lesson, stage/chapter, and card through a compact unit-first navigator that restores the last QA location
- Persistent QA checklist: [`../qa/engine-qa-checklist.md`](../qa/engine-qa-checklist.md)

---

## A2 course (English)

User request 2026-12-02: design A2 as the follow-up on the past tense and the
introduction of the future, then A2+ lesson by lesson. Design and rules:
[`../product/course-design-a2.md`](../product/course-design-a2.md). English first; the other
languages adapt the map afterwards.

- [x] Course design: spine approved 2026-12-02; all seven unit maps approved 2026-12-03 (114 lessons)
- [x] A2 pronunciation pass marks (kept at the A1 values) and the regular `-ed` / `-er` / `-est` rule, approved 2026-12-03
- [ ] Decide the photo timeline for the future (needed before Unit 4)
- [x] Show time on Learn cards: photo timeline for days, memory bubble for years (user design 2026-12-03); Unit 1.1–1.10 retrofitted with no new photo or audio
- [ ] Register the `a2` course and build Unit 1 (registered with 1.1–1.5; 1.6–1.10 added 2026-12-03; 1.11–1.14 added 2026-12-03; 1.15 review and 1.16 mission next)
- [ ] Units 2–7
- [ ] A2+ map, following A2 by lesson number

---

## Multilingual app — any language with any help language

User decision 2026-11-28: the app teaches English, Spanish, German and French,
each learnable with any of the other three as the help language. Onboarding
picks the language, the help language, minutes per day and days per week.
Goal, progress and price are per language. Design and rules:
[`../product/multilingual-architecture.md`](../product/multilingual-architecture.md).
Ranked after the open A1/A1+ phone tests unless the user re-ranks.

- [x] Phase 0: architecture document, guardrails, roadmap and Jira items
- [x] Phase 1: language foundations (target and help languages in the course registry, four-language app text, help text per language, mistake help per pair); no visible change
- [x] Phase 2: onboarding, learner languages in the profile, course home per target language, help-language switch in QA, tutor language parameters
- [~] Phase 3: daily goal per language (active minutes, non-blocking goal alert, weekly view)
- [~] Phase 4: per-course content download from the R2 bucket (plan approved 2026-11-29: `docs/planning/multilingual-phase-4-plan.md`; Wi-Fi only, first unit bundled)
- [~] Phase 5: fill pairs one at a time, starting with German for Spanish speakers, each with a native check (plan: `docs/planning/multilingual-phase-5-plan.md`; translation pipeline + German Units 1–7 Spanish draft 2026-11-30, awaiting native check)
- [ ] Phase 6: French course `fr-a1`
- [~] Practice reminders, ahead of phase 7 (user decision 2026-12-23; plan: `docs/planning/practice-reminders-plan.md`; built for app version 1.10.0, in Preview; the phone test showed late delivery)
- [~] Practice reminders sent from the server, so they arrive with the app closed (approved 2026-12-30; plan: `docs/planning/server-reminders-plan.md`; server part built with sending off; app 1.11.0 built, awaiting its Android build and phone test)
- [ ] Phase 7: one native build with per-language payments (rebrand to Neoglot done 2026-11-29; the phone shows the new app name from this build)

---

## P0 — Reliability and complete-course verification

Nothing moves ahead of a serious defect that prevents lesson completion,
corrupts progress, or produces unreliable learning feedback.

P0 closed by explicit product acceptance on 2026-10-05. Current coverage is
sufficient to move forward. Any missed crash, lost-progress path, or unreliable
feedback remains a P0-severity regression and is fixed when found rather than
keeping this phase open indefinitely.

- [x] Accept the current physical Android coverage across the lesson catalog for P0; continue card-by-card checks as regression coverage
- [x] Accept the current internal Engine QA hub coverage for P0; retain [`../qa/engine-qa-checklist.md`](../qa/engine-qa-checklist.md) for regression work
- [x] Accept the current correct, incorrect, retry, help, audio, and completion-path coverage for P0
- [x] Accept the current leaving-during-playback, recording, grading, and animation coverage for P0
- [x] Accept the tested screen-lock, app-switch, ordinary-exit, force-close, and airplane-mode checkpoint recovery coverage for P0; keep calls and backend cold starts in ongoing regression coverage
- [x] Accept the current small, medium, and large Android landscape coverage for P0; continue the device matrix as regression coverage
- [x] Add production crash reporting and structured diagnostics
- [x] Show an in-app error screen instead of an unexplained blank screen
- [x] Persist and restore the active card, scoring state, and pending completion locally across ordinary and airplane-mode interruption
- [x] Silently cache every immutable audio clip for a started lesson and continue offline without blocking; accept the pronunciation-only local listen-back fallback for P0 and keep device edge cases in ongoing regression coverage
- [x] Create a repeatable pre-release checklist
- [x] Remove the temporary standalone pronunciation test lesson and keep pronunciation inside each lesson's Speak stage
- [x] Enforce the complete manifest-pinned catalog, course fingerprint, release identity, and exact protected-main authority before publication

### P0 exit criteria

- [x] Every current lesson completes without a known crash
- [x] Interruptions do not unexpectedly lose completed work
- [x] Every runtime failure identifies app version, lesson, card, and operation

---

## P1 — Guided conversation and learning foundation

Learner accounts and reliable cross-device progress are the active P1 focus
(user decision, 2026-10-05). SCRUM-5 and SCRUM-51 are the first two backlog
items and are in progress. Clerk's free plan is the approved identity provider.
Conversation foundation follows these account and synchronization tasks.

### Conversation foundation

- [ ] Add short, curriculum-bounded conversational response activities using already-learned vocabulary
- [ ] Reuse the shared lesson audio, pronunciation, retry, progress, interruption, and offline contracts rather than creating a second player
- [ ] Begin with guided exchanges; adaptive open-ended AI conversation remains P8 work

### Accounts and progress

- [~] Implement production authentication and account recovery
- [~] Synchronize learner profile and session data
- [x] Save lesson completion and first-attempt scores
- [x] Resume unfinished lessons from local state after force-close, screen lock, app switching, ordinary exit, and airplane-mode interruption
- [~] Show cleared lessons and current-unit progress; add a clear total-course progress summary using the manifest-pinned denominator
- [~] Store attempt history and session timestamps; expose learner-facing learning-time history

Account implementation: Clerk web and Expo sign-in, verified backend identity,
account-bound profiles, recoverable result/checkpoint queues, revision conflicts,
reset generations and provider/account deletion are implemented. Local Google
sign-in reaches the complete course. Hosted configuration, installed native
Preview sign-in/recovery and the two-device/offline matrix remain release gates;
see [account QA](../qa/learner-accounts-sync.md).

### Learner controls

- [ ] Add slow, normal, and repeat voice controls
- [ ] Add sound and haptic settings
- [ ] Add text-size and accessibility settings
- [ ] Add English/Spanish instruction preferences
- [ ] Add controls for saving or deleting personal recordings

### Content architecture

- [x] Finalize the permanent Course → Unit → Lesson → Stage/Chapter → Card hierarchy, stable IDs, and progression-versus-mastery meanings
- [x] Make lesson content data-driven and reusable through canonical YAML and shared schemas
- [x] Validate lesson structure, answers, translations, media, and embedded snapshots automatically before deployment
- [x] Keep QA on the production lesson catalog while isolating QA sessions and analytics
- [x] Implement the complete manifest-pinned A1 dependency chain, currently 81 lessons across seven content-sized units
- [x] Encode intentional curriculum growth through however many forward-building lessons a unit needs, followed by one fresh-scenario comprehensive review and one distinct applied mission
- [~] Complete the approved Unit 1 restructuring with learner review checkpoints: Lessons 1.1-1.9 build forward, Lesson 1.10 is the fresh comprehensive review, and Lesson 1.11 is the 22-beat `¡Todos a la celebración!` adventure covering all 46 Unit 1 targets
- [x] Present the seven-unit hierarchy without flattening the complete lesson catalog into the initial menu

---

## P2 — Reusable interactive activity engine

Build each interaction once, then create future lessons mostly through content.

- [x] Image-to-word and sentence-to-image selection
- [x] Listen-and-select
- [x] Fill-in-the-blank selection
- [x] Animate a correct grammar word toward the sentence blank
- [ ] General drag-and-drop sentence building
- [ ] Reorder scrambled words
- [ ] Match related items
- [ ] Sort words, people, actions, and objects into categories
- [ ] Memory-card matching
- [ ] Tap words in the correct order
- [ ] Find the incorrect word
- [ ] Singular/plural pairing
- [ ] Timed listening challenges
- [x] Replace the rejected Lesson 1.10 family-album and film-studio shells with the continuous `¡Todos a la celebración!` find/connect/action/correct/Who adventure; retain metadata-driven 22-beat progress and add accessible hotspot, relationship-link, action-trace, false-clue-repair, and speaking interactions without making a repeated tile board the mission shell
- [~] Add measured responsive tile layout with drag clamping, tap alternatives, visible recovery controls, and automated minimum-target checks; keyboard, screen-reader movement, and the complete phone/tablet/web physical viewport matrix still require verification
- [x] Produce and review the versioned ElevenLabs opening, confirmation, act-transition, correction, and finale cues for `¡Todos a la celebración!`; ship static assets only and preserve visible equivalents
- [x] Pronunciation activities
- [x] Announce every section change with a derived briefing carrying the finished section's summary and the next section's task, plus a visible countdown on automatic cards and a one-time explanation of the first full construction
- [x] Animate a placed construction word from the bank into its slot without delaying validation
- [~] Shared animation, sound, help, scoring, analytics, and offline contracts; haptics remain unimplemented

### P2 exit criteria

A lesson using existing activity types should require little or no new
application code.

---

## Optional end-of-lesson dictation

User decision 2026-12-03: after every lesson, an optional dictation on paper read by
the camera. Rules: [guardrails](../product/project-guardrails.md#optional-end-of-lesson-dictation--approved-2026-12-03);
operations: [`../operations/lesson-dictation.md`](../operations/lesson-dictation.md).

- [x] Offer, three-line session, profile switch and server grading (OpenRouter `google/gemini-3.8-flash`; 2.5 Flash was retired)
- [ ] New native Preview build with the camera, then the user's phone test (OTA alone never shows it)
- [ ] Production only after that phone test

---

## P3 — Learning intelligence and adaptive review

- [ ] Track mastery per vocabulary item
- [ ] Track mastery per grammar concept
- [ ] Track reading and listening separately
- [ ] Track pronunciation by word and reliable phoneme data
- [ ] Track recurring confusion pairs such as `is/are` and `he/she`
- [ ] Track response speed, retries, and help usage
- [ ] Create a personal review queue
- [ ] Add spaced repetition
- [ ] Reduce repetition for mastered material
- [ ] Increase support after repeated difficulty
- [ ] Gradually remove support as mastery grows
- [ ] Recommend the next best lesson
- [ ] Generate a short personalized warm-up

---

## P4 — Motivation and emotional design

- [ ] Daily and weekly learning goals
- [ ] Forgiving learning streaks
- [ ] XP, levels, stars, and achievements
- [ ] Vocabulary and pronunciation mastery milestones
- [ ] Personal-best celebrations
- [ ] Progress maps
- [~] Optional reminders and weekly summaries (practice reminders built 2026-12-23, see the multilingual plan above; weekly summaries not started)
- [ ] Confetti and richer animation for meaningful milestones
- [ ] Haptics synchronized with success/error feedback
- [ ] Celebrate mastery of a previously difficult word
- [ ] Keep reward presentation appropriate for both adults and children

---

## P5 — Pronunciation 2.0

- [x] Automatic model → cue → record → grade → retry/pass flow
- [x] Microphone/listening animation
- [ ] Drive the visualizer directly from actual microphone volume
- [ ] Highlight words in sync with model playback
- [ ] Tap an individual word to hear it
- [ ] Offer slow and normal-speed playback
- [x] Display syllable breakdown and live recognized-syllable progress
- [x] Identify the weakest word
- [ ] Show phoneme feedback only when confidence is sufficient
- [ ] Replay the learner's recording
- [ ] Compare model and learner recordings
- [ ] Show improvement across attempts
- [ ] Keep a personal difficult-word list
- [ ] Trigger focused practice after repeated difficulty
- [~] Convert scores into specific, supportive coaching

---

## P6 — Offline use and performance

- [x] Bundle canonical A1 still images and silently cache all immutable audio for a started lesson while connected
- [ ] Download complete lesson or unit packs
- [~] Complete eligible non-pronunciation cards seamlessly offline after lesson data is available; physical-device verification of the whole-lesson cache remains
- [~] Queue lesson checkpoints and pending completion locally; attempt analytics still need a durable queue
- [~] Retry missing lesson-session and completion synchronization when connectivity returns; general analytics synchronization remains
- [~] Fall back to local pronunciation recording and learner listen-back without a grade after one Speak-only warning; physical-device verification remains
- [ ] Reduce app and EAS update sizes
- [~] Standardize course imagery on contract-bound WebP assets; complete hash-bound human semantic approval and continue size and delivery optimization
- [ ] Remove ordinary lesson-navigation dependence on Render availability
- [ ] Move production backend to an appropriate always-on plan when justified

---

## P7 — Teacher and parent capabilities

- [ ] Teacher/parent accounts and learner invitations
- [ ] Assign lessons and review sets
- [ ] Weekly progress summaries
- [ ] Difficult-vocabulary reports
- [ ] Grammar and pronunciation mastery reports
- [ ] Time-on-task reporting
- [ ] Classroom/family groups
- [ ] Exportable progress summaries
- [ ] Notify adults about meaningful patterns, not every mistake

---

## P8 — AI conversation practice

- [ ] Controlled conversations using already-learned vocabulary
- [ ] Role-play for school, work, shopping, restaurants, health, and travel
- [ ] Adjustable speaking speed and Spanish hints
- [ ] Conversation transcripts and post-session corrections
- [ ] Explicit speaking goals tied to lesson concepts
- [ ] Responses matched to learner level and confidence
- [ ] Safe recovery when the learner does not understand
- [ ] Pronunciation coaching within conversations
- [ ] Optional animated-avatar conversations (2026-12-01: "Neo", a live lip-synced face, is under local evaluation; see `docs/operations/neo-avatar-demo.md`; 2026-12-03: QA-only Preview pilot, `docs/operations/neo-pilot.md`) 2026-12-06: the pilot covers Unit 1 of every language course with the demo's photo call (ElevenLabs voice, own face, name greeting). 2026-12-31: every unit of every course.

### P8 dependency

Conversation behavior must use learner history, current curriculum scope, and
mastery data. It should not be an unconstrained general chatbot.

---

## P9 — Visual mouth coach research

Offer this only after repeated, evidence-based difficulty with a supported
sound or word.

- [R] Select 5–10 words/sounds for a limited experiment
- [R] Validate coaching guidance with an ESL pronunciation expert or SLP
- [ ] Ask permission before activating the camera
- [ ] Capture a short mouth-focused clip
- [ ] Extract lip, jaw, mouth-opening, timing, and head-position landmarks
- [ ] Prefer on-device landmark extraction
- [ ] Combine visual landmarks with acoustic pronunciation results
- [ ] Use an animated face and internal-mouth diagram for correction
- [ ] Provide slow-motion demonstrations and another guided attempt
- [ ] Measure whether visual coaching improves later attempts

### Important limitation

Camera video can estimate visible lip and jaw movement but usually cannot
observe internal tongue placement, airflow, velum position, or vocal-cord
behavior. A word such as American English `girl` depends heavily on an
R-colored vowel and internal tongue shape. The coach must combine acoustic
analysis, visible landmarks, phoneme-specific teaching rules, and an animated
internal-mouth model rather than claiming the camera alone can diagnose it.

### Privacy requirements

- Explicit opt-in permission and a clear explanation
- No facial identity recognition
- No model-training reuse without separate consent
- Automatic deletion by default
- Encryption in transit and at rest
- Prefer landmarks over retaining raw face video
- Parent/guardian protections where legally required

---

## Recommended immediate sequence

1. Complete Clerk learner accounts and account recovery (SCRUM-5).
2. Verify durable profile, lesson-result and interrupted-run synchronization across devices (SCRUM-51); full queued analytics remains P6 work.
3. Begin curriculum-bounded conversational responses through the shared lesson engine and verify turn-taking, audio, pronunciation, retries and offline behavior.
4. Build reusable drag-and-drop sentence construction.
5. Add tap-any-word audio.
6. Add actual microphone-volume visualization.
7. Begin vocabulary and grammar mastery tracking from stable evidence; legacy results remain unknown.

## Product rule

Build reusable systems rather than isolated effects:

- Motion effects belong to a shared interaction engine.
- Mistakes feed the mastery and review engine.
- Pronunciation history determines when focused coaching is offered.
- The future mouth coach is triggered by evidence, not shown indiscriminately.
- Rewards celebrate measurable learning rather than taps alone.
