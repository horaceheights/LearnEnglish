import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBackAction } from '../backNavigation';
import { BrandBar } from '../components/BrandHeader';
import courseCatalogs from '../generated/course-catalogs.json';
import {
  DAILY_MINUTE_CHOICES,
  DEFAULT_DAILY_MINUTES,
  DEFAULT_DAYS_PER_WEEK,
  LANGUAGE_FLAGS,
  LANGUAGE_NATIVE_NAMES,
  languageOffers,
  learnerLanguages,
  type CourseIndexEntry,
  type LearnerLanguage,
} from '../learnerLanguages';
import { colors, radii, spacing } from '../theme';
import type { LearnerProfile } from '../types';
import { AppText, Button, Choice, LanguageThemeProvider, ScenePhoto, languageScene, useLanguageTheme } from '../ui';
import { ui, type TargetLanguage, type UiLanguage } from '../uiText';

// Onboarding (user decision 2026-11-28, docs/product/multilingual-architecture.md):
// which language to learn, which help language, minutes per day and days per week.
// Starting level waits until content up to B2 exists. Adding a second language
// skips the help step and keeps the learner's current help language when offered.
type Step = 'target' | 'help' | 'minutes' | 'days';

type Props = {
  /** The language screens use until the learner picks a help language. */
  initialLanguage: UiLanguage;
  /** 'first' for a learner with no language yet; 'add' to add another one. */
  mode: 'first' | 'add';
  profile: LearnerProfile;
  onCancel?: () => void;
  /** First language only: the way out for someone signed in to the wrong account. */
  onSignOut?: () => void;
  onDone: (language: LearnerLanguage) => Promise<void>;
};

const OFFERS = languageOffers(courseCatalogs as CourseIndexEntry[]);
const DAY_CHOICES = [1, 2, 3, 4, 5, 6, 7];

/** The step marks, in the accent of the language being chosen. */
function StepMarks({ label, steps, current }: { label: string; steps: readonly string[]; current: number }) {
  const theme = useLanguageTheme();
  return (
    <View accessibilityLabel={label} accessibilityRole="progressbar"
      accessibilityValue={{ max: steps.length, min: 0, now: current + 1 }} style={styles.steps}>
      {steps.map((name, index) => <View key={name} style={[styles.stepMark, index <= current ? { backgroundColor: theme.accent } : null]} />)}
    </View>
  );
}

