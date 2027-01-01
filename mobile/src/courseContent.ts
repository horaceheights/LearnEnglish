import NetInfo from '@react-native-community/netinfo';
import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';

import { contentBackupExclusionAvailable, excludeFromBackup } from '../modules/neoglot-content-storage/src';
import { MEDIA_BASE_URL } from './config';
import {
  canDownload, contentItemUrl, hasRoomFor, type ContentIndex, type ContentItem, type PackIndex,
} from './contentPlan';
import { addDiagnosticBreadcrumb } from './diagnostics';
import packIndex from './generated/bundled-image-packs.json';
import downloadIndex from './generated/content-index.json';
import { LESSON_IMAGE_PACKS } from './lessonImagePacks';

// Device store for per-course content (multilingual phase 4, 2026-11-29): image
// packs, and in Preview each course's lesson catalog. Every file is verified by
// size and md5 before it is moved into place, so a partial or corrupt download is
// never used. Downloads use Wi-Fi only.
const index = packIndex as unknown as PackIndex;
const content = downloadIndex as unknown as ContentIndex;
const ROOT = 'spanglish-content-v1';
const STORES = {
  pack: new Directory(Paths.document, ROOT, 'packs'),
  words: new Directory(Paths.document, ROOT, 'packs'),
  catalog: new Directory(Paths.document, ROOT, 'catalogs'),
};
// The packs that ship inside the app, kept apart from downloads: they are not part
// of a language's download size and are never deleted with a language.
const BUNDLED_STORE = new Directory(Paths.document, ROOT, 'bundled-packs');
const listeners = new Set<() => void>();
const inFlight = new Map<string, Promise<void>>();
let backupExcluded = false;

/** Keeps downloads out of iCloud backup (phase 4 step 5): they can always be
 * downloaded again. Android needs nothing: the Auto Backup rules installed by
 * expo-secure-store back up shared preferences only, never app files. */
export function excludeStoreFromBackup() {
  if (backupExcluded) return;
  try {
    backupExcluded = excludeFromBackup(new Directory(Paths.document, ROOT).uri) || !contentBackupExclusionAvailable;
  } catch (error) {
    addDiagnosticBreadcrumb('content_backup_exclusion_failed', { reason: error instanceof Error ? error.message : 'unknown' });
  }
}

export type ContentSource = 'bundle' | 'network';
export class ContentDownloadError extends Error {
  constructor(public readonly reason: 'wifi' | 'storage' | 'failed', message: string) { super(message); }
}

export function packItem(key: string): ContentItem | null {
  const pack = index.packs[key];
  return pack ? { id: key, kind: 'pack', size: pack.size, sha256: pack.sha256, md5: pack.md5 } : null;
}

export function catalogItem(courseId: string): ContentItem | null {
  const catalog = content.catalogs[courseId];
  return catalog ? { id: `catalog:${courseId}`, kind: 'catalog', size: catalog.size, sha256: catalog.sha256, md5: catalog.md5 } : null;
}

const extension = (item: ContentItem) => (item.kind === 'catalog' ? 'json' : 'bin');
function storedFile(item: ContentItem) {
  return new File(STORES[item.kind], `${item.sha256}.${extension(item)}`);
}

/** A stored file of the right size, or null. md5 is checked when the file is stored. */
export function storedItemUri(item: ContentItem | null): string | null {
  if (!item) return null;
  try {
    const file = storedFile(item);
    return file.exists && file.size === item.size ? file.uri : null;
  } catch { return null; }
}

/** A verified pack on the device, or null. */
export function storedPackUri(key: string): string | null {
  return storedItemUri(packItem(key));
}

function bundledPackFile(item: ContentItem) {
  return new File(BUNDLED_STORE, `${item.sha256}.bin`);
}

/** A bundled pack already kept in permanent storage, or null. */
export function keptBundledPackUri(key: string): string | null {
  const item = packItem(key);
  if (!item) return null;
  try {
    const file = bundledPackFile(item);
    return file.exists && file.size === item.size ? file.uri : null;
  } catch { return null; }
}

/** Moves a bundled pack that Android unpacked into the cache to permanent storage.
 * The system may empty the cache while a lesson is open (tablet crash, 2026-12-23).
 * A move needs no extra space. Null when the pack could not be kept. */
export function keepBundledPack(key: string, cachedUri: string): string | null {
  const item = packItem(key);
  if (!item) return null;
  try {
    const cached = new File(cachedUri);
    if (cached.md5 !== item.md5) throw new Error('failed verification');
    excludeStoreFromBackup();
    BUNDLED_STORE.create({ idempotent: true, intermediates: true });
    cached.moveSync(bundledPackFile(item), { overwrite: true });
    return keptBundledPackUri(key);
  } catch (error) {
    addDiagnosticBreadcrumb('bundled_pack_keep_failed', { key, reason: error instanceof Error ? error.message : 'unknown' });
    return null;
  }
}

