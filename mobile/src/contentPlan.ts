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
