import { WORD_SPANISH, WORD_TAP_LESSONS } from './wordMeanings';

/** One stretch of a sentence: a word that can be tapped (`word`), or the text between words. */
export type WordTapPart = { text: string; start: number; word?: string; spanish?: string };

const wordsOf = (text: string): string[] => text.toLocaleLowerCase('es').match(/\p{L}+/gu) ?? [];

/** Words can be tapped where every one has a recording and a meaning: the English courses, with Spanish help. */
export function lessonHasWordTaps(lessonId: string, helpLanguage: string): boolean {
  return helpLanguage === 'es' && WORD_TAP_LESSONS.has(lessonId);
}

/** `a.m.`, `p.m.` and `T-shirt` are said as one word; everything else is split at its letters. */
const WORDS = /[ap]\.m\.?|T-shirt(?!\p{L})|\p{L}+(?:[’']\p{L}+)*|[^\p{L}]+/giu;

/** The forms of one word, longest first, each with its words in lower case. */
const formWords = new Map<string, Array<{ form: string; words: string[] }>>();
function formsOf(word: string) {
  let forms = formWords.get(word);
  if (!forms) {
    forms = WORD_SPANISH[word].map((form) => ({ form, words: wordsOf(form) }))
      .sort((one, other) => other.words.length - one.words.length);
    formWords.set(word, forms);
  }
  return forms;
}

/**
 * Each word with its Spanish in this sentence. The form comes from the card's own translation, read left to
 * right, so `The` is "la" in "La hija y el gato" and `They` is "ellas" beside "Ellas son amigas". A form can be
 * several words, such as "al lado" for `next`. Spanish may leave a word out ("Son los padres"); then the form
 * already used in the sentence, or the first one, is shown.
 */
export function wordTapParts(sentence: string, translation: string): WordTapPart[] {
  const spanishWords = wordsOf(translation);
  const used = new Set<number>();
  const holds = (words: string[], at: number, free: boolean) => words.length > 0
    && words.every((word, index) => spanishWords[at + index] === word && !(free && used.has(at + index)));
  const parts: WordTapPart[] = [];
  const expression = new RegExp(WORDS.source, WORDS.flags);
  let match: RegExpExecArray | null;
  while ((match = expression.exec(sentence))) {
    const text = match[0].toLowerCase().replace(/’/g, "'");
    const word = /^[ap]\.m$/.test(text) ? `${text}.` : text;
    if (!Object.prototype.hasOwnProperty.call(WORD_SPANISH, word)) {
      parts.push({ text: match[0], start: match.index });
      continue;
    }
    const forms = formsOf(word);
    let spanish = '';
    for (let at = 0; at < spanishWords.length && !spanish; at += 1) {
      const found = forms.find((entry) => holds(entry.words, at, true));
      if (!found) continue;
      spanish = found.form;
      found.words.forEach((_, index) => used.add(at + index));
    }
    spanish ||= WORD_SPANISH[word].find((form) => {
      const words = wordsOf(form);
      return spanishWords.some((_, at) => holds(words, at, false));
    }) ?? WORD_SPANISH[word][0];
    parts.push({ text: match[0], start: match.index, word, spanish });
  }
  // A card about one word keeps its authored meaning, such as "Ellos / Ellas".
  const only = parts.filter((part) => /\p{L}/u.test(part.text));
  if (only.length === 1 && only[0].word && translation.includes('/')) only[0].spanish = translation.trim();
  return parts;
}
