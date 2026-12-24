import AsyncStorage from '@react-native-async-storage/async-storage';
import { AccessibilityInfo, AppState } from 'react-native';
import { createAudioPlayer, setAudioModeAsync, type AudioSource } from 'expo-audio';

import { captureDiagnosticError } from './diagnostics';
import { LAUNCH_SETTLE_MS, LAUNCH_SOUND_AT_MS, LAUNCH_TIMELINE } from './launchTimeline';
import { TARGET_ORDER } from './learnerLanguages';
import type { TargetLanguage } from './uiText';

/**
 * The launch sound (user request 2026-12-07): one finished track per studied
 * language. Each has a sound for every element of the launch screen, an
 * excited "Welcome to Neoglot!" in that language, then "Hello! Hola! Hallo!
 * Bonjour!" as the words turn on screen. scripts/build_launch_sound.py mixes
 * them on the moments of launchTimeline.ts.
 */
export const LAUNCH_SOUNDS: Record<TargetLanguage, AudioSource> = {
  en: require('../assets/launch/sound/launch-en-v1.mp3'),
  es: require('../assets/launch/sound/launch-es-v1.mp3'),
  de: require('../assets/launch/sound/launch-de-v1.mp3'),
  fr: require('../assets/launch/sound/launch-fr-v1.mp3'),
  it: require('../assets/launch/sound/launch-it-v1.mp3'),
  pt: require('../assets/launch/sound/launch-pt-v1.mp3'),
};

const LANGUAGE_KEY = 'neoglot-launch-language-v1';
// A start this little behind the opening is not noticed, so the track plays from its first sound.
const UNNOTICED_MS = 150;
const TRACK_MS = LAUNCH_TIMELINE.end + LAUNCH_SETTLE_MS - LAUNCH_SOUND_AT_MS;

const pause = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, Math.max(0, ms)); });
let asked = false;

/** Keeps the language the learner studies now, so the next cold start welcomes them in it. */
export function rememberLaunchLanguage(target: TargetLanguage) {
  void AsyncStorage.setItem(LANGUAGE_KEY, target).catch(() => undefined);
}

/**
 * Plays the launch track in step with the opening that began at
 * `openingStartedAt`, once per start. It is decoration: the phone's silent
 * switch mutes it, other apps' audio keeps playing, and reduced motion, which
 * shows the finished logo without waiting, gets no sound. A phone that is slow
 * to load the track joins it where the opening is; one that misses the welcome
 * joins at the first "Hello" instead of in the middle of a sentence.
 */
export function playLaunchSound(openingStartedAt: number) {
  if (asked) return;
  asked = true;
  void (async () => {
    const [stored, reduceMotion] = await Promise.all([
      AsyncStorage.getItem(LANGUAGE_KEY).catch(() => null),
      AccessibilityInfo.isReduceMotionEnabled().catch(() => false),
    ]);
    if (reduceMotion) return;
    // Before a language is chosen the welcome is in English.
    const language = TARGET_ORDER.find(target => target === stored) ?? 'en';
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: false });
    const player = createAudioPlayer(LAUNCH_SOUNDS[language]);
    const release = () => {
      try {
        player.release();
      } catch {
        // The native player may already be gone.
      }
    };
    try {
      const trackAt = openingStartedAt + LAUNCH_SOUND_AT_MS;
      const helloAt = openingStartedAt + LAUNCH_TIMELINE.greeting;
      while (!player.isLoaded && Date.now() < helloAt) await pause(16);
      await pause(trackAt - Date.now());
      const late = Date.now() - trackAt;
      let position = 0;
      if (late > LAUNCH_TIMELINE.welcome - LAUNCH_SOUND_AT_MS) {
        // The welcome has begun without us: wait for the hellos.
        position = LAUNCH_TIMELINE.greeting - LAUNCH_SOUND_AT_MS;
        if (player.isLoaded && Date.now() < helloAt) await player.seekTo(position / 1000);
        await pause(helloAt - Date.now());
      } else if (late > UNNOTICED_MS) {
        position = late;
        await player.seekTo(position / 1000);
      }
      if (!player.isLoaded || Date.now() > helloAt + UNNOTICED_MS || AppState.currentState === 'background') {
        release();
        return;
      }
      player.play();
      // Leaving the app ends the sound: it belongs to an opening that will be over on return.
      const leaving = AppState.addEventListener('change', (state) => {
        if (state !== 'active') release();
      });
      setTimeout(() => {
        leaving.remove();
        release();
      }, TRACK_MS - position + 500);
    } catch (error) {
      release();
      throw error;
    }
  })().catch(error => captureDiagnosticError(error, 'launch_sound', {}, 'warning'));
}
