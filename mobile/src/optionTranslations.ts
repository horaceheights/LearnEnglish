import type { ChoiceOption, LessonCard } from './types';

// Every slide where the learner picks written answers (user decision 2026-11-18):
// Recognize and Listen text choices, and mission conversation decisions. Since
// 2026-12-31 each phrase has its own translate icon inside its tile, in place of one
// Traducir button in the instruction box. On demand only, before or after answering,
// it shows that phrase's authored Spanish for three seconds where the icon was.
// Completa word tiles keep their own sentence tap instead.
const TRANSLATED_CHOICE_STAGES = new Set(['Recognize', 'Listen']);

type OptionTranslationCard = Pick<LessonCard, 'stage' | 'options' | 'mission_game'>;

function writtenChoice(option: ChoiceOption) {
  return !option.image_url?.trim() && Boolean(option.label?.trim());
}

/** A slide whose answer is one of two or more written English choices. */
export function writtenChoiceCard(card?: OptionTranslationCard | null): boolean {
  return Boolean(card)
    && TRANSLATED_CHOICE_STAGES.has(card!.stage)
    && (!card!.mission_game || card!.mission_game.kind === 'conversation-decision')
    && card!.options.length >= 2
    && card!.options.every(writtenChoice);
}

/** True only when every written choice carries authored Spanish. */
export function optionTranslationsAvailable(card?: OptionTranslationCard | null): boolean {
  return writtenChoiceCard(card) && card!.options.every(option => Boolean(option.spanish_translation?.trim()));
}

export const OPTION_TRANSLATION_MAX_LINES = 3;

/** Smallest band under a phrase: the translate icon itself. */
export const OPTION_TRANSLATION_ICON_HEIGHT = 28;

/**
 * Lines the longest Spanish needs at the given width. Every tile in the bank keeps
 * that band free from the start, so tiles are equal and nothing moves or clips.
 */
export function optionTranslationLineCount(
  options: ChoiceOption[],
  textWidth: number,
  fontSize: number,
): number {
  const longest = Math.max(0, ...options.map(option => option.spanish_translation?.trim().length ?? 0));
  if (!longest) return 0;
  const charactersPerLine = Math.max(8, Math.floor(textWidth / (fontSize * 0.56)));
  return Math.min(OPTION_TRANSLATION_MAX_LINES, Math.ceil((longest * 1.1) / charactersPerLine));
}

/** Type size, lines and height of the band each tile of a bank keeps under its phrase. */
export function optionTranslationBand(options: ChoiceOption[], textWidth: number, tablet: boolean, fontScale: number) {
  const fontSize = tablet ? 20 : 15;
  const scale = Math.min(fontScale, tablet ? 1.2 : 1.15);
  const lines = optionTranslationLineCount(options, textWidth, fontSize * scale);
  return { fontSize, lines,
    height: lines ? Math.max(OPTION_TRANSLATION_ICON_HEIGHT, lines * (tablet ? 25 : 19) * scale) : 0 };
}
