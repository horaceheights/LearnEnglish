# SpanGlish Documentation

Durable project knowledge is organized by purpose. Application and tool-specific configuration remains beside the code that consumes it.

## Product

- [Project guardrails](product/project-guardrails.md): approved reusable product and engineering behavior.
- [New content engine](product/new-content-engine.md): required agent workflow for creating content, quality gates, and the boundary between existing tools and the target engine.
- [Content standards](product/content-standards.json): per-course lesson length, new-item budget, and practice minimums checked by `scripts/audit_content_practice.py` (`--course a1-plus` adds the approved A1+ card-format checks).
- [A1 course design](product/course-design-a1.md): complete seven-unit syllabus and learning progression.
- [A2 course design](product/course-design-a2.md): approved seven-unit A2 syllabus (irregular past, `going to`, `will`), lesson by lesson; nothing is built yet.
- [A1 course canvas](product/a1-course-canvas.json): approved machine-readable course plan.
- [A1 media manifest](product/a1-media-manifest.json): reviewed course-media mapping.
- [Unit 2 curriculum](product/unit-2-curriculum.json): detailed Unit 2 authoring source.
- [Onboarding profiling (Spanish)](product/onboarding-profiling-es.md): editable onboarding/profile questionnaire.

## Quality assurance

- [Engine QA checklist](qa/engine-qa-checklist.md): internal parity, activity, device, and release checks.
- [Exact Preview approval](qa/preview-approval-release.md): release readiness, targeted review inventory and promotion regression checks.
- [Tester guide (Spanish)](qa/guia-pruebas-testers-es.md): concise instructions for external testers.
- [Learner accounts QA](qa/learner-accounts-sync.md): Clerk, cross-device progress and offline/reset verification.

## Operations

- [Liam lesson-review POC](operations/lesson-practice.md): optional guided exchanges, providers and rollout limits.
- [Liam review verification](qa/lesson-practice-poc.md): local evidence and device checks.
- [Postpaid AI providers](operations/postpaid-ai-providers.md): Azure and Google Cloud connections for the live AI features, their switches and setup steps.
- [Lesson dictation](operations/lesson-dictation.md): optional end-of-lesson dictation, photo reading through OpenRouter, limits and switches.
- [Neo avatar demo](operations/neo-avatar-demo.md): local comparison of two live lip-synced faces for the Neo conversation avatar.
- [Neo pilot](operations/neo-pilot.md): QA-only Preview pilot of Neo photo calls for Unit 1 of every language course; access, limits and Render settings.

- [Web/backend deployment](operations/deploy.md): Vercel and backend deployment notes.
- [Server practice reminders](operations/server-reminders.md): who receives them, the off switch and delivery problems.
- [Clerk account setup](operations/learner-accounts.md): identity keys, hosted environments, callbacks and deletion webhook.
- [Admin spending tab](operations/admin-spending.md): where each cost comes from and the read-only billing keys it needs.
- [Cloudflare course media](operations/cloudflare-course-media.md): default R2 publication, immutable audio validation and Render storage migration.
- [Mobile release workflow](../mobile/RELEASE.md): Preview and Production controls for Expo updates and builds.
- [Mobile Sentry setup](../mobile/SENTRY_SETUP.md): crash reporting and tracing configuration.

## Planning and maintenance

- [Product roadmap](planning/roadmap.md): priorities, dependencies, and current sequence. The source of truth; the Jira `SCRUM` backlog orders its open items and adds "done when" criteria.
- [Repository hygiene](maintenance/repository-hygiene.md): branch, worktree, and cleanup standard.

The root [README](../README.md) remains the starting point for running the applications. The root [AGENTS.md](../AGENTS.md) contains concise instructions for Codex tasks.
