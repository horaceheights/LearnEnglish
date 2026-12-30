import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBackAction } from '../backNavigation';
import { deleteLearnerProfile, saveLearnerProfile } from '../api';
import { BrandHeader } from '../components/BrandHeader';
import { ReminderSettingsCard } from '../components/ReminderSettingsCard';
import { ContentDownloadsPanel } from '../components/ContentDownloadsPanel';
import { dictationCameraAvailable } from '../dictation/dictationCamera';
import { dictationPreference } from '../dictation/dictationStore';
import { ACCOUNT_DELETION_URL, PRIVACY_POLICY_URL } from '../config';
import type { PracticeReminders } from '../hooks/usePracticeReminders';
import { persistProfile, profileFromUser } from '../profile';
import courseCatalogs from '../generated/course-catalogs.json';
import {
  DAILY_MINUTE_CHOICES,
  LANGUAGE_FLAGS,
  LANGUAGE_NATIVE_NAMES,
  languageOffers,
  learnerLanguages,
  type CourseIndexEntry,
  type LearnerLanguage,
} from '../learnerLanguages';
import { colors, radii, spacing, typography } from '../theme';
import type { LearnerProfile } from '../types';
import { AppText, Button, Card, Choice, IconButton, LanguageThemeProvider, useLanguageTheme } from '../ui';
import { ui, type UiLanguage } from '../uiText';
import { WELCOME_COPY, welcomeLanguage } from '../welcomeVideo';

type Props = {
  profile: LearnerProfile;
  /** The learner's help language for the active target (2026-11-28). */
  lang: UiLanguage;
  /** Saves the learner's languages, help languages and goals. */
  onSaveLanguages: (profile: LearnerProfile) => Promise<void>;
  /** Practice reminders on this phone; null on a build without notifications. */
  reminders: PracticeReminders | null;
  /** Plays Neo's welcome video again; absent for a help language without a recording. */
  onWatchWelcome?: () => void;
  onCancel: () => void;
  onSaved: (profile: LearnerProfile) => void;
  onDeleted: () => void;
};

const OFFERS = languageOffers(courseCatalogs as CourseIndexEntry[]);
const DAY_CHOICES = [1, 2, 3, 4, 5, 6, 7];

