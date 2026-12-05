import { useAudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { takeDictationPhoto } from '../dictation/dictationCamera';
import type { DictationItem } from '../dictation/dictationItems';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { lessonAudioAssetSource } from '../lessonAudioCache';
import { useMissionSoundEffects } from '../missionSoundEffects';
import { colors, radii, spacing } from '../theme';
import { gradeDictation, type DictationGrade, type DictationWord } from '../tutorApi';
import type { Lesson } from '../types';
import { AppText, Button, Card, IconButton, useLanguageTheme } from '../ui';
import { ui } from '../uiText';
import { useUiLanguage } from '../uiLanguage';
import { DictationMascot } from './DictationMascot';

type Step = 'listen' | 'grading' | 'result' | 'unreadable' | 'failed' | 'denied';

function Words({ words, tone }: { words: DictationWord[]; tone: 'written' | 'expected' }) {
  return <View style={styles.words}>
    {words.map((word, index) => <AppText key={`${index}-${word.text}`} variant="reading"
      color={word.ok ? colors.ink.primary : tone === 'written' ? colors.status.error : colors.teal[700]}
      style={word.ok ? null : tone === 'written' ? styles.wrongWord : styles.missingWord}>{word.text}</AppText>)}
  </View>;
}

/** Plays each line, takes a photo of the learner's paper and shows what was read next to the answer. */
export function DictationSession({ lesson, items, active, onDone, width, height }: {
  lesson: Lesson; items: DictationItem[]; active: boolean; onDone: () => void; width: number; height: number;
}) {
  const lang = useUiLanguage();
  const theme = useLanguageTheme();
  const reduceMotion = useReducedMotion();
  const player = useAudioPlayer(null);
  const { playMissionSound } = useMissionSoundEffects({ enabled: true, isAppActive: active, reducedStimulation: reduceMotion });
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState<Step>('listen');
  const [grade, setGrade] = useState<DictationGrade | null>(null);
  const [results, setResults] = useState<boolean[]>([]);
  const request = useRef<AbortController | null>(null);
  // The camera backgrounds the app; coming back must not replay the line over the grading.
  const scanning = useRef(false);
  const item = items[index];
  const landscape = width > height;
  const mascot = Math.min(landscape ? height * .3 : width * .34, 132);

  const stopAudio = useCallback(() => { try { player.pause(); } catch { /* Released on unmount. */ } }, [player]);
  const play = useCallback(() => {
    if (!item) return;
    try {
      player.replace({ uri: lessonAudioAssetSource(item.asset) });
      player.play();
    } catch { /* A missing clip leaves the replay button to try again. */ }
  }, [item, player]);

  useEffect(() => { if (step === 'listen' && active && !scanning.current) play(); }, [index, step === 'listen', active]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!active) stopAudio(); }, [active, stopAudio]);
  useEffect(() => () => { request.current?.abort(); stopAudio(); }, [stopAudio]);

  const record = useCallback((correct: boolean) => setResults(current => {
    const next = [...current];
    next[index] = Boolean(next[index]) || correct;
    return next;
  }), [index]);

  const scan = useCallback(async () => {
    if (!item) return;
    stopAudio();
    let photo;
    scanning.current = true;
    try { photo = await takeDictationPhoto(); } catch { photo = { cancelled: true as const }; } finally { scanning.current = false; }
    if ('denied' in photo) { setStep('denied'); return; }
    if ('cancelled' in photo) return;
    setStep('grading');
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const timer = setTimeout(() => controller.abort(), 45000);
    try {
      const graded = await gradeDictation({ lesson_id: lesson.id, content_revision: lesson.content_revision,
        slide_id: item.slideId, asset_id: item.asset.id, image: photo.base64 }, controller.signal);
      if (controller.signal.aborted) return;
      setGrade(graded);
      record(graded.legible && graded.correct);
      setStep(graded.legible ? 'result' : 'unreadable');
      if (graded.legible) playMissionSound(graded.correct ? 'voice-stamp' : 'try-again');
    } catch {
      if (request.current === controller) setStep('failed');
    } finally {
      clearTimeout(timer);
    }
  }, [item, lesson.content_revision, lesson.id, playMissionSound, record, stopAudio]);

  const next = useCallback(() => {
    stopAudio();
    setGrade(null);
    // No dictation score (user request 2026-12-04): the last line goes straight to the
    // lesson's own result, which celebrates a passed lesson and offers the next one.
    if (index >= items.length - 1) { onDone(); return; }
    setIndex(index + 1);
    setStep('listen');
  }, [index, items.length, onDone, stopAudio]);

  const pose = step === 'grading' ? 'grading' : step === 'result' && grade?.correct ? 'cheer' : 'listening';
  const isLast = index >= items.length - 1;

  return <View style={styles.page}>
    <View style={styles.header}>
      <View accessibilityLabel={`${ui(lang, 'Dictado')} · ${ui(lang, '{current} de {total}', { current: index + 1, total: items.length })}`}
        accessible style={styles.progress}>
        <AppText color={colors.ink.secondary} variant="label">{ui(lang, 'Dictado')}</AppText>
        {items.map((_, position) => <View key={position} style={[styles.dot,
          position < index ? { backgroundColor: results[position] ? theme.accent : colors.line.strong }
            : position === index ? [styles.dotCurrent, { borderColor: theme.accent }] : null]} />)}
      </View>
      <IconButton accessibilityLabel={ui(lang, 'Terminar el dictado')} icon="close" onPress={() => { stopAudio(); onDone(); }} variant="plain" />
    </View>
    <ScrollView contentContainerStyle={[styles.body, landscape ? styles.bodyLandscape : null]}>
      <DictationMascot pose={step === 'listen' && !active ? 'idle' : pose} size={mascot} />
      <View style={[styles.panel, landscape ? styles.panelLandscape : null]}>
        {step === 'listen' ? <>
          <AppText align="center" variant="heading">{ui(lang, 'Escucha y escríbelo en tu papel.')}</AppText>
          <IconButton accessibilityLabel={ui(lang, 'Escuchar otra vez')} icon="volume-high" onPress={play} style={styles.speaker} variant="tonal" />
          <Button icon="camera-outline" label={ui(lang, 'Listo, tomar foto')} onPress={() => void scan()} />
        </> : null}
        {step === 'grading' ? <AppText align="center" variant="heading">{ui(lang, 'Revisando…')}</AppText> : null}
        {step === 'result' && grade ? <>
          <AppText align="center" color={grade.correct ? colors.status.success : colors.status.error} variant="title">
            {grade.correct ? ui(lang, '¡Muy bien!') : ui(lang, 'Casi. Compara las palabras.')}
          </AppText>
          <Card style={styles.compare}>
            <AppText color={colors.ink.secondary} variant="eyebrow">{ui(lang, 'Tu respuesta')}</AppText>
            <Words tone="written" words={grade.written_words} />
            <View style={styles.divider} />
            <AppText color={colors.ink.secondary} variant="eyebrow">{ui(lang, 'Correcto')}</AppText>
            <Words tone="expected" words={grade.expected_words} />
          </Card>
          {grade.correct ? null : <Button icon="camera-outline" label={ui(lang, 'Otra foto')} onPress={() => void scan()} variant="tonal" />}
          <Button label={isLast ? ui(lang, 'Continuar') : ui(lang, 'Siguiente')} onPress={next} variant={grade.correct ? 'primary' : 'outline'} />
        </> : null}
        {step === 'unreadable' || step === 'failed' ? <>
          <AppText align="center" variant="heading">
            {step === 'unreadable' ? ui(lang, 'No pude leerlo. Toma otra foto con buena luz.') : ui(lang, 'No pudimos revisar la foto. Inténtalo otra vez.')}
          </AppText>
          <Button icon="camera-outline" label={ui(lang, 'Otra foto')} onPress={() => void scan()} />
          <Button label={isLast ? ui(lang, 'Continuar') : ui(lang, 'Siguiente')} onPress={next} variant="outline" />
        </> : null}
        {step === 'denied' ? <>
          <AppText align="center" variant="heading">{ui(lang, 'Para leer tu papel, permite la cámara en los ajustes.')}</AppText>
          <Button label={ui(lang, 'Continuar')} onPress={onDone} />
        </> : null}
      </View>
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  page: { backgroundColor: colors.surface.page, flex: 1 },
  header: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  body: { alignItems: 'center', flexGrow: 1, gap: spacing.md, justifyContent: 'center', padding: spacing.lg },
  bodyLandscape: { flexDirection: 'row', gap: spacing.xl },
  panel: { alignItems: 'stretch', gap: spacing.md, maxWidth: 440, width: '100%' },
  // Beside the squirrel the panel takes the remaining width; a full width ran off the screen (2026-12-04).
  panelLandscape: { flex: 1, width: undefined },
  progress: { alignItems: 'center', flexDirection: 'row', gap: spacing.xs },
  dot: { backgroundColor: colors.line.soft, borderRadius: radii.pill, height: 10, width: 10 },
  dotCurrent: { backgroundColor: 'transparent', borderWidth: 2.5 },
  speaker: { alignSelf: 'center', transform: [{ scale: 1.5 }], marginVertical: spacing.md },
  compare: { gap: spacing.sm },
  divider: { backgroundColor: colors.line.soft, height: 1, marginVertical: spacing.xs },
  words: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  wrongWord: { backgroundColor: colors.status.errorTint, borderRadius: radii.sm, paddingHorizontal: spacing.xs, textDecorationLine: 'line-through' },
  missingWord: { backgroundColor: colors.teal[100], borderRadius: radii.sm, paddingHorizontal: spacing.xs },
});
