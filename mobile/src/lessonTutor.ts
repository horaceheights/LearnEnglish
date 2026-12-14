import type { Lesson, LessonCard } from './types';

// Every canonical lesson inherits the tutor; the server validates its ID/revision.
// The tutor explains in the learner's help language in every course (user decision
// 2026-12-14). This module has no runtime imports, so its few phrases live here.
export type TutorHelpLanguage = 'es' | 'en' | 'de' | 'fr';
const TUTOR_PHRASES = {
  suggestions: {
    es: ['Explica la gramática más a fondo', 'Dame otro ejemplo', 'Explícalo más fácil'],
    en: ['Explain the grammar in more depth', 'Give me another example', 'Explain it more simply'],
    de: ['Erkläre die Grammatik genauer', 'Gib mir noch ein Beispiel', 'Erkläre es einfacher'],
    fr: ['Explique la grammaire plus en détail', 'Donne-moi un autre exemple', 'Explique-le plus simplement'],
  },
  why: {
    es: '¿Por qué mi respuesta es correcta o incorrecta?', en: 'Why is my answer right or wrong?',
    de: 'Warum ist meine Antwort richtig oder falsch?', fr: 'Pourquoi ma réponse est-elle juste ou fausse ?',
  },
  hint: {
    es: 'Dame una pista para esta tarjeta, sin decirme cuál elegir.', en: 'Give me a hint for this card without telling me which one to choose.',
    de: 'Gib mir einen Hinweis zu dieser Karte, ohne mir zu sagen, was ich wählen soll.', fr: 'Donne-moi un indice pour cette carte, sans me dire laquelle choisir.',
  },
  timeout: {
    es: 'La conexión tardó demasiado. Inténtalo otra vez.', en: 'The connection took too long. Try again.',
    de: 'Die Verbindung hat zu lange gedauert. Versuch es noch einmal.', fr: 'La connexion a pris trop de temps. Réessaie.',
  },
  failed: {
    es: 'No pudimos conectar con el tutor.', en: 'We couldn’t reach the tutor.',
    de: 'Wir konnten den Tutor nicht erreichen.', fr: 'Impossible de joindre le tuteur.',
  },
  offline: {
    es: 'No pudimos conectar con el tutor. Revisa tu conexión e inténtalo otra vez.', en: 'We couldn’t reach the tutor. Check your connection and try again.',
    de: 'Wir konnten den Tutor nicht erreichen. Prüfe deine Verbindung und versuch es noch einmal.', fr: 'Impossible de joindre le tuteur. Vérifie ta connexion et réessaie.',
  },
  signIn: {
    es: 'Inicia sesión para hablar con el tutor.', en: 'Sign in to talk to the tutor.',
    de: 'Melde dich an, um mit dem Tutor zu sprechen.', fr: 'Connecte-toi pour parler au tuteur.',
  },
  signInAgain: {
    es: 'Vuelve a iniciar sesión para hablar con el tutor.', en: 'Sign in again to talk to the tutor.',
    de: 'Melde dich erneut an, um mit dem Tutor zu sprechen.', fr: 'Reconnecte-toi pour parler au tuteur.',
  },
  busy: {
    es: 'El tutor está ocupado. Espera un momento e inténtalo otra vez.', en: 'The tutor is busy. Wait a moment and try again.',
    de: 'Der Tutor ist gerade beschäftigt. Warte kurz und versuch es noch einmal.', fr: 'Le tuteur est occupé. Attends un instant et réessaie.',
  },
} as const;
/** The web app's tutor (Spanish only) still reads this list. */
export const TUTOR_SUGGESTIONS = TUTOR_PHRASES.suggestions.es;
export type TutorPhrase = Exclude<keyof typeof TUTOR_PHRASES, 'suggestions'>;
export function tutorPhrase(language: TutorHelpLanguage | undefined, phrase: TutorPhrase): string {
  return TUTOR_PHRASES[phrase][language || 'es'];
}
export function tutorSuggestions(language?: TutorHelpLanguage): readonly string[] {
  return TUTOR_PHRASES.suggestions[language || 'es'];
}
export type TutorContext = {
  lesson_id: string; slide_id: string; content_revision: number; selected_option_ids: string[];
  mission_cue_index?: number; mission_target_id?: string;
  /** Apps from before 2026-12-14 sent none; the server then explains in Spanish. */
  help_language?: TutorHelpLanguage;
};
export type TutorMissionFocus = { slide_id: string; cue_index: number; target_id?: string };
export type TutorMessage = { role: 'user' | 'assistant'; content: string };
export type TutorTransport = (context: TutorContext, message: string, history: TutorMessage[], signal: AbortSignal) => Promise<{ reply: string }>;

export function tutorCardContext(lesson: Lesson, card: LessonCard, result: 'correct' | 'wrong' | null, selected: string[], mission?: TutorMissionFocus | null, helpLanguage: TutorHelpLanguage = 'es'): TutorContext {
  const focus = card.mission_game && !['voice-gate', 'conversation-decision'].includes(card.mission_game.kind) && mission?.slide_id === card.slide_id ? mission : null;
  return { lesson_id: lesson.id, slide_id: card.slide_id || '', content_revision: lesson.content_revision,
    selected_option_ids: result && !focus ? selected.filter(Boolean) : [],
    ...(focus ? { mission_cue_index: focus.cue_index, ...(focus.target_id ? { mission_target_id: focus.target_id } : {}) } : {}),
    help_language: helpLanguage };
}

export function tutorSubmittedAnswer(card: LessonCard, context: TutorContext) {
  const target = context.mission_target_id && card.mission_game?.targets.find(item => item.id === context.mission_target_id);
  const ids = target ? target.accepted_option_ids : context.selected_option_ids;
  return ids.map(id => card.options.find(option => option.id === id)?.label || '').join(target ? ' / ' : ' ');
}

export function tutorContextKey(context: TutorContext) {
  return JSON.stringify(context);
}

export function tutorOpeningQuestion(context: TutorContext) {
  return tutorPhrase(context.help_language, context.selected_option_ids.length || context.mission_target_id ? 'why' : 'hint');
}
