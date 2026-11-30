import * as Updates from 'expo-updates';

import { storedCatalogText, subscribeCourseContent } from './courseContent';
import courseCatalogs from './generated/course-catalogs.json';
import lessonSequence from './generated/course-lesson-sequence.json';
import type { ChoiceOption, Lesson, LessonSummary } from './types';

// Preview reads each course's lessons from its downloaded catalog (multilingual
// phase 4, PR 4, 2026-11-29) instead of a 41.5 MB catalog inside the bundle. A
// course that is not downloaded yet uses the backend, which Preview publishes
// only after it serves the same main commit. Production always uses the backend.
const PREVIEW_LESSONS: Record<string, Lesson> = {};
const loadedCourses = new Set<string>();
export const previewCourseCatalogs = courseCatalogs;
const lessonCourses = new Map(courseCatalogs.flatMap(course => course.lessonIds.map(id => [id, course.id] as const)));
const isPreview = () => Updates.channel === 'preview';

/** Every registered course's lessons in configured order, so the result screen can offer the next lesson of the same course. */
export const courseLessonSequence: { id: string; course_id: string; title: string;
  sub_lesson_id?: string | null; sub_lesson_title?: string | null }[] = lessonSequence;

let loading: Promise<void> | null = null;
subscribeCourseContent(() => { loading = null; });

/** Loads every downloaded course catalog not loaded yet. Never rejects. */
export function previewCatalogsReady(): Promise<void> {
  if (!isPreview()) return Promise.resolve();
  if (loading) return loading;
  loading = (async () => {
    for (const course of courseCatalogs) {
      if (loadedCourses.has(course.id)) continue;
      try {
        const text = await storedCatalogText(course.id);
        if (!text) continue;
        for (const lesson of JSON.parse(text) as Lesson[]) PREVIEW_LESSONS[lesson.id] = lesson;
        loadedCourses.add(course.id);
      } catch { /* the backend serves this course */ }
    }
  })();
  return loading;
}

function shuffledOptions(options: ChoiceOption[]): ChoiceOption[] {
  const shuffled = options.map((option) => ({ ...option }));
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

function lessonCopy(lesson: Lesson): Lesson {
  return {
    ...lesson,
    vocabulary: [...lesson.vocabulary],
    cards: lesson.cards.map((card) => ({
      ...card,
      options: shuffledOptions(card.options),
    })),
  };
}

/**
 * Preview must be able to review new lesson content before the shared Render
 * backend changes. Production continues to use the backend lesson catalog.
 */
export function getPreviewLesson(lessonId: string): Lesson | null {
  if (!isPreview()) return null;
  const lesson = PREVIEW_LESSONS[lessonId];
  return lesson ? lessonCopy(lesson) : null;
}

/** The Preview lesson after its downloaded catalog is loaded, or null for the backend. */
export async function loadPreviewLesson(lessonId: string): Promise<Lesson | null> {
  await previewCatalogsReady();
  return getPreviewLesson(lessonId);
}

export function getPreviewLessonMetadata(lessonId: string): Lesson | null {
  if (!isPreview()) return null;
  return PREVIEW_LESSONS[lessonId] || null;
}

export function mergePreviewLessonSummaries(backendLessons: LessonSummary[]): LessonSummary[] {
  if (!isPreview() || !loadedCourses.size) return backendLessons;

  // Downloaded courses come from their catalogs in configured order; the rest from the backend.
  const summaries: LessonSummary[] = [];
  for (const course of courseCatalogs) {
    if (loadedCourses.has(course.id)) {
      for (const id of course.lessonIds) {
        const lesson = PREVIEW_LESSONS[id];
        if (!lesson) continue;
        const { cards: _cards, goal: _goal, vocabulary: _vocabulary, ...summary } = lesson;
        summaries.push({ ...summary, course_id: course.id });
      }
    } else {
      summaries.push(...backendLessons.filter(lesson => lessonCourses.get(lesson.id) === course.id));
    }
  }
  summaries.push(...backendLessons.filter(lesson => !lessonCourses.has(lesson.id)));
  return summaries;
}
