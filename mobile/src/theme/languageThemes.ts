import { colors } from './colors';

// Per-language accent layer (approved 2026-12-01, design board "Neoglot Language
// Themes"). The cream page, the orange primary button, the right/wrong colours
// and the five lesson stage colours never change. A language only swaps the
// teal accent for a softened colour from its flag.
//
// Rules the test pins: red is never an accent (it means a wrong answer), no
// accent equals a status colour, white text passes on every accent and every
// ink passes on its tint.
export type LanguageTheme = {
  /** Rings, progress and marks; carries white text. */
  accent: string;
  /** The soft fill of a chosen item or a tonal button. */
  tint: string;
  /** Text on the tint. */
  ink: string;
};

export type ThemedLanguage = 'en' | 'es' | 'de' | 'fr' | 'it' | 'pt';

/** The look of a screen that belongs to no language yet. */
export const DEFAULT_LANGUAGE_THEME: LanguageTheme = {
  accent: colors.teal[600],
  tint: colors.teal[50],
  ink: colors.teal[700],
};

export const LANGUAGE_THEMES: Readonly<Record<ThemedLanguage, LanguageTheme>> = {
  // United States: navy.
  en: { accent: '#2a4480', tint: '#e4eaf7', ink: '#1d3266' },
  // Mexico: deep green.
  es: { accent: '#1b6444', tint: '#e1f0e6', ink: '#134a32' },
  // Germany: charcoal with gold.
  de: { accent: '#33312e', tint: '#f6ecd0', ink: '#5a4300' },
  // France: blue.
  fr: { accent: '#1f5cb8', tint: '#e2ecfb', ink: '#173f80' },
  // Italy: a lighter green than Mexico's.
  it: { accent: '#2a7a4a', tint: '#e4f3e8', ink: '#1c5433' },
  // Brazil: green with a yellow tint.
  pt: { accent: '#1a7a43', tint: '#fbf1c6', ink: '#5b4a00' },
};

export function languageTheme(target?: string | null): LanguageTheme {
  return (target && LANGUAGE_THEMES[target as ThemedLanguage]) || DEFAULT_LANGUAGE_THEME;
}