export function OnboardingScreen({ initialLanguage, mode, profile, onCancel, onSignOut, onDone }: Props) {
  const studied = useMemo(() => new Set(learnerLanguages(profile).map(entry => entry.target)), [profile]);
  const [target, setTarget] = useState<TargetLanguage | null>(null);
  const [help, setHelp] = useState<UiLanguage | null>(null);
  const [dailyMinutes, setDailyMinutes] = useState(DEFAULT_DAILY_MINUTES);
  const [daysPerWeek, setDaysPerWeek] = useState(DEFAULT_DAYS_PER_WEEK);
  const [step, setStep] = useState<Step>('target');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  const offer = OFFERS.find(item => item.target === target);
  const steps: Step[] = mode === 'add' ? ['target', 'minutes', 'days'] : ['target', 'help', 'minutes', 'days'];
  const stepIndex = steps.indexOf(step);
  // Screens switch to the help language once it is chosen, never mid-choice.
  const lang = step === 'target' ? initialLanguage : help || initialLanguage;

  const chooseTarget = (next: TargetLanguage) => {
    const helpChoices = OFFERS.find(item => item.target === next)?.help || [];
    setTarget(next);
    // Keep the current help language when the new course offers it.
    setHelp(helpChoices.includes(initialLanguage) ? initialLanguage : helpChoices[0] || null);
  };

  const canContinue = step === 'target' ? Boolean(target && help) : step === 'help' ? Boolean(help) : true;

  const next = async () => {
    if (!canContinue || isSaving) return;
    if (stepIndex < steps.length - 1) {
      setStep(steps[stepIndex + 1]);
      return;
    }
    setIsSaving(true);
    setError('');
    try {
      await onDone({ target: target!, help: help!, dailyMinutes, daysPerWeek, startedAt: new Date().toISOString() });
    } catch {
      setError(ui(lang, 'No pudimos guardar tu elección. Inténtalo otra vez.'));
      setIsSaving(false);
    }
  };

  const back = () => {
    if (isSaving) return;
    if (stepIndex > 0) setStep(steps[stepIndex - 1]);
    else onCancel?.();
  };
  const canGoBack = stepIndex > 0 || Boolean(onCancel);
  useBackAction(canGoBack ? back : null);

  const choice = (key: string, label: string, selected: boolean, onPress: () => void,
    options?: { note?: string; disabled?: boolean; flag?: string; layout?: 'row' | 'chip' }) => (
    <Choice
      key={key}
      disabled={options?.disabled}
      layout={options?.layout}
      leading={options?.flag ? <View style={styles.flagTile}><AppText variant="title">{options.flag}</AppText></View> : undefined}
      note={options?.note}
      onPress={onPress}
      selected={selected}
      title={label} />
  );
  const stepLabel = ui(lang, 'Paso {step} de {total}', { step: stepIndex + 1, total: steps.length });
  // The photo and the accent follow the language the learner taps.
  const scene = languageScene(target);

  return (
    <LanguageThemeProvider target={target}>
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.page}>
        {scene ? <ScenePhoto clear={0.3} fade="bottom" source={scene.hero} style={styles.scene} /> : null}
        <View style={styles.top}>
          <BrandBar backLabel={ui(lang, 'Atrás')} disabled={isSaving} note={stepLabel} onBack={canGoBack ? back : undefined} onPhoto={Boolean(scene)} />
          <StepMarks current={stepIndex} label={stepLabel} steps={steps} />
        </View>
        {step === 'target' ? (
          <View style={styles.section}>
            <AppText accessibilityRole="header" variant="title">{ui(lang, '¿Qué idioma quieres aprender?')}</AppText>
            <View accessibilityRole="radiogroup" style={styles.choices}>
              {OFFERS.map(item => {
                const unavailable = !item.help.length;
                const already = studied.has(item.target);
                return choice(item.target, LANGUAGE_NATIVE_NAMES[item.target], item.target === target,
                  () => chooseTarget(item.target), {
                    disabled: unavailable || already,
                    flag: LANGUAGE_FLAGS[item.target],
                    note: unavailable ? ui(lang, 'Próximamente') : already ? ui(lang, 'Ya lo estás aprendiendo') : undefined,
                  });
              })}
            </View>
          </View>
        ) : null}
        {step === 'help' && offer ? (
          <View style={styles.section}>
            <AppText accessibilityRole="header" variant="title">{ui(lang, '¿En qué idioma quieres la ayuda?')}</AppText>
            <AppText color={colors.ink.secondary}>{ui(lang, 'Las traducciones, las instrucciones y la ayuda aparecerán en este idioma.')}</AppText>
            <View accessibilityRole="radiogroup" style={styles.choices}>
              {offer.help.map(language => choice(language, LANGUAGE_NATIVE_NAMES[language], language === help, () => setHelp(language)))}
            </View>
          </View>
        ) : null}
        {step === 'minutes' ? (
          <View style={styles.section}>
            <AppText accessibilityRole="header" variant="title">{ui(lang, '¿Cuántos minutos al día quieres practicar?')}</AppText>
            <View accessibilityRole="radiogroup" style={styles.chips}>
              {DAILY_MINUTE_CHOICES.map(minutes => choice(String(minutes), ui(lang, '{minutes} min', { minutes }),
                minutes === dailyMinutes, () => setDailyMinutes(minutes), { layout: 'chip' }))}
            </View>
          </View>
        ) : null}
        {step === 'days' ? (
          <View style={styles.section}>
            <AppText accessibilityRole="header" variant="title">{ui(lang, '¿Cuántos días por semana?')}</AppText>
            <View accessibilityRole="radiogroup" style={styles.chips}>
              {DAY_CHOICES.map(days => choice(String(days), String(days), days === daysPerWeek, () => setDaysPerWeek(days), { layout: 'chip' }))}
            </View>
            <AppText color={colors.ink.secondary}>{ui(lang, 'Puedes cambiarlo cuando quieras en tu perfil.')}</AppText>
          </View>
        ) : null}
        {error ? <AppText accessibilityRole="alert" align="center" color={colors.status.error} variant="label">{error}</AppText> : null}
        <View style={styles.actions}>
          <Button
            disabled={!canContinue}
            label={stepIndex === steps.length - 1 ? ui(lang, 'Empezar') : ui(lang, 'Continuar')}
            loading={isSaving}
            onPress={() => void next()} />
          {canGoBack ? (
            <Button label={stepIndex > 0 ? ui(lang, 'Atrás') : ui(lang, 'Cancelar')} onPress={back} variant="ghost" />
          ) : onSignOut ? (
            <Button label={ui(lang, 'Cerrar sesión')} onPress={onSignOut} variant="ghost" />
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
    </LanguageThemeProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: colors.surface.page, flex: 1 },
  // The page fills the screen so the actions rest at the bottom on a short step.
  page: { flexGrow: 1, gap: spacing.xl, padding: spacing.xl, paddingBottom: spacing.xxl },
  top: { gap: spacing.md },
  steps: { flexDirection: 'row', gap: 6 },
  stepMark: { backgroundColor: colors.line.soft, borderRadius: radii.pill, flex: 1, height: 6 },
  // Behind the top bar only; the question below sits on the dissolved part.
  scene: { height: 176, left: 0, position: 'absolute', right: 0, top: 0 },
  section: { gap: spacing.md },
  choices: { gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  flagTile: {
    alignItems: 'center', backgroundColor: colors.surface.sunken, borderRadius: radii.pill,
    height: 40, justifyContent: 'center', width: 40,
  },
  actions: { gap: spacing.xs, marginTop: 'auto' },
});
