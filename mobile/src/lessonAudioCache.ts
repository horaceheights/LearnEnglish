import { Directory, File, Paths } from 'expo-file-system';
import { fetch } from 'expo/fetch';

import { courseAudioAssetUrl } from './config';
import { downloadAudioBytes } from './audioDownload';
import { excludeStoreFromBackup } from './courseContent';
import { addDiagnosticBreadcrumb } from './diagnostics';
import type { CourseAudioAsset, Lesson, LessonCard } from './types';

// Permanent storage, not the system cache: a device short of space empties the cache
// while a lesson is open, and every card then waited for its audio again (Galaxy Tab
// S6 Lite, 2026-12-24). Nothing else cleans this folder, so pruneLessonAudio limits it.
const LESSON_AUDIO_DIRECTORY = new Directory(Paths.document, 'spanglish-content-v1', 'course-audio');
// Where versions before 2026-12-24 kept clips; one found here is moved, not downloaded again.
const OLD_LESSON_AUDIO_DIRECTORY = new Directory(Paths.cache, 'spanglish-course-audio-v2');
// A lesson is about 1.5 to 3 MB, so this keeps the last 20 or more.
export const LESSON_AUDIO_LIMIT_BYTES = 60 * 1024 * 1024;
const LESSON_AUDIO_PRUNED_BYTES = 45 * 1024 * 1024;
const audioDownloadInFlight = new Map<string, Promise<string | null>>();

function audioCacheFile(assetId: string) {
  return new File(LESSON_AUDIO_DIRECTORY, `${encodeURIComponent(assetId)}.mp3`);
}

function partialAudioCacheFile(assetId: string) {
  return new File(LESSON_AUDIO_DIRECTORY, `${encodeURIComponent(assetId)}.download`);
}

function prepareAudioDirectory() {
  LESSON_AUDIO_DIRECTORY.create({ idempotent: true, intermediates: true });
  excludeStoreFromBackup();
}

function existingAudioUri(assetId: string): string | null {
  try {
    const file = audioCacheFile(assetId);
    if (file.exists && file.size > 0) return file.uri;
    if (file.exists) file.delete();
    const old = new File(OLD_LESSON_AUDIO_DIRECTORY, `${encodeURIComponent(assetId)}.mp3`);
    if (old.exists && old.size > 0) {
      prepareAudioDirectory();
      old.moveSync(file, { overwrite: true });
      return audioCacheFile(assetId).uri;
    }
  } catch {
    // A cache lookup must never interrupt a lesson.
  }
  return null;
}

export function cachedCourseAudioAssetSource(assetId: string): string | null {
  return existingAudioUri(assetId);
}

export function lessonAudioAssetSource(asset: CourseAudioAsset): string {
  return existingAudioUri(asset.id) ?? courseAudioAssetUrl(asset.id);
}

export function lessonAudioSourceById(assetId: string): string {
  return existingAudioUri(assetId) ?? courseAudioAssetUrl(assetId);
}

export function isLessonCardAudioCached(card: LessonCard): boolean {
  return card.audio_assets.length > 0
    && card.audio_assets.every((asset) => Boolean(existingAudioUri(asset.id)));
}

export async function cacheCourseAudioAsset(asset: CourseAudioAsset): Promise<string | null> {
  const cached = existingAudioUri(asset.id);
  if (cached) return cached;

  const existingDownload = audioDownloadInFlight.get(asset.id);
  if (existingDownload) return existingDownload;

  const download = (async () => {
    const destination = audioCacheFile(asset.id);
    const partialDestination = partialAudioCacheFile(asset.id);
    try {
      prepareAudioDirectory();
      const bytes = await downloadAudioBytes(courseAudioAssetUrl(asset.id), fetch);
      partialDestination.write(bytes);
      await partialDestination.move(destination, { overwrite: true });
      return destination.exists && destination.size > 0 ? destination.uri : null;
    } catch (error) {
      addDiagnosticBreadcrumb('audio_cache_download_failed', {
        asset_id: asset.id,
        reason: error instanceof Error ? error.message : 'Audio download failed',
      });
      try {
        if (partialDestination.exists) partialDestination.delete();
      } catch {
        // Android may already have removed the interrupted partial file.
      }
      return null;
    } finally {
      audioDownloadInFlight.delete(asset.id);
    }
  })();

  audioDownloadInFlight.set(asset.id, download);
  return download;
}

/** Deletes the longest-stored clips once the folder passes its limit, never the open lesson's. */
export async function pruneLessonAudio(openLessonAssetIds: string[]) {
  try {
    if (!LESSON_AUDIO_DIRECTORY.exists) return;
    let total = LESSON_AUDIO_DIRECTORY.size ?? 0;
    if (total <= LESSON_AUDIO_LIMIT_BYTES) return;
    const inUse = new Set([...openLessonAssetIds, ...audioDownloadInFlight.keys()].map(encodeURIComponent));
    const stored: { file: File; size: number; storedAt: number }[] = [];
    let checked = 0;
    for (const entry of LESSON_AUDIO_DIRECTORY.list()) {
      // Let the lesson draw between batches: there can be thousands of clips.
      if (++checked % 100 === 0) await new Promise<void>((resolve) => { setTimeout(resolve, 0); });
      if (!(entry instanceof File) || inUse.has(entry.name.replace(/\.(mp3|download)$/, ''))) continue;
      stored.push({ file: entry, size: entry.size, storedAt: entry.lastModified ?? 0 });
    }
    stored.sort((a, b) => a.storedAt - b.storedAt);
    for (const { file, size } of stored) {
      if (total <= LESSON_AUDIO_PRUNED_BYTES) break;
      file.delete();
      total -= size;
    }
  } catch (error) {
    addDiagnosticBreadcrumb('lesson_audio_prune_failed', { reason: error instanceof Error ? error.message : 'unknown' });
  }
}

export async function cacheLessonAudio(
  lesson: Lesson,
  concurrency = 4,
): Promise<{ cached: number; failed: number; total: number }> {
  const assets = [
    ...new Map(
      lesson.cards.flatMap((card) => card.audio_assets).map((asset) => [asset.id, asset]),
    ).values(),
  ];
  let nextIndex = 0;
  let cached = 0;
  let failed = 0;

  const worker = async () => {
    while (nextIndex < assets.length) {
      const asset = assets[nextIndex];
      nextIndex += 1;
      if (await cacheCourseAudioAsset(asset)) cached += 1;
      else failed += 1;
    }
  };

  const workerCount = Math.min(Math.max(1, concurrency), assets.length);
  await Promise.all(Array.from({ length: workerCount }, worker));
  await pruneLessonAudio(assets.map((asset) => asset.id));
  return { cached, failed, total: assets.length };
}
