import type { AudioSource } from 'expo-audio';

import type { UiLanguage } from '../uiText';

/**
 * The squirrel's spoken invitation to the dictation, in the learner's help language
 * (user request 2026-12-04). ElevenLabs eleven_v4, seed 1101, tag `[cheerful and
 * encouraging]`, read by each language's male co-teacher narrator: Enrique (es),
 * Eric (en), German Narration (de), Nicolas (fr). DictationOffer shows the same words.
 *
 * es: ¡Vamos al siguiente nivel! Si tienes libreta y lápiz a la mano, vamos a hacer
 *     un dictado: escribes lo que escuchas, le tomas una foto y yo lo califico.
 */
export const DICTATION_INVITE_AUDIO: Readonly<Record<UiLanguage, AudioSource>> = {
  es: require('../../assets/dictation/invite-es-v1.mp3'),
  en: require('../../assets/dictation/invite-en-v1.mp3'),
  de: require('../../assets/dictation/invite-de-v1.mp3'),
  fr: require('../../assets/dictation/invite-fr-v1.mp3'),
};
