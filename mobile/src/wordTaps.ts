import { speechTokens } from './pronunciationEngine';
import type { TargetLanguage } from './uiText';
import { targetLanguageForLesson } from './uiLanguage';
import { WORD_MEANINGS } from './wordMeanings';

/** One stretch of a sentence: a word that can be tapped (`word`), or the text between words. */
export type WordTapPart = { text: string; start: number; word?: string; meaning?: string };
/** The language a lesson teaches and the one its translations are in. */
export type WordLanguages = { target: TargetLanguage; help: string };

const wordsOf = (text: string): string[] => text.toLowerCase().match(/\p{L}+/gu) ?? [];

/** Words can be tapped in every course, in each help language that has their meanings; null anywhere else. */
export function lessonWordLanguages(lessonId: string, help: string): WordLanguages | null {
  const target = targetLanguageForLesson(lessonId);
  return target && WORD_MEANINGS[target]?.[help] ? { target, help } : null;
}

/** In English `a.m.`, `p.m.` and `T-shirt` are said as one word; everything else is split at its letters. */
const ENGLISH_WORDS = /[ap]\.m\.?|T-shirt(?!\p{L})|\p{L}+(?:[’']\p{L}+)*|[^\p{L}]+/giu;
/** Elsewhere a hyphen joins one word too: `grand-mère`, `segunda-feira`, `est-il`. */
const OTHER_WORDS = /\p{L}+(?:[’'-]\p{L}+)*|[^\p{L}]+/giu;

/** The forms of one word, longest first, each with its words in lower case. */
const formWords = new Map<string, Array<{ form: string; words: string[] }>>();
function formsOf(word: string, { target, help }: WordLanguages) {
  const key = `${target}:${help}:${word}`;
  let forms = formWords.get(key);
  if (!forms) {
    forms = WORD_MEANINGS[target][help][word].map((form) => ({ form, words: wordsOf(form) }))
      .sort((one, other) => other.words.length - one.words.length);
    formWords.set(key, forms);
  }
  return forms;
}

/**
 * Each word with its meaning in this sentence. The form comes from the card's own translation, read left to
 * right, so `The` is "la" in "La hija y el gato" and `They` is "ellas" beside "Ellas son amigas". A form can be
 * several words, such as "al lado" for `next`. The translation may leave a word out ("Son los padres"); then the form
 * already used in the sentence, or the first one, is shown.
 */
export function wordTapParts(sentence: string, translation: string, languages: WordLanguages): WordTapPart[] {
  const meanings = WORD_MEANINGS[languages.target]?.[languages.help] ?? {};
  const translatedWords = wordsOf(translation);
  const used = new Set<number>();
  const holds = (words: string[], at: number, free: boolean) => words.length > 0
    && words.every((word, index) => translatedWords[at + index] === word && !(free && used.has(at + index)));
  const parts: WordTapPart[] = [];
  const expression = new RegExp(languages.target === 'en' ? ENGLISH_WORDS : OTHER_WORDS);
  let match: RegExpExecArray | null;
  while ((match = expression.exec(sentence))) {
    const text = match[0].toLowerCase().replace(/’/g, "'");
    const word = /^[ap]\.m$/.test(text) ? `${text}.` : text;
    if (!Object.prototype.hasOwnProperty.call(meanings, word)) {
      parts.push({ text: match[0], start: match.index });
      continue;
    }
    const forms = formsOf(word, languages);
    let meaning = '';
    for (let at = 0; at < translatedWords.length && !meaning; at += 1) {
      const found = forms.find((entry) => holds(entry.words, at, true));
      if (!found) continue;
      meaning = found.form;
      found.words.forEach((_, index) => used.add(at + index));
    }
    meaning ||= meanings[word].find((form) => {
      const words = wordsOf(form);
      return translatedWords.some((_, at) => holds(words, at, false));
    }) ?? meanings[word][0];
    parts.push({ text: match[0], start: match.index, word, meaning });
  }
  // A card about one word keeps its authored meaning, such as "Ellos / Ellas".
  const only = parts.filter((part) => /\p{L}/u.test(part.text));
  if (only.length === 1 && only[0].word && translation.includes('/')) only[0].meaning = translation.trim();
  return parts;
}

/** The part each spoken word of the grader belongs to: `l'après-midi` is graded as two and said as one. */
export function partOfSpokenWord(parts: readonly WordTapPart[], index: number): WordTapPart | undefined {
  return parts.flatMap((part) => speechTokens(part.text).map(() => part))[index];
}
