import {
  GENERAL_SECTION_VOICES,
  LESSON_SECTION_VOICES,
  type SectionHostStage,
  type SectionHostVoice,
} from './sectionHostVoices';
import type { UiLanguage } from './uiText';

export type { SectionHostStage, SectionHostVoice } from './sectionHostVoices';

/**
 * What the squirrel says before a section (user decision 2026-12-25): the lesson's
 * own message where one was recorded, otherwise the general one in the help language.
 */
export function sectionHostVoice(lessonId: string, stage: string, language: UiLanguage): SectionHostVoice | null {
  const own = language === 'es' ? LESSON_SECTION_VOICES[lessonId]?.[stage as SectionHostStage] : undefined;
  return own ?? GENERAL_SECTION_VOICES[language][stage as SectionHostStage] ?? null;
}

export type HostWord = {
  text: string;
  /** Second the voice reaches it. */
  start: number;
  /** A word of the studied language. */
  studied: boolean;
  /** Which sentence it belongs to; the squirrel changes pose with the sentence. */
  sentence: number;
};

export function hostWords(voice: SectionHostVoice): HostWord[] {
  let studied = false;
  let sentence = 0;
  return voice.text.split(' ').map((marked, index) => {
    if (marked.includes('{')) studied = true;
    const word = { text: marked.replace(/[{}]/g, ''), start: voice.starts[index], studied, sentence };
    if (marked.includes('}')) studied = false;
    if (/[.!?]$/.test(word.text)) sentence += 1;
    return word;
  });
}

/** The word being said at `seconds`, or -1 before the first one. */
export function hostWordAt(words: readonly HostWord[], seconds: number) {
  let current = -1;
  while (current + 1 < words.length && words[current + 1].start <= seconds) current += 1;
  return current;
}
