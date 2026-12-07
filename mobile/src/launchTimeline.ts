/**
 * The launch opening, in milliseconds from its first frame: when each element
 * starts to appear. The launch screen moves on these moments and
 * scripts/build_launch_sound.py puts a sound on each one, so a change here
 * needs a new mix (tests keep the two files equal).
 *
 * bubbleLeft, bubbleRight: the two speech bubbles slide in and pop into place.
 * lens: the overlap with the three dots pops in. welcome: the voice starts
 * "Welcome to Neoglot!". name: the name rises, as the voice reaches it.
 * wave: the sound wave draws itself. tagline: the line of text. greeting:
 * "Hello" is the word on screen and the voice says it. status: the small
 * status line. end: the opening is complete.
 */
export const LAUNCH_TIMELINE = { bubbleLeft: 0, bubbleRight: 90, lens: 620, welcome: 720, name: 1560, wave: 1760, tagline: 2100, greeting: 2480, status: 4600, end: 5000 } as const;

/** The finished scene stays this long after the opening, while the last sound rings out. */
export const LAUNCH_SETTLE_MS = 300;

/** The voice says the first greetings, so they turn at its pace: "Hello! Hola! Hallo! Bonjour!". */
export const SPOKEN_GREETINGS = 4;
export const SPOKEN_GREETING_MS = 600;

/** The sound track's first moment. The bubbles are already moving, which gives the player time to load. */
export const LAUNCH_SOUND_AT_MS = 400;
