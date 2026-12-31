import type { ChoiceOption, LessonCard } from './types';

/**
 * A line in two parts (*This one is blue, but that one is red.*) shows each picture choice as two
 * photos side by side: the first part on the left, the second on the right (user request,
 * 2026-12-29). Both keep their speaker's bubble, and a bubble moves only while its own part of the
 * line plays. Every choice moves at the same moment, so the bubbles never point at the answer.
 */
export type PairWindow = readonly [number, number];

/**
 * The part of each 3:2 photo's width that shows, at full height. The first photo is about the near
 * thing, so the far one stays out of it; the second holds the speaker, the arm and the far thing.
 */
export const PAIR_WINDOWS: readonly [PairWindow, PairWindow] = [[0.07, 0.55], [0.11, 0.88]];

/** The two photos of a pair choice in the order they are said, or null for an ordinary choice. */
export function photoPair(option: Pick<ChoiceOption, 'image_url' | 'lead_image_url'>): [string, string] | null {
  return option.lead_image_url && option.image_url ? [option.lead_image_url, option.image_url] : null;
}

/** Which part of the line is playing now: 0, 1, or null when none is. */
export function playingPart(card: Pick<LessonCard, 'audio_turns'>, playingTurnImageUrl?: string | null): number | null {
  if (!playingTurnImageUrl) return null;
  const part = (card.audio_turns ?? []).findIndex(turn => turn.image_url === playingTurnImageUrl);
  return part < 0 ? null : part;
}
