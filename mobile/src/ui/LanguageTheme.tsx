import { createContext, useContext, type ReactNode } from 'react';

import { DEFAULT_LANGUAGE_THEME, languageTheme, type LanguageTheme } from '../theme/languageThemes';

const LanguageThemeContext = createContext<LanguageTheme>(DEFAULT_LANGUAGE_THEME);

/**
 * Gives the screens inside it the accent of one language. Shared controls read
 * it for their ring, mark and progress colour; outside a provider, or with no
 * language, they keep the teal accent.
 */
export function LanguageThemeProvider({ target, children }: { target?: string | null; children: ReactNode }) {
  return <LanguageThemeContext.Provider value={languageTheme(target)}>{children}</LanguageThemeContext.Provider>;
}

export function useLanguageTheme(): LanguageTheme {
  return useContext(LanguageThemeContext);
}
