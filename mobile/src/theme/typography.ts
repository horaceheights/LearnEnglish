import type { TextStyle } from 'react-native';

// One family, one face per weight. A loaded face carries its own weight, so
// styles name the face and never add a numeric weight on top.
export const fontFamily = {
  /** Loaded only by the screens that show it: WelcomeVideoScreen and DictationOffer. */
  handwriting: 'Caveat_700Bold',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
} as const;

// 12 is the smallest size on any screen.
export const typography = {
  // Handwriting on paper, for the dictation's example (user requests 2026-12-30 and 2026-12-31).
  handwriting: { fontFamily: fontFamily.handwriting, fontSize: 34, lineHeight: 42 },
  // A single large figure, such as the lesson score.
  numeral: { fontFamily: fontFamily.extrabold, fontSize: 52, lineHeight: 56 },
  display: { fontFamily: fontFamily.extrabold, fontSize: 30, lineHeight: 36 },
  title: { fontFamily: fontFamily.extrabold, fontSize: 22, lineHeight: 28 },
  heading: { fontFamily: fontFamily.bold, fontSize: 17, lineHeight: 22 },
  // Several sentences read in a row, such as a tutor's explanation.
  reading: { fontFamily: fontFamily.medium, fontSize: 17, lineHeight: 25 },
  body: { fontFamily: fontFamily.medium, fontSize: 15, lineHeight: 21 },
  bodyStrong: { fontFamily: fontFamily.bold, fontSize: 15, lineHeight: 21 },
  button: { fontFamily: fontFamily.bold, fontSize: 16, lineHeight: 22 },
  label: { fontFamily: fontFamily.semibold, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fontFamily.medium, fontSize: 12, lineHeight: 16 },
  eyebrow: { fontFamily: fontFamily.bold, fontSize: 12, letterSpacing: 0.6, lineHeight: 16 },
} as const satisfies Record<string, TextStyle>;

export type TypographyVariant = keyof typeof typography;
