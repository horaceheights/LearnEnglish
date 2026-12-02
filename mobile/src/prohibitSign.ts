import photoProhibitions from './photoProhibitions.json';
import type { LessonCard, MissionGameCue } from './types';

/**
 * The prohibit sign (user decision, 2026-12-01): when a line tells someone not to do something
 * (*Don't swim in the lake.*, *No comas en el salón.*), a large, see-through red circle with a
 * slash is drawn over the forbidden action in the photo, never over a face, and blinks with a
 * two-part "baang, baaang" buzzer that plays before the voice and never over it. It shows only
 * with its own line: on a Learn photo while its card is up, and in a mission only while that
 * target's rule is the clue, so it never hints at an answer before the rule is heard.
 */

/** Centre and radius as fractions of the complete 3:2 photo; `r` is a fraction of its width. */
export type ProhibitAnchor = { x: number; y: number; r: number };
export type PhotoProhibitionRecord = { sha256: string; observed: string; signs: Record<string, ProhibitAnchor> };
export type PhotoProhibitionRegistry = { version: number; description: string; photos: Record<string, PhotoProhibitionRecord> };

const REGISTRY = photoProhibitions as PhotoProhibitionRegistry;

/** The key of a Learn photo's single sign; mission signs use their target ids. */
export const LINE_SIGN = 'line';

/**
 * The two blasts of `rule-buzz-v1.mp3`, measured from the reviewed file: the sign lights up for
 * each one. The voice starts once both have rung out.
 */
export const RULE_BUZZ_HITS = [{ at: 0, length: 330 }, { at: 520, length: 530 }] as const;
export const PROHIBIT_LEAD_MS = 1350;

const ENGLISH_PROHIBITION = /^(Don't|Do not)\s+(?!forget\b)\p{L}/u;
// Spanish negative commands use the subjunctive: No nades, No escribas, No te sientes, No uses.
// *No puedes cruzar aquí.* says what is impossible rather than giving a command, so *poder* is left out.
const SPANISH_PROHIBITION = /^No\s+(?:te\s+|se\s+|lo\s+|la\s+)?(?!pued)\p{L}+(?:es|as|éis|áis)(?![\p{L}])/u;

/**
 * Whether a line forbids an action. *Don't forget your passport!* is a reminder, not a rule, and
 * a crossed-out passport would say the opposite, so it never gets a sign.
 */
export function isProhibitionLine(text: string | null | undefined): boolean {
  const line = (text ?? '').trim().replace(/^¡/, '');
  return ENGLISH_PROHIBITION.test(line) || SPANISH_PROHIBITION.test(line);
}

export function prohibitAnchor(imageUrl: string | null | undefined, key: string): ProhibitAnchor | null {
  if (!imageUrl) return null;
  return REGISTRY.photos[imageUrl]?.signs[key] ?? null;
}

type LearnCard = Pick<LessonCard, 'stage' | 'audio_text' | 'answer_audio_text' | 'prompt' | 'mission_game'>
  & { options?: Array<{ image_url?: string | null }> | null };

/** A Learn card's single photo gets its sign when the card's line is a rule and the photo is registered. */
export function learnProhibitSign(card: LearnCard | null | undefined): { imageUrl: string; anchor: ProhibitAnchor } | null {
  if (!card || card.mission_game || card.stage !== 'Learn' || card.options?.length !== 1) return null;
  const imageUrl = card.options[0]?.image_url ?? '';
  const line = card.audio_text || card.answer_audio_text || card.prompt;
  if (!isProhibitionLine(line)) return null;
  const anchor = prohibitAnchor(imageUrl, LINE_SIGN);
  return anchor ? { imageUrl, anchor } : null;
}

/** A mission clue gets its sign when the clue is a rule and its target is registered on the scene photo. */
export function missionProhibitSign(
  card: Pick<LessonCard, 'prompt_image_url'> | null | undefined,
  cue: Pick<MissionGameCue, 'text' | 'target_id'> | null | undefined,
): ProhibitAnchor | null {
  if (!card || !cue || !isProhibitionLine(cue.text)) return null;
  return prohibitAnchor(card.prompt_image_url, cue.target_id);
}
