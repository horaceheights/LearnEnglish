# New Content Engine — Agent Guide

Use this guide whenever creating or substantially revising lessons or units. The goal is a repeatable process that produces coherent, effective learning content through a shared engine.

**Status:** this is the creation contract. Shared playback, schemas, media tools, validators, and exports exist; a unified, unit-agnostic authoring engine is still incomplete. This document does not make that implementation complete.

**Scope:** follow the user's explicit task boundaries. Analysis or documentation work does not authorize implementation, paid generation, commits, PRs, or publication. Apply existing authorization without requesting it again.

**Per-card copy correction (2026-10-26):** new delivery packages use the shared activity instructions without an added Spanish scenario paragraph. `context_es` is rejected on every card, including review and mission cards; shortening the text does not satisfy removal. Preserve exact reviewed translations, optional help and the established mission kickoff/completion surfaces. Verify all stages in both canonical content and embedded mobile output.

**Written choice translations (user decision 2026-11-18):** every written choice in Reconoce and Escucha carries its item's or pool entry's authored `es` as `spanish_translation`, which the translate icon inside that answer shows on demand. A brief entry offered as such a choice must have a real Spanish translation, never a note; the author step fails without it.

## 1. Keep the engine separate from the curriculum

| Layer | Responsibility |
|---|---|
| Shared engine | Supported activities, sequencing, feedback, media/audio integration, validation, and export. |
| Curriculum configuration | Level, prerequisites, progression, unit structure, teaching rules, and coverage requirements. |
| Unit content | Learning outcomes, vocabulary, scenes, story, prompts, answers, and asset bindings. |

**For supported activities, a new unit must require content/configuration changes, not a new unit-specific program or application exception.** Unit identifiers may identify data; they must not select bespoke learning behavior. A genuinely new mechanic needs explicit approval and one reusable implementation.

Reusing mechanics does not mean copying lessons: each unit needs its own communicative purpose, meaningful progression, and appropriate story. Future levels and unit sizes belong in configuration. In current A1, unit size follows content (approved 2026-09-23): a unit has as many forward-building lessons as it needs, followed by one review and one mission. The release manifest (`mobile/release-integrity.json`) pins each unit's approved lesson count; a rebuilt unit updates it in a deliberate curriculum release.

## 2. Read the governing sources

| Source | What it governs |
|---|---|
| [A1 course design](course-design-a1.md) | Starting input for the current course: audience, outcomes, unit/lesson sequence, vocabulary, grammar/functions, prerequisites, and learning progression. |
| [Project guardrails](project-guardrails.md) | Approved behavior, preservation rules, interaction standards, and verification. |
| [Product roadmap](../planning/roadmap.md) | Product priorities, implementation dependencies, and the content-scaling gate. |
| [Lesson schemas](../../backend/app/schemas.py) | Supported canonical fields and structural constraints. |
| [Canonical lessons](../../backend/lessons/) | Current content consumed by the product. Inspect comparable approved lessons before authoring. |
| [Answer-choice review](../qa/answer-choice-review.md), [audio contract](../operations/persistent-course-audio.md), [Engine QA](../qa/engine-qa-checklist.md) | Detailed content, asset, and learner-experience checks. |

Identify the actual authoring source for every affected lesson and distinguish it from generated output. The older [course canvas](a1-course-canvas.json) and its generator cannot safely reproduce all newer canonical lessons. Preserve the generator's overwrite guard; reconcile conflicts before regeneration. Never regenerate from an older source merely because a document calls it authoritative. Surface conflicting standards and follow the latest explicit user decision.

## 3. Derive the content brief from the course-design documents

Start with the applicable course-design documents. For the current A1 work, use [A1 course design](course-design-a1.md) and its relevant unit/lesson requirements. Use the requested unit or lesson; when asked to create the next content, follow the documented course sequence and prerequisites within the authorized scope. Derive the brief from those curriculum requirements and approved standards. Record the source sections so each content package is traceable to its course design. The roadmap continues to govern product priorities and the content-scaling gate.

