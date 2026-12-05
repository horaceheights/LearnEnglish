import { LESSON_STAGE_COLORS } from '../lessonStageTheme';

// The one colour set for app screens (design system, approved 2026-11-30).
// Screens read these names; they never write a hex value of their own.
export const colors = {
  surface: {
    page: '#fbf7ef',
    card: '#ffffff',
    sunken: '#f2ebde',
    disabled: '#f5f0e6',
    scrim: 'rgba(36, 51, 58, 0.4)',
    // A near-white backing for a logo or label that sits on a photo.
    veil: 'rgba(255, 255, 255, 0.92)',
  },
  ink: {
    primary: '#24333a',
    secondary: '#566168',
    muted: '#697177',
    inverse: '#ffffff',
  },
  line: {
    soft: '#e7ded0',
    strong: '#cfc5b5',
  },
  teal: {
    700: '#0f5a54',
    600: '#16766f',
    100: '#dff4ef',
    50: '#eaf7f3',
  },
  action: {
    600: '#c94d24',
    500: '#e96f42',
    100: '#ffe8c7',
    ink: '#7a3e00',
  },
  status: {
    success: '#23856f',
    warning: '#b9770e',
    error: '#a34842',
    errorTint: '#fbeceb',
  },
  tint: {
    mint: '#dff4ef',
    lilac: '#f1e4fa',
    peach: '#ffe8c7',
    sky: '#e5eefb',
    // The daily goal card once today's goal is met (2026-12-02).
    gold: '#fff4dc',
  },
  // The logo's own colours, for brand moments such as the launch screen (2026-12-05).
  // They are never an accent, a status or an action colour.
  brand: {
    orange: '#f47521',
    blue: '#2877c8',
    wave: '#45c9cf',
  },
  shadow: '#3c2d14',
  // Lesson stages keep their approved palette and its single home.
  stage: {
    learn: LESSON_STAGE_COLORS[0],
    recognize: LESSON_STAGE_COLORS[1],
    listen: LESSON_STAGE_COLORS[2],
    speak: LESSON_STAGE_COLORS[3],
    use: LESSON_STAGE_COLORS[4],
  },
} as const;
