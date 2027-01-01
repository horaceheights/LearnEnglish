import NetInfo from '@react-native-community/netinfo';
import * as Updates from 'expo-updates';

import {
  contentIndex, deleteContent, downloadContentIndex, ensureContent, storedItemUri, subscribeCourseContent,
} from './courseContent';
import { canDownload, contentForTarget, packsToDelete, type ContentItem, type CourseEntry } from './contentPlan';
import { addDiagnosticBreadcrumb } from './diagnostics';
import courseCatalogs from './generated/course-catalogs.json';
import wordAudioIndex from './generated/word-audio-packs.json';
import type { TargetLanguage } from './uiText';

// Per-language downloads (multilingual phase 4, PR 4, user decision 2026-11-29):
// Wi-Fi only, started by the app for every studied language and by the learner
// from the course home, the profile or a lesson that is still waiting.
const catalogs = courseCatalogs as CourseEntry[];
type Progress = { target: TargetLanguage; done: number; total: number };
let progress: Progress | null = null;
const running = new Map<TargetLanguage, Promise<void>>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(listener => listener());
subscribeCourseContent(notify);

export function subscribeContentDownloads(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function downloadProgress(): Progress | null {
  return progress;
}

/** A language's packs and recorded words, plus its lesson catalogs in Preview (which reads them). */
export function languageContent(target: TargetLanguage): ContentItem[] {
  return contentForTarget(contentIndex(), downloadContentIndex(), catalogs, target, Updates.channel === 'preview', wordAudioIndex.packs);
}

export function languageStatus(target: TargetLanguage) {
  const items = languageContent(target);
  const total = items.reduce((sum, item) => sum + item.size, 0);
  const stored = items.filter(item => storedItemUri(item)).reduce((sum, item) => sum + item.size, 0);
  return { total, stored, ready: stored >= total, running: running.has(target) };
}

/** Downloads one language; concurrent calls share the run. Rejects with ContentDownloadError. */
export function downloadLanguage(target: TargetLanguage, fresh = false): Promise<void> {
  const active = running.get(target);
  if (active) return active;
  const items = languageContent(target);
  if (fresh) deleteContent(items);
  const run = ensureContent(items, 'network', (done, total) => { progress = { target, done, total }; notify(); })
    .finally(() => {
      running.delete(target);
      if (progress?.target === target) progress = null;
      notify();
    });
  running.set(target, run);
  notify();
  return run;
}

/** Removing a language keeps what another studied language still needs. */
export function deleteLanguage(target: TargetLanguage, studied: TargetLanguage[], everything = false) {
  const packs = new Set(everything ? languageContent(target).filter(item => item.kind === 'pack').map(item => item.id)
    : packsToDelete(contentIndex(), catalogs, target, studied));
  deleteContent(languageContent(target).filter(item => item.kind !== 'pack' || packs.has(item.id)));
}

/** Starts every studied language's download on Wi-Fi, quietly; it resumes whenever Wi-Fi returns. */
export function autoDownloadStudied(targets: TargetLanguage[]) {
  const start = async () => {
    for (const target of targets) {
      if (languageStatus(target).ready) continue;
      try { await downloadLanguage(target); } catch (error) {
        addDiagnosticBreadcrumb('content_auto_download_skipped', { target, reason: error instanceof Error ? error.message : 'unknown' });
        return;
      }
    }
  };
  let wasWifi = false;
  return NetInfo.addEventListener(state => {
    const wifi = canDownload(state);
    if (wifi && !wasWifi) void start();
    wasWifi = wifi;
  });
}