/** Deletes kept packs that this version of the app no longer ships. */
export function pruneBundledPacks(keys: string[]) {
  try {
    if (!BUNDLED_STORE.exists) return;
    const current = new Set(keys.map(key => `${packItem(key)?.sha256}.bin`));
    for (const entry of BUNDLED_STORE.list()) {
      if (!current.has(entry.name)) entry.delete();
    }
  } catch (error) {
    addDiagnosticBreadcrumb('bundled_pack_prune_failed', { reason: error instanceof Error ? error.message : 'unknown' });
  }
}

export function storedPackKeys(keys: string[]): string[] {
  return keys.filter(key => storedPackUri(key));
}

/** The downloadable packs a lesson needs before it opens; the bundled core is never listed. */
export function lessonPackKeys(lessonId: string): string[] {
  return content.lessons[lessonId] ?? [];
}

export function missingLessonPacks(lessonId: string): string[] {
  return lessonPackKeys(lessonId).filter(key => !storedPackUri(key));
}

export function subscribeCourseContent(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
const notify = () => listeners.forEach(listener => listener());

async function fetchItem(item: ContentItem, source: ContentSource) {
  const store = STORES[item.kind];
  excludeStoreFromBackup();
  store.create({ idempotent: true, intermediates: true });
  const partialName = `${item.sha256}.partial`;
  const partial = new File(store, partialName);
  try {
    if (partial.exists) partial.delete();
    if (source === 'bundle') {
      const module = item.kind === 'pack' ? LESSON_IMAGE_PACKS[item.id] : undefined;
      if (!module) throw new Error('not bundled');
      const asset = await Asset.fromModule(module).downloadAsync();
      if (!asset.localUri) throw new Error('bundled pack unavailable');
      new File(asset.localUri).copySync(partial);
    } else {
      await File.downloadFileAsync(contentItemUrl(MEDIA_BASE_URL, item), partial, { idempotent: true });
    }
    if (!partial.exists || partial.size !== item.size || partial.md5 !== item.md5) throw new Error('failed verification');
    partial.moveSync(storedFile(item), { overwrite: true });
  } finally {
    const leftover = new File(store, partialName);
    try { if (leftover.exists) leftover.delete(); } catch { /* already gone */ }
  }
}

/** Fetches missing items, three at a time. Network downloads require Wi-Fi and free space. */
export async function ensureContent(items: ContentItem[], source: ContentSource, onProgress?: (done: number, total: number) => void) {
  const missing = items.filter(item => !storedItemUri(item));
  if (!missing.length) return;
  if (source === 'network' && !canDownload(await NetInfo.fetch())) {
    throw new ContentDownloadError('wifi', 'Conéctate a una red Wi-Fi para descargar.');
  }
  if (!hasRoomFor(missing.reduce((total, item) => total + item.size, 0), Paths.availableDiskSpace)) {
    throw new ContentDownloadError('storage', 'No hay espacio suficiente en el teléfono.');
  }
  let next = 0;
  let done = items.length - missing.length;
  let failures = 0;
  const worker = async () => {
    while (next < missing.length) {
      const item = missing[next++];
      const running = inFlight.get(item.id) ?? fetchItem(item, source).finally(() => inFlight.delete(item.id));
      inFlight.set(item.id, running);
      try { await running; } catch (error) {
        failures += 1;
        addDiagnosticBreadcrumb('content_pack_failed', { key: item.id, source, reason: error instanceof Error ? error.message : 'unknown' });
      }
      done += 1;
      onProgress?.(done, items.length);
      notify();
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, missing.length) }, worker));
  if (failures) throw new ContentDownloadError('failed', 'Algunas descargas fallaron. Intenta de nuevo.');
}

export function ensureCoursePacks(keys: string[], source: ContentSource, onProgress?: (done: number, total: number) => void) {
  return ensureContent(keys.map(packItem).filter((item): item is ContentItem => Boolean(item)), source, onProgress);
}

export function deleteContent(items: ContentItem[]) {
  for (const item of items) {
    try { const file = storedFile(item); if (file.exists) file.delete(); } catch { /* keep going */ }
  }
  notify();
}

export function deleteCoursePacks(keys: string[]) {
  deleteContent(keys.map(packItem).filter((item): item is ContentItem => Boolean(item)));
}

/** A downloaded course catalog's text, or null when it is not on the device. */
export async function storedCatalogText(courseId: string): Promise<string | null> {
  const uri = storedItemUri(catalogItem(courseId));
  return uri ? new File(uri).text() : null;
}

export function contentIndex(): PackIndex {
  return index;
}

export function downloadContentIndex(): ContentIndex {
  return content;
}
