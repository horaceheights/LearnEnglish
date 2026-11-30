# Multilingual phase 4: per-course content download

Status: approved 2026-11-29. PR 1 groups packs by course (still bundled). PR 2 uploads the downloadable packs to R2 under `content/packs/<sha256>.bin` and gates Preview on them. PR 3 adds the Wi-Fi download manager, the one-time copy from the bundle, and profile/QA download controls, with every pack still bundled. PR 4 bundles only the core packs, makes each lesson wait for its own packs, shows download progress on the course home, and moves Preview's lesson catalogs to `content/catalogs/<sha256>.json` on the CDN.

## Approved decisions (user, 2026-11-29)

The user chose Wi-Fi only and a bundled first unit, and accepted the recommendations for the rest:

1. The guardrails that require every still to be bundled are overridden once PR 4 lands. Every course's first unit, the menu art and the video posters stay bundled (the `core` group, about 68 MB), so the first launch works offline. Everything else is downloaded.
2. Proceed. The smaller updates are worth it even though a learner saves only 25–40%.
3. Downloads run on Wi-Fi only.
4. Every course's first unit stays bundled.
5. A lesson whose packs are not downloaded yet waits for them. The download progress shows on the course home. Photos are not streamed over mobile data.
6. Downloads go to `Paths.document`. A later native build (PR 5) excludes them from iCloud and Android Auto Backup.
7. The profile shows the size of each language's download and lets the learner delete it. Removing a language deletes its packs, except packs another studied language still needs.
8. Preview downloads its catalog like the images.
9. Production keeps reading lessons from the backend. There is no offline Production catalog yet.

## What the numbers say

The image sets each course uses, compared against `bundled-image-packs.json`:

| course | images | MB |
|---|---|---|
| a1 | 1287 | 351 |
| a1-plus | 647 | 141 |
| de-a1 | 1273 | 347 |
| es-a1 | 1272 | 347 |
| es-a1-plus | 160 | 35 |
| all | 1814 | 462 |

- A1, German A1 and Spanish A1 share 1271 photos (347 MB).
- Downloading "only your languages" saves a learner about 25–40%.
- The bigger win is that OTA updates drop from about 520 MB to just the app code. Later content changes re-download only the packs that changed.

## Design

- **Packs grouped by which courses use each image.** This is the course-membership signature, not one pack set per course. Shared photos are stored once and never downloaded twice. Packs are content-addressed (`<sha256>.bin`, at most 8 MiB).
- **A content index pinned in the app.** The device trusts `mobile/src/generated/content-index.json`, which is bundled and blob-pinned in `release-integrity.json`. It lists each course's catalog and packs with size and hash. No remote manifest is trusted, because content still only changes through a main-commit OTA.
- **R2 storage.** Content-addressed keys go under `content/packs/` and `content/catalogs/`, uploaded create-only with immutable caching. They are never deleted, so rolling back to any Preview group still works.
- **On-device store.** A download manager downloads to `.partial`, checks size and hash, then moves the file into place. It runs 3–4 packs at a time, checks free disk space first and follows the Wi-Fi choice. Each lesson is ready as soon as its own packs are, so Unit 1 opens early.
- **Release checks.** The current blob pins stay. The new checks:
  - the index must match the packs rebuilt from the commit;
  - every CDN object must match byte for byte;
  - the exported bundle must contain the index hash.

  Any mismatch blocks the publish. `release-guard.ps1` and the backend-commit gate don't change.
- **No native build needed for the feature.** expo-file-system and NetInfo are already in the 1.8.0 binary. A later native build would only keep the downloads out of iCloud and Android Auto Backup.

## PR sequence

1. **Re-key packs by signature, still bundled.** Learners see no change. The next OTA re-downloads about 460 MB once.
2. **Content index plus R2 upload and CDN verification, still bundled.** Learners see no change.
3. **Download manager.**
   - Existing installs first copy their studied courses' packs from the bundle, offline.
   - The profile gets download, size and delete controls.
   - QA gets "download every course".
4. **Remove packs and the 41.5 MB catalog from the bundle.**
   - The blocking image gate becomes a per-course readiness gate.
   - Production's next-lesson order moves off the bundled catalog.
   - OTA size drops to a few MB.
5. **Native build (next app version).** Exclude downloads from backup, and optionally download in the background.
   - Status 2026-11-30: backup exclusion done.
     - iOS: local module `neoglot-content-storage` marks the download folder as excluded from backup.
     - Android: no change needed. expo-secure-store's Auto Backup rules back up shared preferences only, already in 1.8.0.
     - The app version stays 1.8.0. The module is optional, so OTAs keep running on existing installs.
   - iOS takes effect with the next iOS native build. Background download is deferred.

## Questions as they were asked (answered above)

1. **Guardrail overrides.** Downloads replace the bundled offline photos. That conflicts with these guardrails:
   - "A1 stills must be bundled" (`project-guardrails.md` ~717);
   - "Canonical A1 still images remain bundled" (~848);
   - "never replace offline pictures with remote-only URLs; startup waits for local packs" (~992);
   - "preserve the bundled offline media" (~807).
2. **Is it worth it** for a 25–40% saving per learner, plus much smaller updates?
3. **Mobile data.** Download on Wi-Fi only, or ask before using mobile data and show the size?
4. **First launch offline.** Keep one starter unit bundled, or download during onboarding?
5. **Before a course is downloaded.** Stream photos from the CDN when online, or wait for the download?
6. **Storage location.**
   - Documents: permanent, and needs the backup-exclusion native build.
   - Cache: no native build, but the phone may clear it, and then the app re-downloads.
7. **Storage screen.** Show size per language, offer delete, and auto-delete when a language is removed?
8. **Preview catalog.** Should Preview download the catalog, or read lessons from the backend like Production?
9. **Offline Production.** Should Production read lessons offline from downloaded catalogs? That bypasses the backend's balanced option shuffle.