export function ProfileScreen({ profile, lang, onSaveLanguages, reminders, onWatchWelcome, onCancel, onSaved, onDeleted }: Props) {
  const welcome = welcomeLanguage(lang);
  const [editingLanguage, setEditingLanguage] = useState<LearnerLanguage | null>(null);
  const [isSavingLanguage, setIsSavingLanguage] = useState(false);
  const [languageError, setLanguageError] = useState('');
  const [name, setName] = useState(profile.displayName);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState('');
  const [dictationOn, setDictationOn] = useState<boolean | null>(null);
  useEffect(() => {
    let current = true;
    void dictationPreference.declined(profile.userId || '').then(declined => { if (current) setDictationOn(!declined); });
    return () => { current = false; };
  }, [profile.userId]);
  const toggleDictation = (on: boolean) => {
    setDictationOn(on);
    void dictationPreference.setDeclined(profile.userId || '', !on);
  };

  const save = async () => {
    if (!name.trim() || isSaving) return;
    setIsSaving(true);
    setError('');
    try {
      const nextProfile = profileFromUser(await saveLearnerProfile({ ...profile, displayName: name.trim() }));
      await persistProfile(nextProfile);
      onSaved(nextProfile);
      setName(nextProfile.displayName);
      setIsEditing(false);
    } catch {
      setError(ui(lang, 'No pudimos guardar el perfil. Inténtalo otra vez.'));
    } finally {
      setIsSaving(false);
    }
  };

  const cancelEditing = useCallback(() => {
    setName(profile.displayName);
    setError('');
    setIsEditing(false);
  }, [profile.displayName]);

  // Back closes what is being edited first, then the profile.
  const back = () => {
    if (isSaving || isDeleting || isSavingLanguage) return;
    if (isEditing) cancelEditing();
    else if (editingLanguage) setEditingLanguage(null);
    else onCancel();
  };
  useBackAction(back);

  const confirmDelete = () => {
    if (!profile.userId || isDeleting) return;
    Alert.alert(
      ui(lang, 'Eliminar perfil y datos'),
      ui(lang, 'Se eliminarán permanentemente tu perfil, progreso, sesiones y respuestas. Esta acción no se puede deshacer.'),
      [
        { style: 'cancel', text: ui(lang, 'Cancelar') },
        {
          style: 'destructive',
          text: ui(lang, 'Eliminar definitivamente'),
          onPress: () => {
            setIsDeleting(true);
            setError('');
            void deleteLearnerProfile(profile.userId!)
              .then(onDeleted)
              .catch(() => setError(ui(lang, 'No pudimos eliminar el perfil. Inténtalo otra vez.')))
              .finally(() => setIsDeleting(false));
          },
        },
      ],
    );
  };

  // Each language keeps its own help language and practice goal (2026-11-28).
  const saveLanguage = async () => {
    if (!editingLanguage || isSavingLanguage) return;
    setIsSavingLanguage(true);
    setLanguageError('');
    try {
      const languages = learnerLanguages(profile).map(entry => entry.target === editingLanguage.target ? editingLanguage : entry);
      await onSaveLanguages({ ...profile, languages });
      setEditingLanguage(null);
    } catch {
      setLanguageError(ui(lang, 'No pudimos guardar tu elección. Inténtalo otra vez.'));
    } finally {
      setIsSavingLanguage(false);
    }
  };

  const chip = (key: string, label: string, selected: boolean, onPress: () => void) => (
    <Choice key={key} layout="chip" onPress={onPress} selected={selected} title={label} />
  );

  const languagesSection = (
    <View style={styles.section}>
      <AppText accessibilityRole="header" variant="heading">{ui(lang, 'Mis idiomas')}</AppText>
      {learnerLanguages(profile).map(entry => {
        const editing = editingLanguage?.target === entry.target ? editingLanguage : null;
        const helpChoices = OFFERS.find(offer => offer.target === entry.target)?.help || [entry.help];
        return (
          <LanguageThemeProvider key={entry.target} target={entry.target}>
          <Card selected={Boolean(editing)} style={styles.languageCard}>
            <View style={styles.languageHeader}>
              <LanguageFlag flag={LANGUAGE_FLAGS[entry.target]} />
              <View style={styles.languageCopy}>
                <AppText variant="heading">{LANGUAGE_NATIVE_NAMES[entry.target]}</AppText>
                <AppText color={colors.ink.secondary} variant="label">
                  {ui(lang, 'Ayuda en {language} · {minutes} min al día · {days} días por semana', {
                    language: LANGUAGE_NATIVE_NAMES[entry.help], minutes: entry.dailyMinutes, days: entry.daysPerWeek,
                  })}
                </AppText>
              </View>
              {!editing ? (
                <Button label={ui(lang, 'Cambiar')} onPress={() => { setLanguageError(''); setEditingLanguage(entry); }} variant="ghost" />
              ) : null}
            </View>
            {editing ? (
              <View style={styles.editor}>
                <AppText color={colors.ink.secondary} variant="label">{ui(lang, '¿En qué idioma quieres la ayuda?')}</AppText>
                <View accessibilityRole="radiogroup" style={styles.chips}>
                  {helpChoices.map(language => chip(language, LANGUAGE_NATIVE_NAMES[language], editing.help === language,
                    () => setEditingLanguage({ ...editing, help: language })))}
                </View>
                <AppText color={colors.ink.secondary} variant="label">{ui(lang, '¿Cuántos minutos al día quieres practicar?')}</AppText>
                <View accessibilityRole="radiogroup" style={styles.chips}>
                  {DAILY_MINUTE_CHOICES.map(minutes => chip(String(minutes), ui(lang, '{minutes} min', { minutes }),
                    editing.dailyMinutes === minutes, () => setEditingLanguage({ ...editing, dailyMinutes: minutes })))}
                </View>
                <AppText color={colors.ink.secondary} variant="label">{ui(lang, '¿Cuántos días por semana?')}</AppText>
                <View accessibilityRole="radiogroup" style={styles.chips}>
                  {DAY_CHOICES.map(days => chip(String(days), String(days), editing.daysPerWeek === days,
                    () => setEditingLanguage({ ...editing, daysPerWeek: days })))}
                </View>
                {languageError ? <AppText accessibilityRole="alert" color={colors.status.error} variant="label">{languageError}</AppText> : null}
                <View style={styles.actions}>
                  <Button label={ui(lang, 'Guardar cambios')} loading={isSavingLanguage} onPress={() => void saveLanguage()} />
                  <Button disabled={isSavingLanguage} label={ui(lang, 'Cancelar')} onPress={() => setEditingLanguage(null)} variant="ghost" />
                </View>
              </View>
            ) : null}
          </Card>
          </LanguageThemeProvider>
        );
      })}
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.page}>
        {/* Outside the scroll, so the way back stays in view on this long page. */}
        <View style={styles.topBar}>
          <IconButton accessibilityLabel={ui(lang, 'Atrás')} icon="arrow-back" onPress={back} />
        </View>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <BrandHeader
            compact
            eyebrow={ui(lang, 'Tu cuenta')}
            logoLabel={ui(lang, 'Ir a Inicio')}
            onLogoPress={onCancel}
            subtitle={isEditing ? ui(lang, 'Actualiza el nombre asociado con tu progreso.') : ui(lang, 'Consulta tu información de aprendizaje.')}
            title={isEditing ? ui(lang, 'Editar perfil') : ui(lang, 'Mi perfil')}
          />
          <Card style={styles.identity}>
            <View style={styles.avatar}>
              <AppText color={colors.ink.inverse} variant="title">{profile.displayName.trim().charAt(0).toUpperCase() || 'P'}</AppText>
            </View>
            <View style={styles.identityCopy}>
              <AppText color={colors.ink.muted} variant="eyebrow">{ui(lang, 'ESTUDIANTE')}</AppText>
              <AppText numberOfLines={1} variant="title">{profile.displayName}</AppText>
            </View>
          </Card>

          {isEditing ? (
            <Card style={styles.form}>
              <AppText variant="bodyStrong">{ui(lang, 'Nombre')}</AppText>
              <TextInput
                autoCapitalize="words"
                autoFocus
                onChangeText={setName}
                onSubmitEditing={save}
                returnKeyType="done"
                style={styles.input}
                value={name}
              />
              {error ? <AppText color={colors.status.error} variant="label">{error}</AppText> : null}
              <View style={styles.actions}>
                <Button disabled={!name.trim() || isDeleting} label={ui(lang, 'Guardar cambios')} loading={isSaving} onPress={save} />
                <Button disabled={isSaving} label={ui(lang, 'Cancelar edición')} onPress={cancelEditing} variant="ghost" />
              </View>
            </Card>
          ) : (
            <>
              {languagesSection}
              <ContentDownloadsPanel lang={lang} studied={learnerLanguages(profile).map(entry => entry.target)}
                targets={learnerLanguages(profile).map(entry => entry.target)} />
              {reminders ? <ReminderSettingsCard lang={lang} reminders={reminders} /> : null}
              {dictationCameraAvailable() && dictationOn !== null ? (
                <Card style={styles.dictation}>
                  <View style={styles.dictationCopy}>
                    <AppText variant="bodyStrong">{ui(lang, 'Dictado al final de la lección')}</AppText>
                    <AppText color={colors.ink.secondary} variant="caption">{ui(lang, 'Con papel, lápiz y la cámara. No cambia tu puntuación.')}</AppText>
                  </View>
                  <Switch accessibilityLabel={ui(lang, 'Dictado al final de la lección')} onValueChange={toggleDictation}
                    thumbColor={colors.surface.card} trackColor={{ false: colors.line.strong, true: colors.teal[600] }} value={dictationOn} />
                </Card>
              ) : null}
              {onWatchWelcome && welcome ? (
                <Card style={styles.dictation}>
                  <View style={styles.dictationCopy}>
                    <AppText variant="bodyStrong">{WELCOME_COPY[welcome].card[0]}</AppText>
                    <AppText color={colors.ink.secondary} variant="caption">{WELCOME_COPY[welcome].card[1]}</AppText>
                  </View>
                  <Button label={WELCOME_COPY[welcome].watch} onPress={onWatchWelcome} variant="tonal" />
                </Card>
              ) : null}
              <View style={styles.actions}>
                <Button label={ui(lang, 'Editar perfil')} onPress={() => setIsEditing(true)} />
                <Button label={ui(lang, 'Volver al curso')} onPress={onCancel} variant="outline" />
              </View>
              <View style={styles.legalLinks}>
                <Button label={ui(lang, 'Política de privacidad')} onPress={() => void Linking.openURL(PRIVACY_POLICY_URL)} variant="ghost" />
                <Button label={ui(lang, 'Información sobre eliminación de datos')} onPress={() => void Linking.openURL(ACCOUNT_DELETION_URL)} variant="ghost" />
              </View>
              <Button disabled={!profile.userId} label={ui(lang, 'Eliminar mi perfil y mis datos')} loading={isDeleting}
                onPress={confirmDelete} variant="destructive" />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// Each language card shows its flag on the language's tint and ring (2026-12-02).
function LanguageFlag({ flag }: { flag: string }) {
  const theme = useLanguageTheme();
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants"
      style={[styles.flagTile, { backgroundColor: theme.tint, borderColor: theme.accent }]}>
      <AppText variant="title">{flag}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: colors.surface.page, flex: 1 },
  page: { flex: 1 },
  topBar: { alignSelf: 'center', flexDirection: 'row', maxWidth: 720, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, width: '100%' },
  scrollContent: { alignSelf: 'center', gap: spacing.lg, maxWidth: 720, padding: spacing.lg, paddingBottom: spacing.xxl, width: '100%' },
  identity: { alignItems: 'center', flexDirection: 'row', gap: spacing.md },
  avatar: { alignItems: 'center', backgroundColor: colors.teal[600], borderRadius: radii.pill, height: 56, justifyContent: 'center', width: 56 },
  identityCopy: { flex: 1, gap: 2, minWidth: 0 },
  form: { gap: spacing.sm },
  input: {
    ...typography.heading, backgroundColor: colors.surface.card, borderColor: colors.line.strong, borderRadius: radii.md,
    borderWidth: 1.5, color: colors.ink.primary, minHeight: 54, paddingHorizontal: spacing.lg,
  },
  section: { gap: spacing.md },
  languageCard: { gap: spacing.md },
  languageHeader: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm },
  languageCopy: { flex: 1, gap: 2, minWidth: 0 },
  flagTile: { alignItems: 'center', borderRadius: radii.pill, borderWidth: 2, height: 44, justifyContent: 'center', width: 44 },
  editor: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  actions: { gap: spacing.sm, marginTop: spacing.sm },
  dictation: { alignItems: 'center', flexDirection: 'row', gap: spacing.md },
  dictationCopy: { flex: 1, gap: spacing.xs },
  legalLinks: { alignItems: 'center' },
});
