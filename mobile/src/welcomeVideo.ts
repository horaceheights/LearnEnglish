import times from './generated/welcome-video.json';
import type { TargetLanguage, UiLanguage } from './uiText';

// Neo's welcome video (user decision 2026-12-30, docs/product/project-guardrails.md,
// "Welcome video"). scripts/build_welcome_video.py makes the videos and the times.

/** The help languages with a recording: Mexican Spanish and American English. */
export type WelcomeLanguage = 'es' | 'en';
export type WelcomeChapterId =
  'hello' | 'method' | 'sections' | 'dictation' | 'mistakes' | 'tutor' | 'tips' | 'plan' | 'start';

export type WelcomeChapter = {
  id: WelcomeChapterId;
  /** Seconds into the language's one video. */
  start: number;
  end: number;
  /** The second each picture of the chapter is named. */
  cues: Record<string, number>;
  /** What Neo says, a line at a time: each word and the second he says it. */
  captions: [string, number][][];
};

const CHAPTERS = times as unknown as Record<WelcomeLanguage, WelcomeChapter[]>;

/** Null for a help language without a recording: that learner never sees the video. */
export function welcomeLanguage(help: UiLanguage | null | undefined): WelcomeLanguage | null {
  return help === 'es' || help === 'en' ? help : null;
}

export function welcomeChapters(language: WelcomeLanguage): readonly WelcomeChapter[] {
  return CHAPTERS[language];
}

/** The chapter playing at `seconds`; the last one stays when the video is over. */
export function chapterAt(chapters: readonly WelcomeChapter[], seconds: number) {
  const next = chapters.findIndex(chapter => seconds < chapter.end);
  return next < 0 ? chapters.length - 1 : next;
}

/** The line on screen at `seconds`: it stays until the next one begins. */
export function captionAt(chapter: Pick<WelcomeChapter, 'captions'>, seconds: number) {
  let current = 0;
  while (current + 1 < chapter.captions.length && chapter.captions[current + 1][0][1] <= seconds) current += 1;
  return current;
}

/** The example of a first lesson in each studied language. */
export const WELCOME_EXAMPLE: Record<TargetLanguage, { boy: string; girl: string; question: Partial<Record<WelcomeLanguage, string>> }> = {
  en: { boy: 'A boy', girl: 'A girl', question: { es: '¿Por qué se dice “a”?' } },
  es: { boy: 'Un niño', girl: 'Una niña', question: { en: 'Why “una” and not “un”?' } },
  de: { boy: 'Ein Junge', girl: 'Ein Mädchen', question: { en: 'Why “ein” and not “eine”?', es: '¿Por qué “ein” y no “eine”?' } },
  fr: { boy: 'Un garçon', girl: 'Une fille', question: { en: 'Why “une” and not “un”?', es: '¿Por qué “une” y no “un”?' } },
  it: { boy: 'Un bambino', girl: 'Una bambina', question: { en: 'Why “una” and not “un”?', es: '¿Por qué “una” y no “un”?' } },
  pt: { boy: 'Um menino', girl: 'Uma menina', question: { en: 'Why “uma” and not “um”?', es: '¿Por qué “uma” y no “um”?' } },
};

type Pair = readonly [title: string, detail: string];

export type WelcomeCopy = {
  neo: string; skip: string; play: string; pause: string; previous: string; next: string; replay: string;
  startCourse: string; backToProfile: string; chapter: string;
  boy: string; girl: string; nowYou: string;
  learn: Pair; recognize: Pair; listen: Pair; speak: Pair; complete: Pair;
  dictation: string; optional: string; pencil: string; write: string; photo: string; remember: Pair;
  more: Pair;
  ai: string; tutor: string; paused: string; example: string; easier: string; grammar: string; score: string;
  tipDaily: Pair; tipSpeak: Pair; tipReplay: Pair;
  minutes: (count: number) => string; days: (count: number) => string; week: readonly string[]; streak: Pair; profile: Pair;
  call: Pair;
  card: Pair; watch: string;
};

