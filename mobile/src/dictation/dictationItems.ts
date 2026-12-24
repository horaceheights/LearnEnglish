import type { CourseAudioAsset, Lesson } from '../types';

// Optional end-of-lesson dictation (approved 2026-12-03). Each item is a line the
// lesson already taught and already has a recorded clip for: no new language and
// no runtime speech. One speaker's single line: a prompt, an answer or one turn of
// a dialogue (missions speak only in turns). Narration such as a mission intro,
// which may be in the help language, and slowed pronunciation clips never qualify.
// The server accepts only these same clip kinds (backend/app/lesson_dictation.py).
// Five lines a round, one photo of all of them (user request 2026-12-05, was three
// lines with a photo each); the learner may ask for another five.
export const DICTATION_ITEM_COUNT = 5;
const DICTATION_PURPOSE = /^(prompt|answer|prompt-turn-\d+)$/;
const DICTATION_MODES = new Set(['prompt']);
const MAX_WORDS = 9;

export type DictationItem = { slideId: string; asset: CourseAudioAsset; text: string };

const normalized = (text: string) => text.toLocaleLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();
const wordCount = (text: string) => normalized(text).split(' ').filter(Boolean).length;

/** Every taught, recorded line of the lesson that a learner could write down. */
export function dictationCandidates(lesson: Lesson): DictationItem[] {
  const seen = new Set<string>();
  const items: DictationItem[] = [];
  for (const card of lesson.cards) {
    for (const asset of card.audio_assets ?? []) {
      const text = asset.text?.trim() ?? '';
      const key = normalized(text);
      if (!DICTATION_PURPOSE.test(asset.purpose) || !DICTATION_MODES.has(asset.mode)) continue;
      if (!key || text.includes('_') || wordCount(text) > MAX_WORDS || seen.has(key)) continue;
      seen.add(key);
      items.push({ slideId: card.slide_id, asset, text });
    }
  }
  return items;
}

/**
 * One round: up to five lines in lesson order. Lines not yet dictated (`used` holds
 * asset ids) come first, sentences before single words; a round that runs out of new
 * lines is topped up with ones already dictated, so every round has five when the
 * lesson does.
 */
export function pickDictationItems(lesson: Lesson, random: () => number = Math.random, count = DICTATION_ITEM_COUNT,
  used: ReadonlySet<string> = new Set()): DictationItem[] {
  const candidates = dictationCandidates(lesson);
  const shuffle = (items: DictationItem[]) => items.map(item => ({ item, order: random() }))
    .sort((a, b) => a.order - b.order).map(entry => entry.item);
  const preferred = (items: DictationItem[]) => [...shuffle(items.filter(item => wordCount(item.text) >= 3)),
    ...shuffle(items.filter(item => wordCount(item.text) < 3))];
  const pool = [...preferred(candidates.filter(item => !used.has(item.asset.id))),
    ...preferred(candidates.filter(item => used.has(item.asset.id)))];
  const chosen = new Set(pool.slice(0, count));
  return candidates.filter(item => chosen.has(item));
}