A1+ follows A1 lesson by lesson (user decision, 2026-11-09): A1+ X.Y takes A1 X.Y's topic, people and words one grammar step further. Its course standards name `follows_course: "a1"`, and every A1+ brief declares `"follows": {"course": "a1", "lesson": "X.Y"}` with its own number; the authoring engine refuses a brief that does not. Do not ask the user which A1 lesson to follow up.

The user does not need to supply a separate content brief. ElevenLabs v4 is the standing default for new course recordings (2026-10-08); preserve healthy existing takes and their original provenance, and GPT's built-in image generator is the standing default for new images and edits (2026-10-08), unless the user explicitly selects another tool. Do not ask again. Preserve the established voices, bounded offline audio workflow, healthy existing pictures and immutable image sources. Record the selected providers separately from curriculum and activity data. Every new English lesson also adds its id and its new words, with their Spanish, to `scripts/word_audio.json` and runs `scripts/build_word_audio.py`, so each word can be tapped and heard. The older Gemini still renderer is used only when the user explicitly selects it.

Populate the following working inputs yourself from the course-design documents and supporting standards:

| Derived input | What the agent must establish |
|---|---|
| Audience and outcome | Level, learner/support language, and what the learner should be able to do afterward. |
| Language boundary | New vocabulary and grammar/functions; already taught language; prerequisites, including supporting words. |
| Progression | Lesson sequence, standard/review/mission roles, later retrieval, and evidence of learning. |
| Experience | Story or practical goal, supported activities, meaningful variation, and difficulty. |
| Content identity | Target unit/lesson/card identities, authoring source, revision strategy, and existing content to preserve. |
| Assets and scope | Selected audio/image tools, reusable media, required new assets, approved voice profiles, existing generation authorization and limits, requested outputs, and review responsibility. |

Resolve routine authoring details within those sources and record necessary assumptions. If a required curriculum decision or prerequisite is missing, identify the specific gap and continue independent work; do not invent an approved curriculum change or turn the brief into an intake questionnaire. These are planning requirements, not new schema fields. Serialize only fields supported by the current schemas and consumers.

## 4. Follow one creation process

### A. Plan the learning before the cards

Create a compact coverage map: **target → first teaching → guided practice → assessment → later retrieval**. Count evidence from what learners must understand or produce successfully, not vocabulary metadata or distractors.

For each exchange or scene-driven activity, add a turn-by-turn storyboard before cards or media are generated. Record the exact English line and voice, speaker and listener, setting and time, people and props, what is being requested or offered, where each object is before and after the turn, and the image/audio visible before the learner chooses. Mark whether a response image must load after the initiating line and before choices unlock, the correct response audio, and the scene after success. A new encounter, time of day, or opposite answer needs an explicit transition; one picture cannot stand in for a request, handover and thanks when the object state determines meaning. Map the storyboard to all relevant stages and the review/mission successful path, so the learner practices the intended function rather than merely seeing its words in metadata or a wrong option.

Plan within the approved practice and pacing standards (2026-09-23). The thresholds are per-course configuration in [content standards](content-standards.json):

| Standard | A1 value |
|---|---|
| Standard lesson length | 40–42 cards; reviews 48–54; separately approved lesson allocations are pinned in `approved_lesson_card_limits` |
| New items per lesson | at most 8; split large sets across lessons |
| Practice per new item | at least 5 exposures across 4 stages, including Listen or Speak |
| Later reuse | the successful path of at least 2 later lessons (final unit exempt) |
| Language boundary | no word on any card, including distractors, before it is declared |

An explicitly approved allocation can override the default card range through `approved_lesson_card_limits` and the new-item budget through `approved_lesson_new_item_limits`. Both are course configuration keyed by stable lesson identity and record the approval date and coverage reason. They do not waive exposures, stage variety, prior language, or review. The approved Unit 7 proposal of 2026-10-19 uses this mechanism.

An exact `learn_context_groups` model may include a `turns` array of ordered English strings when one Learn card models a question and answer. The joined turns must equal the model text and match the card's actual audio turns. An exchange has exactly two lines, question then reply. This uses the established per-speaker playback; it adds no unit-specific behavior or permission for arbitrary known-language Learn cards.