// Kept here, not in uiText: this copy goes with the recordings, which exist in two languages.
export const WELCOME_COPY: Record<WelcomeLanguage, WelcomeCopy> = {
  es: {
    neo: 'Neo · IA', skip: 'Saltar', play: 'Reproducir', pause: 'Pausar', previous: 'Parte anterior', next: 'Parte siguiente',
    replay: 'Ver otra vez', startCourse: 'Empezar mi primera lección', backToProfile: 'Volver a mi perfil', chapter: 'Parte {n} de {total}',
    boy: 'Un niño', girl: 'Una niña', nowYou: 'Ahora tú',
    learn: ['Aprende', 'Miras y escuchas lo nuevo'], recognize: ['Reconoce', 'Eliges una imagen o un texto'],
    listen: ['Escucha', 'Entrenas el oído'], speak: ['Habla', 'Lo dices en voz alta'], complete: ['Completa', 'Armas tus propias frases'],
    dictation: 'Reto extra: dictado', optional: 'Opcional', pencil: 'Papel y lápiz', write: 'Escucha y escribe', photo: 'Toma una foto',
    remember: ['Escribir ayuda a recordar', 'Las palabras se quedan en tu mente'],
    more: ['Saber más', 'El tutor te explica por qué'],
    ai: 'IA', tutor: 'Tutor IA', paused: 'Lección en pausa', example: 'Dame otro ejemplo', easier: 'Explícalo más fácil',
    grammar: 'Explica la gramática más a fondo', score: 'Preguntar no cambia tu puntuación',
    tipDaily: ['Un poquito cada día', 'Vale más que mucho en un solo día'], tipSpeak: ['Habla en voz alta', 'Aunque te dé pena'],
    tipReplay: ['Repite el audio', 'Todas las veces que quieras'],
    minutes: count => `${count} min al día`, days: count => `${count} ${count === 1 ? 'día' : 'días'} por semana`,
    week: ['L', 'M', 'M', 'J', 'V', 'S', 'D'], streak: ['Tu racha', 'Crece cada día que cumples tu meta'],
    profile: ['Tu perfil', 'Cambia tu plan cuando quieras'],
    call: ['Videollamada con Neo', 'Se abre al terminar la Unidad 1'],
    card: ['Cómo funciona Neoglot', 'Neo te lo explica en 2 minutos.'], watch: 'Ver video',
  },
  en: {
    neo: 'Neo · AI', skip: 'Skip', play: 'Play', pause: 'Pause', previous: 'Previous part', next: 'Next part',
    replay: 'Watch again', startCourse: 'Start my first lesson', backToProfile: 'Back to my profile', chapter: 'Part {n} of {total}',
    boy: 'A boy', girl: 'A girl', nowYou: 'Now you',
    learn: ['Learn', 'You see and hear what’s new'], recognize: ['Recognize', 'You choose a picture or a text'],
    listen: ['Listen', 'You train your ear'], speak: ['Speak', 'You say it out loud'], complete: ['Complete', 'You build your own sentences'],
    dictation: 'Bonus challenge: dictation', optional: 'Optional', pencil: 'Pencil and paper', write: 'Listen and write', photo: 'Take a photo',
    remember: ['Writing helps you remember', 'The words stick in your mind'],
    more: ['Learn more', 'The tutor explains why'],
    ai: 'AI', tutor: 'AI tutor', paused: 'Lesson paused', example: 'Give me another example', easier: 'Explain it more simply',
    grammar: 'Explain the grammar in more depth', score: 'Asking doesn’t change your score',
    tipDaily: ['A little every day', 'Better than a lot in one day'], tipSpeak: ['Speak out loud', 'Even if you feel shy'],
    tipReplay: ['Replay the audio', 'As many times as you want'],
    minutes: count => `${count} min a day`, days: count => `${count} ${count === 1 ? 'day' : 'days'} a week`,
    week: ['M', 'T', 'W', 'T', 'F', 'S', 'S'], streak: ['Your streak', 'It grows every day you meet your goal'],
    profile: ['Your profile', 'Change your plan whenever you like'],
    call: ['Video call with Neo', 'It opens when you finish Unit 1'],
    card: ['How Neoglot works', 'Neo explains it in 2 minutes.'], watch: 'Watch video',
  },
};
