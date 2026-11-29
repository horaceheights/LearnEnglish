import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandHeader } from '../components/BrandHeader';
import { LANGUAGE_FLAGS, LANGUAGE_NATIVE_NAMES, type LearnerLanguage } from '../learnerLanguages';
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
        <BrandHeader compact title={ui(lang, 'Tus idiomas')} />
        <Text accessibilityRole="header" style={styles.question}>{ui(lang, '¿Qué idioma quieres estudiar ahora?')}</Text>
        <View style={styles.choices}>
          {languages.map(language => (
            <Pressable key={language.target} accessibilityRole="button"
              accessibilityLabel={LANGUAGE_NATIVE_NAMES[language.target]}
              onPress={() => onChoose(language.target)}
              style={({ pressed }) => [styles.choice, language.target === current ? styles.choiceCurrent : null, pressed ? styles.pressed : null]}>
              <Text style={styles.flag}>{LANGUAGE_FLAGS[language.target]}</Text>
              <View style={styles.choiceCopy}>
                <Text style={styles.choiceLabel}>{LANGUAGE_NATIVE_NAMES[language.target]}</Text>
                <Text style={styles.choiceNote}>{ui(lang, '{minutes} min al día · {days} días por semana',
                  { minutes: language.dailyMinutes, days: language.daysPerWeek })}</Text>
              </View>
            </Pressable>
          ))}
        </View>
        <Pressable accessibilityRole="button" onPress={onAddLanguage}
          style={({ pressed }) => [styles.secondary, pressed ? styles.pressed : null]}>
          <Text style={styles.secondaryText}>{ui(lang, '+ Añadir idioma')}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: '#fbf7ef', flex: 1 },
  page: { gap: 18, padding: 22, paddingBottom: 40 },
  question: { color: '#24333a', fontSize: 22, fontWeight: '900', textAlign: 'center' },
  choices: { gap: 12 },
  choice: {
    alignItems: 'center', backgroundColor: '#fff', borderColor: '#e7ded0', borderRadius: 18, borderWidth: 2,
    flexDirection: 'row', gap: 14, minHeight: 72, paddingHorizontal: 18, paddingVertical: 12,
  },
  choiceCurrent: { borderColor: '#16766f' },
  flag: { fontSize: 34 },
  choiceCopy: { flex: 1, minWidth: 0 },
  choiceLabel: { color: '#24333a', fontSize: 19, fontWeight: '900' },
  choiceNote: { color: '#5d6a70', fontSize: 13, fontWeight: '700', marginTop: 2 },
  secondary: { alignItems: 'center', justifyContent: 'center', minHeight: 52 },
  secondaryText: { color: '#16766f', fontSize: 16, fontWeight: '900' },
  pressed: { opacity: 0.72 },
});
