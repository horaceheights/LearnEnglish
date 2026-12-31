// Per-course content (multilingual phase 4, user decision 2026-11-29,
// docs/planning/multilingual-phase-4-plan.md): which image packs a learner's
// languages need, how big they are, and which may be deleted. Pure logic; the
// device store lives in courseContent.ts.
import type { TargetLanguage } from './uiText';

export type PackEntry = { file: string; group: string; size: number; sha256: string; md5: string };
export type PackIndex = {
  groups: Record<string, { courses: string[]; bundled: boolean }>;
  packs: Record<string, PackEntry>;
};
export type CourseEntry = { id: string; targetLanguage: TargetLanguage };

export function coursesForTargets(catalogs: CourseEntry[], targets: TargetLanguage[]): string[] {
  return catalogs.filter(course => targets.includes(course.targetLanguage)).map(course => course.id);
}

/** Downloadable packs whose group serves any of these courses. The bundled core is never listed. */
export function packsForCourses(index: PackIndex, courseIds: string[]): string[] {
  return Object.entries(index.packs)
    .filter(([, pack]) => {
      const group = index.groups[pack.group];
      return group && !group.bundled && group.courses.some(course => courseIds.includes(course));
    })
    .map(([key]) => key)
    .sort();
}

export function packBytes(index: PackIndex, keys: string[]): number {
  return keys.reduce((total, key) => total + (index.packs[key]?.size || 0), 0);
}

/** Packs that removing one language may delete: those no other studied language still needs. */
export function packsToDelete(index: PackIndex, catalogs: CourseEntry[], removed: TargetLanguage, kept: TargetLanguage[]): string[] {
  const keep = new Set(packsForCourses(index, coursesForTargets(catalogs, kept.filter(target => target !== removed))));
  return packsForCourses(index, coursesForTargets(catalogs, [removed])).filter(key => !keep.has(key));
}

/** Downloads run on Wi-Fi only (2026-11-29); never over mobile data. */
export function canDownload(network: { type?: string | null; isConnected?: boolean | null } | null): boolean {
  return Boolean(network && network.isConnected !== false && network.type === 'wifi');
}

/** Free space required before starting: the download plus a safety margin. */
export const STORAGE_MARGIN_BYTES = 200 * 1024 * 1024;
export function hasRoomFor(bytesNeeded: number, availableBytes: number): boolean {
  return availableBytes >= bytesNeeded + STORAGE_MARGIN_BYTES;
}

export function contentPackUrl(mediaBaseUrl: string, pack: PackEntry): string {
  return `${mediaBaseUrl}/content/packs/${pack.sha256}.bin`;
}

export function formatMegabytes(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / (1024 * 1024)))} MB`;
}

/** One file the device downloads: an image pack, a language's recorded words, or (Preview) a course's lesson catalog. */
export type ContentItem = { id: string; kind: 'pack' | 'words' | 'catalog'; size: number; sha256: string; md5: string };
/** Recorded words (2026-12-31): English and each course's Unit 1 are bundled; `<language>-more` is downloaded. */
export type WordPackIndex = Readonly<Record<string, { size: number; sha256: string; md5: string; bundled: boolean }>>;
export function wordItem(words: WordPackIndex, key: string): ContentItem | null {
  const pack = words[key];
  return pack && !pack.bundled ? { id: `words:${key}`, kind: 'words', ...pick(pack) } : null;
}
export type ContentIndex = {
  catalogs: Record<string, { path: string; size: number; sha256: string; md5: string }>;
  lessons: Record<string, string[]>;
};

export function contentItemUrl(mediaBaseUrl: string, item: ContentItem): string {
  return item.kind === 'catalog'
    ? `${mediaBaseUrl}/content/catalogs/${item.sha256}.json`
    : `${mediaBaseUrl}/content/packs/${item.sha256}.bin`;
}

/** What a language downloads: its packs and recorded words, plus its course catalogs when the channel reads them (Preview). */
export function contentForTarget(index: PackIndex, content: ContentIndex, catalogs: CourseEntry[], target: TargetLanguage,
  withCatalogs: boolean, wordPacks: WordPackIndex = {}): ContentItem[] {
  const courses = coursesForTargets(catalogs, [target]);
  const packs = packsForCourses(index, courses).map(key => ({ id: key, kind: 'pack' as const, ...pick(index.packs[key]) }));
  const lessonCatalogs = withCatalogs ? courses.filter(id => content.catalogs[id])
    .map(id => ({ id: `catalog:${id}`, kind: 'catalog' as const, ...pick(content.catalogs[id]) })) : [];
  const words = wordItem(wordPacks, `${target}-more`);
  return [...packs, ...(words ? [words] : []), ...lessonCatalogs];
}
const pick = ({ size, sha256, md5 }: { size: number; sha256: string; md5: string }) => ({ size, sha256, md5 });
