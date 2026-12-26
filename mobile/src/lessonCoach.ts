import type { RunAnswers } from './answerReactions';
import { LESSON_SECTION_VOICES } from './sectionHostVoices';
import type { Lesson } from './types';
import type { UiLanguage } from './uiText';

export type CoachRequest = {
  lesson_id: string;
  content_revision: number;
  help_language: 'es';
  missed: { slide_id: string; selected_option_ids: string[] }[];
  ungraded: string[];
};
/** Words with the second each one starts, and the clip as base64 MP3. */
export type CoachReply = { text: string; starts: number[]; end: number; audio: string };

/** The whole unit's last lesson, whose ending is recorded. */
export const COACH_UNIT_END = 'lesson-10-family-mission';

/** Live coaching is a pilot: English A1 Unit 1 with Spanish help (user decision 2026-12-26). */
export function hasLiveCoach(lesson: Lesson, language: UiLanguage) {
  return language === 'es' && Boolean(LESSON_SECTION_VOICES[lesson.id]);
}
export function hasLessonEnding(lesson: Lesson, language: UiLanguage) {
  return hasLiveCoach(lesson, language) || (language === 'es' && lesson.id === COACH_UNIT_END);
}

/** Which cards were missed so far. No name, account or recording is ever part of it. */
export function coachRequest(lesson: Lesson, answers: RunAnswers, completed: ReadonlySet<number>): CoachRequest | null {
  if (lesson.content_revision === undefined || !answers.known) return null;
  const slide = (index: number) => lesson.cards[index]?.slide_id ?? '';
  const missed = [...completed].filter((index) => !answers.earned.has(index) && !answers.ungraded.has(index));
  const request: CoachRequest = {
    lesson_id: lesson.id,
    content_revision: lesson.content_revision,
    help_language: 'es',
    missed: missed.sort((left, right) => left - right)
      .map((index) => ({ slide_id: slide(index), selected_option_ids: [...(answers.firstPicks.get(index) ?? [])] })),
    ungraded: [...answers.ungraded].sort((left, right) => left - right).map(slide),
  };
  return request.missed.every((item) => item.slide_id) && request.ungraded.every(Boolean) ? request : null;
}

export function validCoachReply(value: unknown): CoachReply | null {
  const reply = value as CoachReply;
  const words = typeof reply?.text === 'string' ? reply.text.split(' ') : [];
  if (!words.length || !Array.isArray(reply.starts) || reply.starts.length !== words.length
    || !reply.starts.every(Number.isFinite) || !Number.isFinite(reply.end) || typeof reply.audio !== 'string'
    || reply.audio.length < 1000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(reply.audio)) return null;
  return reply;
}
