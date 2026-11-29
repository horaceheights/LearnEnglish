import NetInfo from '@react-native-community/netinfo';
import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';

import { MEDIA_BASE_URL } from './config';
import { canDownload, contentPackUrl, hasRoomFor, packBytes, type PackIndex } from './contentPlan';
import { addDiagnosticBreadcrumb } from './diagnostics';
import packIndex from './generated/bundled-image-packs.json';
import { LESSON_IMAGE_PACKS } from './lessonImagePacks';

// Device store for per-course image packs (multilingual phase 4, 2026-11-29).
// Every pack is verified by size and md5 before it is moved into place, so a
// partial or corrupt download is never used. Downloads use Wi-Fi only.
const index = packIndex as unknown as PackIndex;
const STORE = new Directory(Paths.document, 'spanglish-content-v1', 'packs');
const listeners = new Set<() => void>();
const inFlight = new Map<string, Promise<void>>();

export type ContentSource = 'bundle' | 'network';
export class ContentDownloadError extends Error {
  constructor(public readonly reason: 'wifi' | 'storage' | 'failed', message: string) { super(message); }
}

function storedFile(key: string) {
  return new File(STORE, `${index.packs[key].sha256}.bin`);
}

/** A verified pack on the device, or null. Size is checked on every call; md5 when stored. */
export function storedPackUri(key: string): string | null {
  const pack = index.packs[key];
  if (!pack) return null;
  try {
    const file = storedFile(key);
    return file.exists && file.size === pack.size ? file.uri : null;
  } catch { return null; }
}

export function storedPackKeys(keys: string[]): string[] {
  return keys.filter(key => storedPackUri(key));
}

export function subscribeCourseContent(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
const notify = () => listeners.forEach(listener => listener());

async function fetchPack(key: string, source: ContentSource) {
  const pack = index.packs[key];
  STORE.create({ idempotent: true, intermediates: true });
  const partial = new File(STORE, `${pack.sha256}.partial`);
  try {
    if (partial.exists) partial.delete();
    if (source === 'bundle') {
      const module = LESSON_IMAGE_PACKS[key];
      if (!module) throw new Error('pack not bundled');
      const asset = await Asset.fromModule(module).downloadAsync();
      if (!asset.localUri) throw new Error('bundled pack unavailable');
      new File(asset.localUri).copySync(partial);
    } else {
      await File.downloadFileAsync(contentPackUrl(MEDIA_BASE_URL, pack), partial, { idempotent: true });
    }
    if (!partial.exists || partial.size !== pack.size || partial.md5 !== pack.md5) throw new Error('pack failed verification');
    partial.moveSync(storedFile(key), { overwrite: true });
  } finally {
    const leftover = new File(STORE, `${pack.sha256}.partial`);
    try { if (leftover.exists) leftover.delete(); } catch { /* already gone */ }
  }
}

/** Fetches missing packs, three at a time. Network downloads require Wi-Fi and free space. */
export async function ensureCoursePacks(keys: string[], source: ContentSource, onProgress?: (done: number, total: number) => void) {
  const missing = keys.filter(key => !storedPackUri(key));
  if (!missing.length) return;
  if (source === 'network' && !canDownload(await NetInfo.fetch())) {
    throw new ContentDownloadError('wifi', 'Conéctate a una red Wi-Fi para descargar.');
  }
  if (!hasRoomFor(packBytes(index, missing), Paths.availableDiskSpace)) {
    throw new ContentDownloadError('storage', 'No hay espacio suficiente en el teléfono.');
  }
  let next = 0;
  let done = keys.length - missing.length;
  let failures = 0;
  const worker = async () => {
    while (next < missing.length) {
      const key = missing[next++];
      const running = inFlight.get(key) ?? fetchPack(key, source).finally(() => inFlight.delete(key));
      inFlight.set(key, running);
      try { await running; } catch (error) {
        failures += 1;
        addDiagnosticBreadcrumb('content_pack_failed', { key, source, reason: error instanceof Error ? error.message : 'unknown' });
      }
      done += 1;
      onProgress?.(done, keys.length);
      notify();
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, missing.length) }, worker));
  if (failures) throw new ContentDownloadError('failed', 'Algunas descargas fallaron. Intenta de nuevo.');
}

export function deleteCoursePacks(keys: string[]) {
  for (const key of keys) {
    try { const file = storedFile(key); if (file.exists) file.delete(); } catch { /* keep going */ }
  }
  notify();
}

export function contentIndex(): PackIndex {
  return index;
}
