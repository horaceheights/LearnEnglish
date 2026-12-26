// Look-alike words (user request 2026-12-26): "Wir reden." was read as "We are
// reading." A Learn card whose word looks like a different word in the learner's
// help language says so under its translation: “reden” = to talk, not to read.
// Data only, keyed by course language, help language and the exact Learn sentence,
// so every lesson that teaches the sentence shows it. Only type imports.
import type { Lesson } from './types';
import type { TargetLanguage, UiLanguage } from './uiText';

/** [the word on the card, what it means, the word it is mistaken for] */
type LookAlike = readonly [word: string, means: string, not: string];

export const LEARN_LOOK_ALIKES: Partial<Record<TargetLanguage, Partial<Record<UiLanguage, Record<string, LookAlike>>>>> = {
  de: { en: {
    'Ein Kind': ['Kind', 'child', 'kind'],
    'Sie reden.': ['reden', 'to talk', 'to read'],
    'Wir reden.': ['reden', 'to talk', 'to read'],
    'Wer ist er?': ['wer', 'who', 'where'],
    'Wo ist das Handy?': ['wo', 'where', 'who'],
    'Ein Handy': ['Handy', 'phone', 'handy'],
    'Groß': ['groß', 'big', 'gross'],
    'Eine Wand': ['Wand', 'wall', 'wand'],
    'Ein Boot': ['Boot', 'boat', 'boot'],
    'Ein Rock': ['Rock', 'skirt', 'rock'],
    'Eine Hose': ['Hose', 'pants', 'hose'],
    'Ein Hut': ['Hut', 'hat', 'hut'],
    'Ein See': ['der See', 'lake', 'sea'],
  } },
  fr: { en: {
    'Un chat': ['chat', 'cat', 'chat'],
    'Un magasin': ['magasin', 'store', 'magazine'],
    'Un crayon': ['crayon', 'pencil', 'crayon'],
    'Un médecin': ['médecin', 'doctor', 'medicine'],
    'Le salon': ['salon', 'living room', 'hair salon'],
    'Du raisin': ['raisin', 'grapes', 'raisins'],
    'Du pain': ['pain', 'bread', 'pain'],
    'Un coin': ['coin', 'corner', 'coin'],
    'Un plan': ['plan', 'map', 'plan'],
    'Une robe': ['robe', 'dress', 'robe'],
    'Une veste': ['veste', 'jacket', 'vest'],
    'Un pull': ['pull', 'sweater', 'pull'],
    'Un ballon': ['ballon', 'ball', 'balloon'],
  } },
  it: { en: {
    'I genitori': ['genitori', 'parents', 'janitors'],
    'Un cane': ['cane', 'dog', 'cane'],
    'La camera da letto': ['camera', 'room', 'camera'],
    'Dare': ['dare', 'give', 'dare'],
    'Il pavimento': ['pavimento', 'floor', 'pavement'],
    'Le scale': ['scale', 'stairs', 'scale'],
    'Sale': ['sale', 'salt', 'sale'],
    'Un angolo': ['angolo', 'corner', 'angle'],
    'Un palazzo': ['palazzo', 'building', 'palace'],
    'Un vestito': ['vestito', 'dress', 'vest'],
    'Che tempo fa oggi? Fa caldo.': ['caldo', 'hot', 'cold'],
    'Una partita': ['partita', 'game', 'party'],
  } },
  pt: { en: {
    'O quarto': ['quarto', 'bedroom', 'quarter'],
    'Uma parede': ['parede', 'wall', 'parade'],
    'Sopa': ['sopa', 'soup', 'soap'],
    'A roupa': ['roupa', 'clothes', 'rope'],
    'Um shopping': ['shopping', 'mall', 'shopping'],
    'Uma passagem': ['passagem', 'ticket', 'passage'],
    'Bravo': ['bravo', 'angry', 'bravo'],
    'Um time': ['time', 'team', 'time'],
    'Uma partida': ['partida', 'game', 'party'],
  } },
  es: { en: {
    'Once': ['once', 'eleven', 'once'],
    'Dar': ['dar', 'give', 'dare'],
    'La ropa': ['ropa', 'clothes', 'rope'],
    'Pan': ['pan', 'bread', 'pan'],
    'Sopa': ['sopa', 'soup', 'soap'],
    'Un vaso': ['vaso', 'glass', 'vase'],
    'Un pastel': ['pastel', 'cake', 'pastel'],
    'Una parada de autobús': ['parada', 'stop', 'parade'],
    'Los pies': ['pies', 'feet', 'pies'],
    'Un partido': ['partido', 'game', 'party'],
    'Ana tiene el pelo largo.': ['largo', 'long', 'large'],
  } },
  en: { es: {
    'The parents': ['parents', 'padres', 'parientes'],
    'Red': ['red', 'rojo', 'red'],
    'A table': ['table', 'mesa', 'tabla'],
    'Come': ['come', 'venir', 'comer'],
    'The floor': ['floor', 'piso', 'flor'],
    'Salad': ['salad', 'ensalada', 'salada'],
    'A cup': ['cup', 'taza', 'copa'],
    'A library': ['library', 'biblioteca', 'librería'],
    'Diego runs once a week.': ['once', 'una vez', 'once (11)'],
    'Diego is quiet.': ['quiet', 'callado', 'quieto'],
  } },
};

const NOT: Partial<Record<UiLanguage, string>> = { en: 'not', es: 'no' };

export function learnWordHint(prompt: string, target: TargetLanguage | null, help: UiLanguage): string {
  const entry = target && LEARN_LOOK_ALIKES[target]?.[help]?.[prompt.trim()];
  return entry && NOT[help] ? `“${entry[0]}” = ${entry[1]}, ${NOT[help]} ${entry[2]}` : '';
}

// The hint adds a second line to read, so its card keeps the translation up for at
// least four seconds instead of two.
const HINT_PREVIEW_MS = 4000;

/** The lesson with `word_hint` on each Learn card that teaches a look-alike word. */
export function withLearnWordHints<T extends Lesson>(lesson: T, target: TargetLanguage | null, help: UiLanguage): T {
  let changed = false;
  const cards = lesson.cards.map(card => {
    const hint = card.stage === 'Learn' ? learnWordHint(card.prompt, target, help) : '';
    if (!hint) return card;
    changed = true;
    return { ...card, word_hint: hint, learn_translation_preview_ms: Math.max(card.learn_translation_preview_ms ?? 0, HINT_PREVIEW_MS) };
  });
  return changed ? { ...lesson, cards } : lesson;
}
