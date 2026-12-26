import { ANSWER_REACTIONS, LESSON_CLOSINGS, LESSON_SECTION_VOICES, type SectionHostVoice } from './sectionHostVoices';
import type { Lesson, LessonCard } from './types';
import type { UiLanguage } from './uiText';

/** What one run recorded about its answers. `firstPicks` holds the first wrong choice of a card. */
export type RunAnswers = {
  /** False when the run was saved before the app kept which answers were right. */
  known: boolean;
  earned: ReadonlySet<number>;
  ungraded: ReadonlySet<number>;
  firstPicks: ReadonlyMap<number, readonly string[]>;
};

type ReactionStage = keyof typeof ANSWER_REACTIONS;

// Pairs a beginner mixes up, each with every form Unit 1 teaches.
const PAIRS: readonly (readonly [string, string, string])[] = [
  ['boy-girl', 'boy', 'girl'],
  ['man-woman', 'man', 'woman'],
  ['boy-man', 'boy', 'man'],
  ['girl-woman', 'girl', 'woman'],
  ['father-mother', 'father', 'mother'],
  ['brother-sister', 'brother brothers', 'sister sisters'],
  ['grandfather-grandmother', 'grandfather', 'grandmother'],
  ['husband-wife', 'husband', 'wife'],
  ['son-daughter', 'son', 'daughter'],
  ['parents-grandparents', 'parents', 'grandparents'],
  ['parents-children', 'parents', 'children'],
];
const ONE_AND_MANY: Record<string, string> = {
  adult: 'adults', baby: 'babies', brother: 'brothers', child: 'children', friend: 'friends',
  person: 'people', pet: 'pets', sister: 'sisters',
};
const SINGULAR = Object.fromEntries(Object.entries(ONE_AND_MANY).map(([one, many]) => [many, one]));
const WORDS = ['eating', 'drinking', 'reading', 'writing', 'running', 'sitting', 'swimming', 'sleeping', 'playing',
  'studying', 'working', 'cooking', 'talking', 'dog', 'cat', 'bird', 'rabbit', 'family', 'baby', 'child', 'adult',
  'friend', 'person', 'pet'];

const wordsOf = (text: string): string[] => text.toLowerCase().match(/[a-z]+/g) ?? [];

/** Which mix-up a wrong English choice shows, or null when it shows none we can name. */
export function mixUp(correct: string, picked: string): string | null {
  const right = wordsOf(correct);
  const wrong = wordsOf(picked);
  const only = new Set<string>(right.filter((word) => !wrong.includes(word)));
  const instead = new Set<string>(wrong.filter((word) => !right.includes(word)));
  if (only.has('not') !== instead.has('not')) return 'not';
  for (const [key, first, second] of PAIRS) {
    const has = (words: ReadonlySet<string>, forms: string) => forms.split(' ').some((form) => words.has(form));
    if ((has(only, first) && has(instead, second)) || (has(only, second) && has(instead, first))) return key;
  }
  for (const [one, many] of Object.entries(ONE_AND_MANY)) {
    if ((only.has(one) && instead.has(many)) || (only.has(many) && instead.has(one))) return 'number';
  }
  const word = WORDS.find((item) => only.has(item) || [...only].some((form) => SINGULAR[form] === item));
  if (word) return word;
  if ((only.has('he') && instead.has('she')) || (only.has('she') && instead.has('he'))) return 'he-she';
  if ((only.has('is') && instead.has('are')) || (only.has('are') && instead.has('is'))) return 'number';
  return null;
}

function labelsOf(card: LessonCard, ids: readonly string[]) {
  return ids.map((id) => card.options.find((option) => option.id === id)?.label ?? '').join(' ');
}

function sectionResult(lesson: Lesson, stage: string, answers: RunAnswers) {
  const graded = lesson.cards.map((card, index) => ({ card, index }))
    .filter(({ card, index }) => card.stage === stage && !answers.ungraded.has(index));
  const missed = graded.filter(({ index }) => !answers.earned.has(index));
  return { graded: graded.length, missed };
}

/** Turns take lesson by lesson, so neighbouring lessons never reuse a phrase. */
function turn(options: readonly SectionHostVoice[] | undefined, lessonId: string) {
  if (!options?.length) return null;
  return options[Math.max(Object.keys(LESSON_SECTION_VOICES).indexOf(lessonId), 0) % options.length];
}

/**
 * What the squirrel says about the section just finished, before it presents the
 * next one (user decision 2026-12-26). Only where the lesson has its own messages.
 */
export function answerReaction(lesson: Lesson, doneStage: string | null, nextStage: string, language: UiLanguage,
  answers: RunAnswers): SectionHostVoice | null {
  const kinds = ANSWER_REACTIONS[nextStage as ReactionStage];
  if (language !== 'es' || !LESSON_SECTION_VOICES[lesson.id] || !kinds || !doneStage) return null;
  if (!answers.known) return null;
  const { graded, missed } = sectionResult(lesson, doneStage, answers);
  if (graded < 3) return null;
  if (!missed.length) {
    const before = lesson.cards.slice(0, lesson.cards.findIndex((card) => card.stage === doneStage));
    const previous = before[before.length - 1]?.stage;
    const improved = previous && previous !== 'Learn' && sectionResult(lesson, previous, answers).missed.length > 0;
    return turn(improved ? kinds.improved ?? kinds.perfect : kinds.perfect, lesson.id);
  }
  if (missed.length * 2 >= graded) return turn(kinds.many, lesson.id);
  const counts = new Map<string, number>();
  for (const { card, index } of missed) {
    const picked = answers.firstPicks.get(index);
    const correct = card.correct_option_ids?.length ? card.correct_option_ids : [card.correct_option_id];
    const key = picked ? mixUp(labelsOf(card, correct), labelsOf(card, picked)) : null;
    if (key && kinds[key]) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const [most] = [...counts].sort((left, right) => right[1] - left[1]);
  return turn(most ? kinds[most[0]] : kinds.few, lesson.id);
}

/** The recorded end of a lesson: for the unit's last lesson, or when the live coach cannot speak. */
export function lessonClosing(lessonId: string, passed: boolean, perfect: boolean, endsUnit: boolean): SectionHostVoice {
  if (endsUnit && passed) return LESSON_CLOSINGS['unit-1'][0];
  return turn(LESSON_CLOSINGS[perfect ? 'perfect' : passed ? 'passed' : 'keep'], lessonId)!;
}