For current A1, preserve the standard `Learn → Recognize → Listen → Speak → Use` progression and its continuous concept/story order. However many forward-building lessons the unit needs build richer uses of language; the penultimate lesson retrieves the required coverage through fresh material; the final lesson resolves one coherent mission. Follow the linked curriculum and [unit parity contracts](a1-unit-parity-contracts.json) for exact requirements. Do not inflate card counts with repetition or assess untaught language.

These numeric thresholds, Spanish support-language behavior, five-stage allocation and parity contracts are A1 settings. For another level, derive its approved prerequisites, pacing, stage structure and support-language rules from that level's course design and configuration; carry forward the evidence, continuity and review method without copying A1's counts or Unit 5's scenes.

A1+ settings were approved on 2026-10-27: the `a1-plus` block of [content standards](content-standards.json) and the "A1+ lesson standards" section of the [project guardrails](project-guardrails.md). They keep A1's lesson format and add stage-balance, Recognize-direction, option-size, photo-listening, Learn-shape, Speak and reply-selection checks, which `scripts/audit_content_practice.py --course a1-plus` reports. A1+ Learn models may also use a `contrast` context group: one card with exactly two statements that differ only in the declared new form (`I leave home at eight.` / `Luis leaves home at eight.`). A lesson whose goal is a decision practises it with reply-selection cards (`reply_image_timing: after-prompt`), not with the mission `conversation-decision` activity.

### B. Compose through supported activities

When exact conversational order matters, a brief may name unique item `id`s and provide `stage_sequences`, mapping each stage to its ordered item IDs. The engine retains that sequence instead of selecting or sorting by exposure counts. Audio-only question discrimination belongs in Listen. Reconoce rejects `choice_input: "audio"`: author an unambiguous image/text match instead. Use the established Lesson 1.1 template: one written target phrase selects an image; the reverse card uses a photo and written choices under the shared Spanish instruction. Do not invent a combined question/answer prompt for a drift correction. Pronounce the visible phrase and narrate the reverse answer only after correct selection; never use a bare generic question to distinguish equally plausible pictures. `learn_context_pairs` in lesson authoring metadata bind adjacent question/answer Learn slides to a declared new target and exact lines; the shared practice audit checks that the surrounding language, including the answer, was taught earlier. This supports new question patterns without weakening ordinary vocabulary introductions.

A reply item may supply `listening_turns` with the same text/speaker/image shape as `turns`. The final turn begins with the exact reply and may expand it using already-taught words. Listen plays that full context; answer options remain the short reply. Recognize still asks the item's `question` before selecting the pictured response. This avoids repeated context-free Yes/No listening cards and avoids making an entire dialogue the answer option. Without `listening_turns`, Listen still never plays a short reply (`Yes, …`, `No, …`, `Sorry, …`) alone (user decisions 2026-12-01 and 2026-12-03): the engine plays the item's `question` in the `question_speaker` voice and then the reply, and refuses the brief if the question or either voice is missing. Explicit Use sequences can include a complete two-word sentence such as `I sleep.` in the full-construction half.

Use existing schemas and shared authoring patterns. Author unambiguous answers, coherent distractors, contextual help, and feedback that explains the actual mistake. Avoid answer leakage before assessment. Treat images, audio, and all answer options as teaching content subject to the same language boundary.

Reuse known object names and meaningful attributes while practising a new relationship: `Where is the blue book? The blue book is in the bag.` Do not replace the target nouns with repeated, unanchored `it` across a lesson. Questions, answers, distractors, audio and constructions keep the intended object explicit; pronouns remain appropriate for deliberate pronoun practice or a clear conversational antecedent. A declared new question frame may embed an already-taught object under the narrow `learn_question_frames` course setting; this does not make that object new vocabulary or permit an unrelated repeated statement on Learn.

