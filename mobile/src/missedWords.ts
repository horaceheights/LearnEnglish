import { speechTokens } from './pronunciationEngine';
import type { PronunciationResult, WordScore } from './types';

/** With more words missed than this, hearing the whole sentence again helps more. */
export const MAX_WORDS_TO_REPEAT = 2;
/** The scoring service calls a word weak below this mark (`weak_segment_score`), even in a sentence that passes. */
export const WORD_MISSED_SCORE = 45;
/** The mark under which the result chips already ask the learner to work on a word. */
export const WORD_GOOD_SCORE = 65;

/** Each word of the sentence with its own score. Extra words the learner said never shift the others. */
export function alignedWordScores(sentence: string, result: PronunciationResult | null): Array<WordScore | null> {
  const scores = (result?.text_score?.word_score_list ?? [])
    .filter((score) => score.error_type?.toLowerCase() !== 'insertion');
  let next = 0;
  return speechTokens(sentence).map((token) => {
    const at = scores.findIndex((score, index) => index >= next && speechTokens(score.word ?? '')[0] === token);
    if (at < 0) return null;
    next = at + 1;
    return scores[at];
  });
}

/**
 * The words to practice alone after a sentence, as positions in it (user decision 2026-12-29): one or two missed
 * words are repeated by themselves. Empty means the ordinary rule applies: the sentence passed cleanly, or so much
 * of it was missed that all of it should be repeated.
 */
export function wordsToRepeat(sentence: string, result: PronunciationResult, accepted: boolean): number[] {
  const tokens = speechTokens(sentence);
  const scores = alignedWordScores(sentence, result);
  if (tokens.length < 2 || !scores.some(Boolean)) return [];
  const cutShort = new Set((result.diagnostics?.missingFinalWords ?? []).flatMap(speechTokens));
  const under = (mark: number) => tokens.flatMap((token, index) => {
    const score = scores[index];
    const quality = score?.quality_score;
    const missed = !score
      || score.error_type?.toLowerCase() === 'omission'
      || (cutShort.has(token) && (quality ?? 0) < 60)
      || (typeof quality === 'number' && quality < mark);
    return missed ? [index] : [];
  });
  let missed = under(WORD_MISSED_SCORE);
  // The sentence failed although no word is far off: practice the weakest-sounding ones.
  if (!missed.length && !accepted) missed = under(WORD_GOOD_SCORE);
  return missed.length <= MAX_WORDS_TO_REPEAT && missed.length * 2 <= tokens.length ? missed : [];
}
