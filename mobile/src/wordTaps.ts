import { WORD_SPANISH, WORD_TAP_LESSONS } from './wordMeanings';

/** One stretch of a sentence: a word that can be tapped (`word`), or the text between words. */
export type WordTapPart = { text: string; start: number; word?: string; spanish?: string };

const wordsOf = (text: string): string[] => text.toLocaleLowerCase('es').match(/\p{L}+/gu) ?? [];

/** Words can be tapped where every one has a recording and a meaning: today English A1 Unit 1, with Spanish help. */
export function lessonHasWordTaps(lessonId: string, helpLanguage: string): boolean {
  return helpLanguage === 'es' && WORD_TAP_LESSONS.has(lessonId);
}

/**
 * Each word with its Spanish in this sentence. The form comes from the card's own translation, read left to
 * right, so `The` is "la" in "La hija y el gato" and `They` is "ellas" beside "Ellas son amigas". Spanish may
 * leave a word out ("Son los padres"); then the form already used in the sentence, or the first one, is shown.
 */
export function wordTapParts(sentence: string, translation: string): WordTapPart[] {
  const spanishWords = wordsOf(translation);
  const used = new Set<number>();
  const parts: WordTapPart[] = [];
  const expression = /\p{L}+(?:[’']\p{L}+)*|[^\p{L}]+/gu;
  let match: RegExpExecArray | null;
  while ((match = expression.exec(sentence))) {
    const word = match[0].toLowerCase().replace(/’/g, "'");
    const forms = Object.prototype.hasOwnProperty.call(WORD_SPANISH, word) ? WORD_SPANISH[word] : null;
    if (!forms) {
      parts.push({ text: match[0], start: match.index });
      continue;
    }
    const at = spanishWords.findIndex((spanish, index) => !used.has(index) && forms.includes(spanish));
    if (at >= 0) used.add(at);
    const spanish = at >= 0 ? spanishWords[at] : forms.find((form) => spanishWords.includes(form)) ?? forms[0];
    parts.push({ text: match[0], start: match.index, word, spanish });
  }
  // A card about one word keeps its authored meaning, such as "Ellos / Ellas".
  const only = parts.filter((part) => /\p{L}/u.test(part.text));
  if (only.length === 1 && only[0].word && translation.includes('/')) only[0].spanish = translation.trim();
  return parts;
}
