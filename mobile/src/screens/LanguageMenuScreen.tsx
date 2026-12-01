import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandBar } from '../components/BrandHeader';
import { LANGUAGE_FLAGS, LANGUAGE_NATIVE_NAMES, type LearnerLanguage } from '../learnerLanguages';
import { colors, radii, spacing } from '../theme';
import { AppText, Button, Choice, LanguageThemeProvider, languageScene } from '../ui';
import { ui, type TargetLanguage, type UiLanguage } from '../uiText';

// Language menu (user decision 2026-11-29): each session studies one language. To
// study another, the learner leaves the current language through the flag on the
// course home and picks again here, or adds a new language.
type Props = {
  languages: LearnerLanguage[];
  /** The language whose session the learner just left, if any. */
  current?: TargetLanguage | null;
  /** Screen language: the help language of the language just left. */
  lang: UiLanguage;
  onChoose: (target: TargetLanguage) => void;
  onAddLanguage: () => void;
};

export function LanguageMenuScreen({ languages, current, lang, onChoose, onAddLanguage }: Props) {
  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.page}>
        <BrandBar note={ui(lang, 'Tus idiomas')} />
        <AppText accessibilityRole="header" variant="title">{ui(lang, '¿Qué idioma quieres estudiar ahora?')}</AppText>
        <View style={styles.choices}>
          {languages.map(language => (
            // Each row wears its own language: its accent and a photo of its people.
            <LanguageThemeProvider key={language.target} target={language.target}>
            <Choice role="button"
              accessibilityLabel={LANGUAGE_NATIVE_NAMES[language.target]}
              leading={<View style={styles.flagTile}><AppText variant="title">{LANGUAGE_FLAGS[language.target]}</AppText></View>}
              note={ui(lang, '{minutes} min al día · {days} días por semana',
                { minutes: language.dailyMinutes, days: language.daysPerWeek })}
              onPress={() => onChoose(language.target)}
              scene={languageScene(language.target)?.people}
              selected={language.target === current}
              title={LANGUAGE_NATIVE_NAMES[language.target]} />
            </LanguageThemeProvider>
          ))}
        </View>
        <Button label={ui(lang, '+ Añadir idioma')} onPress={onAddLanguage} variant="ghost" />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: colors.surface.page, flex: 1 },
  page: { gap: spacing.xl, padding: spacing.xl, paddingBottom: spacing.xxl },
  choices: { gap: spacing.md },
  flagTile: {
    alignItems: 'center', backgroundColor: colors.surface.sunken, borderRadius: radii.pill,
    height: 44, justifyContent: 'center', width: 44,
  },
});