**AI tutor is inherited shared behavior (approved 2026-10-12).** Every new standard lesson, review and mission uses the floating tutor, concise Spanish hints/follow-ups and the approved Sulafat bilingual voice automatically. Do not generate a separate tutor script, duplicate answers into prompts, add a lesson allowlist, or regenerate course recordings. The existing lesson goal, level, vocabulary, grammar/prerequisite metadata, revision, stable slide IDs, canonical options and mission cue/target bindings supply its context. Before submission, hide assessment answers and media filenames; after submission, explain only the actual attempt. A mission's current authored clue index survives shuffled order and tutor interruptions. New activity types need a shared safe context policy before installation.

The installer runs `backend/app/tutor_context.py` against every composed lesson **before any file is written**, in addition to normal whole-course validation. `scripts/validate_lesson_cards.py` applies the same contract to the complete catalog. Runtime validation still authenticates the account and checks canonical ID/revision/card/attempt; authoring never makes a paid tutor call. New content also inherits coordinated text/voice reveal, animated preparation, recoverable speech errors and account-refresh-safe requests; do not add per-lesson timing or voice code. The full tutor standard lives in [project guardrails](project-guardrails.md#optional-lesson-ai-tutor--course-wide-shared-behavior-approved-2026-10-12).

Declare mission behavior through supported metadata, never a lesson-ID condition. If an activity or teaching explanation lacks shared support, identify the engine gap. Within an authorized implementation task, solve it once in the shared layer; otherwise return the blocked portion and continue independent work. Do not hide the gap inside another unit-specific builder.

Use `mission_game.cue_order: authored` when a scene's cues form a conversation, sequential directions or successive stops. Independent search clues keep the default shuffle. Record the reason in the storyboard and retain exactly one cue per visible target. The same authoring layer composes standard and review lessons using their configured card limits; an empty new-vocabulary list selects the review allocation, with known models serving the review's Learn stage.

For a two-person conversation, declare `scene_scope: two-person-dialogue`. It requires two person targets, two exact turns with distinct speaking roles, and authored cue order. Other visual searches retain at least four candidates. Inspect normalized target geometry and the rendered 48dp markers independently. Exact scene facts in `a1-visual-facts.json` bind inspected referents to image checksums for ambiguity checks; they do not grant human semantic approval.

Do not author per-card `context_es` in any stage, review or mission. The activity must work through the shared instruction, English content and visible evidence. Ordinary Listen uses its current English recording without required memory of another card. A question/proposal bank must contain exactly one heard alternative; use the separately approved mission decision activity for conversational decisions within a coherent English story. Direct comprehension of explicit English facts, temporal relationships and spoken questions remains supported. The shared compiler and installed-content validation enforce these limits. Review incorrect-answer feedback against the recording too.

A mission may declare `completion_scene: {image_url, context_es}` for an unscored outcome after its final successful cue, such as arriving by the given route or taking an agreed photo. It has no targets, cue audio or answer choices. Both clients show the outcome and a Continue control before submitting the completed card. Voice gates cannot add this field. Review its media and caption separately from the preceding assessed scene; do not invent a scored cue to explain a missing story transition.

For an approved communication-repair contrast, an exact audio turn or mission cue may declare `delivery: quick` or `delivery: clear`. The shared renderer uses a native ElevenLabs v4 direction with the established voice settings and unchanged learner transcript. Delivery participates in the immutable take identity and receipt. Generate and listen to both exact recordings before binding them; a tag or duration check cannot prove the contrast sounds natural. Never simulate the contrast by changing learner playback rate or stretching MP3 bytes.


Exact `learn_context_groups` support approved sequence-marker models and coupled question/action/reply introductions. Each binding declares adjacent slide IDs, exact lines, a sequence/exchange kind and the new targets it actually models. The shared audit rejects stale bindings, unknown context, overlap and targets without a model. This is not a vocabulary-introduction exemption.

The 2026-10-08 verb standard requires contextual subject–verb introductions instead of isolated verbs, action labels or infinitives. Use exact context groups with already-taught support words; concrete nouns may still stand alone, and intentional commands retain their implicit subject. Preserve adjacent conversational turns. For a Recognize reply whose picture supplies needed evidence, use `reply_image_timing: after-prompt` with one initiating `audio_text` and one `answer_audio_turns` entry: the initiating audio finishes, the distinct response picture loads, then choices unlock. The response voice still plays only after a correct answer. Listen uses its existing ordered `audio_turns`; mission voice gates use their existing question and response views. Service encounters retain the same cast and goods from request through handover and thanks, and opposite replies use separate customers. Unit 5's approved meal recap similarly binds breakfast as support before lunch and dinner. Apply the standard to existing units when revising them, without lesson-ID behavior branches.

Before accepting a choice, inspect the learner-visible state at the moment choices unlock. The initiating and response pictures must make their respective speech acts and speaker identities clear; gaze, pointing, object ownership and the final phone crop must support the answer. Do not reveal a needed response picture only after the correct choice, reuse an unchanged generic scene for materially different turns, or infer a generic social reply from several equally plausible people. Preserve wrong-answer and replay behavior for timed image sequences. An existing coherent question/answer card can stay intact; the storyboard decides where a distinct view is needed.

### C. Prepare and review media/audio

Reuse approved assets where pedagogically appropriate. Preserve protected originals and provenance. Plan generation before spending; stay within existing authorization and bounded costs. Keep exact asset identities, revisions, hashes, and provider receipts.

When a lesson's photos are installed, register each one in `mobile/src/photoSpeakers.json` for the speaker bubble: its SHA-256, how many people it shows, the person whose own line it was made for (`owner`), and, for each pictured person who says a line with this photo (a cast member by name, anyone else as `male-character` or `female-character`; also one who is alone in the photo), the crown point (`x`, `y`), the box around the whole head and hair (`head`) the boxes around every other head in the photo (`avoid`), and the empty side of the head where the bubble sits (`side`: `left` or `right`, or `above` only when both sides hold something the card is about) with the height of its centre there (`cy`) on the complete 3:2 photo, measured from the image and not from the prompt. A photo of one person who talks names that person as its `owner`; a photo that is only described by its lines has no `owner` and no place for the describing voice. When a line that a pictured person says is recorded by a teacher voice (as in every German, Spanish, French, Italian and Portuguese lesson), add the exact line under that photo and person in `mobile/src/photoTalkers.json`, in each language that uses the photo; a line that only describes the photo is not listed. Give a man's line to a man's voice and a woman's line to a woman's, copying the speaker of the English twin; `mobile/tests/pictured-voices.test.cjs` fails otherwise. Remove or update the entry when the line changes. Add the lesson to `REGISTERED_LESSONS` in `mobile/tests/speaker-bubble.test.cjs`, and check the bubbles on the review sheet at phone size, including the 4:5 grid crop: no bubble may touch a head or hair, a raised arm, or the thing the card is about.

When a Learn line or a mission clue tells someone not to do something (*Don't …*, *No* + subjunctive), register its photo in `mobile/src/photoProhibitions.json` for the prohibit sign: its SHA-256 and the sign's centre and radius over the forbidden action (`line` for a Learn photo, the target id for a mission scene), never over a face. `mobile/tests/prohibit-sign.test.cjs` fails until every rule line has its sign.

Inspect the actual image and final crop against the intended meaning. Check the heard audio, transcript, speaker, timing, and lesson binding. First-person journey steps retain a visible, consistent protagonist and that person's voice, including the final arrival; check the same clothes, belongings and destination architecture through adjacent scenes. An empty place photo cannot establish who says `I am at ...`. Distinguish genuine object narration and route maps from these character scenes. Semantic evidence must come from inspecting the asset, not copying the intended answer. Agent inspection must never be recorded as human approval. Learner playback uses prepared immutable audio, not paid generation at runtime.

Audition the exact final recording in its card at learner playback speed before binding it, with extra attention to short words, initial consonants, unnatural elongation and voice identity. Regenerate faulty pronunciation and checksum-pin the accepted take; a model version or provider preview is not acceptance. For scene media, inspect each distinct request, offer, handover, receipt, response and time-of-day state on the rendered phone card, including gaze, pointing, goods and the crop that learners actually see.

### D. Compile and export safely

Preflight the complete affected output before installing it. Preserve the permanent `Course -> Unit -> Lesson -> Stage/Chapter -> Card` hierarchy: keep the manifest `courseId`, `unit_id`, and `Lesson.id` stable; give every card a lesson-unique nonblank `slide_id`; and treat a card index as order, never identity. Every lesson has a positive `content_revision`, which must increase when changed learner-visible content, order, or behavior could otherwise reconnect saved progress or results to a different card. Keep source, canonical content, assets, and generated client exports synchronized.

Compilation/export from identical accepted inputs must be repeatable without regenerating assets or making paid calls. Review the resulting changes for unrelated lesson or asset modifications. Preserve the complete catalog: a scoped lesson export must not accidentally replace the global course index with a subset.

### E. Validate the finished learning experience

- Run `python scripts/validate_lesson_cards.py` and the applicable backend lesson-structure checks. Its default semantic-review policy is Production-strict; use the Preview policy only within the protected internal Preview process.
- Run `python scripts/audit_content_practice.py` for the practice and pacing report and `--check` for the ratchet. A rebuilt lesson must leave no findings; remove its fixed entries from `content-practice-baseline.json` with `--write-baseline`, and never add entries to hide a new finding.
- For A1 parity work, run `python scripts/audit_a1_unit_parity.py --check`. Keep incomplete rollout findings explicit; do not lower requirements to obtain a pass.
- Apply the linked answer-choice, media, audio, and [guardrail verification requirements](project-guardrails.md#10-authoring-and-verification), plus mobile verification when its exports change.
- Inspect the complete learner journey on web and mobile, in normal entry and Engine QA: meaning, listening, speaking, wrong answers, help, recovery, progress, and completion. Include real phone layouts, orientation changes, and enlarged text where relevant.
- Walk every story transition on both clients with the storyboard beside the rendered card. Check what is visible before the choice, after a wrong choice, after a correct choice and on replay; confirm that each review and mission function appears on the successful path where those roles exist. Check that declared new words and complete phrases receive the shared yellow treatment throughout the lesson, while support words remain ordinary. Verify translation through the surface's established control: current A1 Learn's required timed preview, authored sentence-tap in Completa, and on-demand assessment translation without answer leakage or a new top-of-sentence row; other levels follow their approved configuration.

Automated validity does not establish teaching quality. Record pedagogical and semantic review separately. If verification is unavailable, identify the missing evidence and leave that gate pending; a local tooling limitation is not evidence of a product defect.

### F. Hand over an identifiable content package

Provide the content brief and coverage map, plus the turn-by-turn storyboard for exchange or scene-driven work; authoring source and canonical outputs; asset/audio manifests and applicable receipts; synchronized client exports; and a concise review record tied to the exact content and asset revisions. State what passed, what failed, and what remains pending, with the next responsible reviewer/action.

Distinguish authored, automatically validated, agent-reviewed, human-approved, and published states. An internal Preview allowance does not imply Production approval. Publication follows the [release workflow](../../mobile/RELEASE.md) only within the task's authorized scope.

## 5. Use existing tools honestly

| Existing component | Role and limit |
|---|---|
| [Legacy canvas builder](../../scripts/build_a1_units_2_7.py) | Historical generation path with overwrite protection; not a universal rebuild of current lessons. Every unit-specific builder (Units 1–7) is retired; see [the harvest](content-engine-harvest.md). |
| [Engine plans](../../scripts/content_engine/plan.py), [recipes](../../scripts/content_engine/recipes.py) | Imports live lessons into plans (content plus recipe) and composes them back exactly; `scripts/content_engine_plans.py` reports how many cards come purely from recipes. Rules the legacy builders enforce are inventoried in [the harvest](content-engine-harvest.md). |
| [Authoring layer](../../scripts/content_engine/author.py) | `scripts/content_engine_author.py BRIEF --out DIR` turns a brief (ordered items: English, Spanish, picture, kind; plus a pool of already-taught items) into a draft 40–42-card standard lesson and a review sheet. It proposes wrong options of the same kind and form that pass the shared answer-bank check. Proposals are always drafts: a person reviews every bank via [answer-choice review](../qa/answer-choice-review.md) before removing `draft` and installing. Worked example: [Family Actions brief](content-briefs/example-1.6-family-actions.json); real briefs: [Unit 1 family lessons](content-briefs/unit-1/). Before proposing, the engine asks the app's own mistake-hint resolver (`mobile/scripts/mistake-hint-oracle.cjs`) and replaces any wrong option that would only get a generic hint; a photo with an action video but no reviewed poster never goes on a two-choice picture card. `extend_lesson` appends practice cards to an existing lesson in its own style (captions, slide-id prefixes) without changing any reviewed card. Learn introduces only declared new targets, including exact contextual models: an item marked `"learn": false` is a practice-only sentence on a known frame (`It is number eight.`, `Two cars.`) and gets no Learn card; `"four_card": false` marks a picture whose answer does not survive the centered 4:5 crop, so it never appears in a four-picture card. `"choices": false` keeps an item (a Learn word or question with no wrong option of its own) out of Recognize and Listen; `"image_choices": false` offers an item only as text choices. An item with `question`/`question_es` is a reply: its picture-to-sentence cards ask that question (`What number is it?`) and play the chosen answer. A brief needs at least two new items, because the app introduces help on the second Learn card. Voices and forms: `speaker` names who says an item (a cast role such as `ana` or `male-character`); `turns` splits an exchange into lines (`[{"speaker": "sofia", "text": "Is it yours?"}, …]`, which must say exactly the item text) and keeps it out of Use; the brief's `narrators` list (`["teacher", "co-teacher"]`) alternates neutral narration card by card. `text_choices: false` keeps an item out of text answer banks (`A cook.` reads as a verb); `accepts` records a reviewed reason why a bank may hold an option the shared check would otherwise reject (`{"conflict": "reason"}`); `form` (`"word"` or `"sentence"`) overrides the guessed form (`The United States`); `use: false` keeps a fragment (`Eleven years old.`) out of Use because it has no sentence order to teach. `audio_revision` keeps a bumped replacement revision across every stage for an item; `learn_revision` keeps a bumped audio revision on the item's Learn card when an earlier take was rejected (`Hello.` in 3.1 is revision 2), so the rejected asset never returns from a cache. New photos and edits use the built-in image generator by default, with inspected source images for edits and versioned prompts, original outputs and byte receipts. Use the Gemini renderer only when the user explicitly chooses Gemini; retain its bounded, receipted generation controls. |
| [Parity pack helpers](../../scripts/parity_pack.py) | Shared media installation and evidence handling; not the complete authoring engine. |
| [Still renderer](../../scripts/render_course_stills.py), [audio renderer](../../scripts/render_course_audio_assets.py) | Asset generation with planning/execution controls; neither establishes learning quality. |
| [Mobile exporter](../../scripts/export_mobile_preview_lessons.py) | Packages canonical content for mobile; does not design lessons. |

This authoring-layer rule does not require an isolated word card. Exact contextual models may introduce a new verb or frame with already-taught support language, using `learn_context_groups` or the supported exact binding. A practice-only sentence containing no new target still belongs outside Learn.

Check each tool's supported arguments and output scope before use. There is no verified single command that performs this entire process today.

## 6. Prove the engine is ready

The implementation is ready for broader expansion when an unfamiliar unit using supported activities can pass this process through content/configuration alone, without a new unit-specific script or application changes. Demonstrate this across units with different language goals and stories.

The proof must include meaningful coverage, reviewed assets, equivalent web/mobile behavior, preserved existing lessons and progress, and repeatable compilation/export from accepted inputs. Remaining implementation work is to reconcile authoring sources and connect shared composition, generation, validation, and packaging into that reusable path. A completed guide, renamed scripts, or a successfully parsed lesson is not sufficient evidence.
