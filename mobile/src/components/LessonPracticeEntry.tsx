import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { practiceContext, practiceProgress, practiceUnitLabel, PRACTICE_START, type PracticeMode } from '../lessonPractice';
import { useLessonTutor } from '../hooks/useLessonTutor';
import { colors, spacing } from '../theme';
import { askPractice, speakPractice, transcribePractice } from '../tutorApi';
import type { LessonSummary } from '../types';
import { AppText, Button, Card, Chip, Choice } from '../ui';
import { LessonTutorSheet } from './LessonTutorSheet';
type Props = { lesson: LessonSummary; scope: string; active: boolean; disabled: boolean; onOpen?: () => void };
function Session({ lesson, scope, active, disabled, onOpen, mode }: Props & { mode: PracticeMode }) {
  const context = useMemo(() => practiceContext(lesson, mode), [lesson, mode]);
  const tutor = useLessonTutor(scope + ':' + mode, context, askPractice, PRACTICE_START);
  const progress = practiceProgress(tutor.messages, mode, tutor.busy, tutor.error);
  return <><Button disabled={disabled} onPress={() => { onOpen?.(); tutor.open(); }} variant="tonal"
    label={progress.complete ? 'Ver mi feedback' : tutor.messages.length ? 'Continuar con Liam' : 'Empezar a practicar'} />
  <LessonTutorSheet tutor={tutor} context={context} title={practiceUnitLabel(lesson)} answer="" active={active}
    practice={{ ...progress, speak: speakPractice, transcribe: transcribePractice }} /></>;
}
export function LessonPracticeEntry(props: Props) {
  const [mode, setMode] = useState<PracticeMode>('extended');
  return <Card style={styles.card}>
    <Chip label="PRUEBA · OPCIONAL" tone="success" />
    <AppText accessibilityRole="header" variant="title">Repasa la {practiceUnitLabel(props.lesson)} con Liam</AppText>
    <AppText color={colors.ink.secondary}>Conversa sobre lo aprendido en la unidad. Liam te guía y termina con feedback. Ideal al terminar las lecciones; no cambia tu progreso.</AppText>
    <View accessibilityRole="radiogroup" style={styles.modes}>{(['short', 'extended'] as const).map(value => <Choice key={value} layout="chip"
      onPress={() => setMode(value)} selected={mode === value} style={styles.mode}
      title={value === 'short' ? 'Corto · 3 respuestas' : 'Ampliado · 6 respuestas'} />)}</View>
    <Session key={mode} {...props} mode={mode} />
    <AppText color={colors.ink.muted} variant="caption">Necesitas iniciar sesión e internet. Ambas opciones son de prueba, sin compra.</AppText>
  </Card>;
}
const styles = StyleSheet.create({
  card: { gap: spacing.sm, marginVertical: spacing.md, width: '100%' },
  modes: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  mode: { flex: 1 },
});
