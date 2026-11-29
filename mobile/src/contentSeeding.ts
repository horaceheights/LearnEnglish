import { ensureCoursePacks, contentIndex } from './courseContent';
import { coursesForTargets, packsForCourses, type CourseEntry } from './contentPlan';
import { addDiagnosticBreadcrumb } from './diagnostics';
import courseCatalogs from './generated/course-catalogs.json';
import type { UiLanguage } from './uiText';

let seeding: Promise<void> | null = null;

/** While the app still bundles every pack, copy the studied languages' packs into
 * the device store (no network). Installs then own their content before the bundle
 * drops it (phase 4, PR 4). Low storage or a failure only skips the copy. */
export function seedStudiedCoursePacks(targets: UiLanguage[]): Promise<void> {
  if (seeding) return seeding;
  const keys = packsForCourses(contentIndex(), coursesForTargets(courseCatalogs as CourseEntry[], targets));
  seeding = ensureCoursePacks(keys, 'bundle').catch(error => {
    addDiagnosticBreadcrumb('content_seed_skipped', { reason: error instanceof Error ? error.message : 'unknown' });
  }).finally(() => { seeding = null; });
  return seeding;
}
