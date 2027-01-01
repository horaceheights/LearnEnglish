import type { Lesson } from './types';

type LocatedLesson = Pick<Lesson, 'id' | 'title' | 'level' | 'unit_id' | 'unit_title' | 'sub_lesson_id'>;

/** "Español A1+ (beta)" or "Beginner A1" -> "A1+", "A1": the language is already on the screen. */
export function levelTag(title: string): string {
  return title.match(/[ABC][12]\+?/)?.[0] ?? title;
}

export function unitLocationLabel(lesson: LocatedLesson): string {
  // The number after "unit-": a course prefix such as a2-, a1plus- or de-a1- has digits of its own.
  const unitNumber = lesson.unit_id?.match(/unit-(\d+)/)?.[1]
    || lesson.unit_title?.match(/Unit\s+(\d+)/i)?.[1]
    || '1';
  return `UNIT ${unitNumber}`;
}

/** "UNIT 2 | LESSON 7": lesson 2.7 is the seventh of its unit, so the unit is not repeated. */
export function lessonLocationLabel(lesson: LocatedLesson): string {
  const lessonNumber = lesson.sub_lesson_id
    || lesson.title.match(/^(\d+(?:\.\d+)?)/)?.[1]
    || lesson.id.match(/lesson-(\d+)/)?.[1]
    || '1';
  return `${unitLocationLabel(lesson)} | LESSON ${lessonNumber.split('.').pop()}`;
}

/** "A1+ | UNIT 2", for the units screen. */
export function levelUnitLabel(lesson: LocatedLesson): string {
  return `${levelTag(lesson.level)} | ${unitLocationLabel(lesson)}`;
}

/** "A1+ | UNIT 2 | LESSON 7", wherever the level has no badge of its own. */
export function levelLessonLabel(lesson: LocatedLesson): string {
  return `${levelTag(lesson.level)} | ${lessonLocationLabel(lesson)}`;
}
