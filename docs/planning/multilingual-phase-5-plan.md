# Multilingual phase 5: fill help-language pairs (plan)

Status: approved 2026-11-30. The user chose Claude to draft the translations; the other choices follow the recommendations: a per-pair file, Mexican Spanish, and a Preview per batch of units. Step 1 (pipeline) and the draft of all seven units (2,685 strings) ship together; the pair stays QA-only until the user’s native check. Phase design: [`../product/multilingual-architecture.md`](../product/multilingual-architecture.md).

## Goal

Open new (target, help) pairs one at a time. The first is **German with Spanish
help** (`de-a1` + `es`), as the roadmap orders it. A pair opens when every help
text has a translation, the app screens already exist in that language, and the
user has checked the translations natively.

## What already works

- The Spanish app screens are complete, because Spanish is the source of the UI
  tables.
- `localizeLesson` (`mobile/src/helpLanguage.ts`) swaps in `<field>_i18n[lang]`.
  A field with an `_i18n` map but no entry for the help language shows nothing.
- Mistake help for German with Spanish help falls back to the correct answer plus
  its translation, which is the approved rule. The tutor stays off for the pair.

## What is missing

- **Translations.** `de-a1` has about 7,900 help strings, about 2,235 of them
  unique (about 56,000 characters). They are all in English today:
  - card and option `spanish_translation`
  - mission `label_es`, `instruction_es` and `context_es`
  - unit briefings and objectives
- **Pipeline.** The exporter (`scripts/export_mobile_preview_lessons.py`) and
  the backend schemas don't carry `_i18n` fields yet.
- **Gate.** There is no check that a pair is complete before its language joins
  `helpLanguages`.

## Proposed steps

1. **Pipeline (no visible change).** A per-pair translation file
   `backend/lessons/de_a1/help/es.yaml`:
   - It maps each English help string to its Spanish.
   - Optional per-card overrides cover a string that needs a different
     translation in context, for example "you" as tú or usted.
   - The exporter writes the entries into the catalog as `_i18n.es`. Lesson YAML,
     review records and release-integrity lesson pins stay untouched.
   - A test lists every help string in the course that has no entry.
2. **Translation draft.** Draft all ~2,235 strings in Mexican Spanish (es-MX,
   like the Spanish course), keeping the learner-facing tone of the English. Gate
   each unit with the existing checks.
3. **Native check by the user.** In Preview, QA's help-language switch shows
   `de-a1` with Spanish help before any learner can pick it. The user reviews
   unit by unit, and corrections go into the same file.
4. **Open the pair.** Add `es` to `de-a1` `helpLanguages`. A guard test refuses a
   help language whose course has a missing translation. Onboarding then offers
   the pair automatically.
5. **Next pairs.** Repeat for `es-a1`/`es-a1-plus`/`fr-a1` with German or French
   help, and `de-a1`/`fr-a1` with Spanish, by demand. English courses need
   German and French app screens first: the `de`/`fr` UI tables must be complete
   before either is offered as a help language.

## Choices for the user

1. **Who drafts the translations:** Claude in this session (no media cost; the
   user checks every unit), or a paid model or service.
2. **Where translations live:** a per-pair file (recommended above; lesson files
   and review records are not touched), or `_i18n` written into every lesson
   YAML. The second is closer to the architecture text but rewrites about 120
   reviewed files and their review records.
3. **Spanish variety:** Mexican Spanish to match the Spanish course voices
   (recommended), or neutral Latin American Spanish.
4. **Release:** one Preview per unit as the native check goes, or one Preview
   after all seven units.
