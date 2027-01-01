import type { AudioSource } from 'expo-audio';

import times from '../generated/dictation-invite.json';
import type { UiLanguage } from '../uiText';
import type { WelcomeChapter, WelcomeLanguage } from '../welcomeVideo';

/** The second each step of the example dictation is named. */
export type InviteCues = {
  /** The first and second lines appear on the paper. */
  write: number; second: number;
  /** The app's camera opens over the paper, then takes the one photo. */
  camera: number; shoot: number;
  /** Both lines are ticked. */
  check: number;
};
export type InvitePhase = 'write' | 'camera' | 'checked';

export function invitePhase(cues: InviteCues, seconds: number): InvitePhase {
  return seconds >= cues.check ? 'checked' : seconds >= cues.camera ? 'camera' : 'write';
}

type NeoInvite = Pick<WelcomeChapter, 'captions' | 'end'> & {
  /** `paper`: the second sentence begins; the short invitation stops before it. */
  cues: InviteCues & { paper: number };
};
const TIMES = times as unknown as Record<WelcomeLanguage, [NeoInvite]>;

/**
 * Neo explains the dictation (user request 2026-12-31), in the two languages he is
 * recorded in. Words: scripts/dictation_invite_script.json. Videos and times:
 * scripts/build_welcome_video.py --video dictation.
 */
export const NEO_INVITES: Readonly<Record<WelcomeLanguage, NeoInvite & { video: number }>> = {
  es: { ...TIMES.es[0], video: require('../../assets/dictation/neo-invite-es-v1.mp4') },
  en: { ...TIMES.en[0], video: require('../../assets/dictation/neo-invite-en-v1.mp4') },
};

export type SquirrelInviteLanguage = Exclude<UiLanguage, WelcomeLanguage>;

/**
 * Neo has no German or French recording, so the squirrel still speaks there (user
 * request 2026-12-04): ElevenLabs eleven_v4, seed 1101, tag `[cheerful and
 * encouraging]`, by German Narration (de) and Nicolas (fr). The cues are the times
 * of these recordings' own words: write, hear, take a photo, "and I", grade.
 */
export const SQUIRREL_INVITES: Readonly<Record<SquirrelInviteLanguage, { audio: AudioSource; cues: InviteCues }>> = {
  de: { audio: require('../../assets/dictation/invite-de-v2.mp3'), cues: { write: 5.7, second: 6.58, camera: 7.36, shoot: 8.1, check: 8.94 } },
  fr: { audio: require('../../assets/dictation/invite-fr-v2.mp3'), cues: { write: 5.58, second: 6.34, camera: 6.94, shoot: 7.6, check: 8.24 } },
};
