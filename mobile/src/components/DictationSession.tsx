import { useAudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useBackAction } from '../backNavigation';
import { allowGuidedCamera, guidedCameraAvailable, takeDictationPhoto } from '../dictation/dictationCamera';
import { DICTATION_ITEM_COUNT, pickDictationItems, type DictationItem } from '../dictation/dictationItems';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { lessonAudioAssetSource } from '../lessonAudioCache';
import { useMissionSoundEffects } from '../missionSoundEffects';
import { colors, radii, spacing } from '../theme';
import { gradeDictationSet, type DictationLineGrade, type DictationWord } from '../tutorApi';
import type { Lesson } from '../types';
import { AppText, Button, Card, IconButton, useLanguageTheme } from '../ui';
import { ui } from '../uiText';
import { useUiLanguage } from '../uiLanguage';
import { DictationMascot } from './DictationMascot';
import { GuidedDictationCamera } from './GuidedDictationCamera';

type Step = 'listen' | 'camera' | 'grading' | 'result' | 'unreadable' | 'failed' | 'denied' | 'noCamera';

function Words({ words, tone }: { words: DictationWord[]; tone: 'written' | 'expected' }) {
  return <View style={styles.words}>
    {words.map((word, index) => <AppText key={`${index}-${word.text}`} variant="reading"
      color={word.ok ? colors.ink.primary : tone === 'written' ? colors.status.error : colors.teal[700]}
      style={word.ok ? null : tone === 'written' ? styles.wrongWord : styles.missingWord}>{word.text}</AppText>)}
  </View>;
}

function LineResult({ number, line }: { number: number; line: DictationLineGrade }) {
  const lang = useUiLanguage();
  return <Card style={styles.compare}>
    <AppText color={line.correct ? colors.status.success : colors.status.error} variant="label">
      {`${line.correct ? '✓' : '✗'}  ${ui(lang, 'Frase {number}', { number })}`}
    </AppText>
    {line.correct ? <Words tone="expected" words={line.expected_words} /> : <>
      <AppText color={colors.ink.secondary} variant="eyebrow">{ui(lang, 'Tu respuesta')}</AppText>
      {line.written_words.length ? <Words tone="written" words={line.written_words} />
        : <AppText color={colors.ink.secondary}>{ui(lang, 'No la encontré en la foto.')}</AppText>}
      <View style={styles.divider} />
      <AppText color={colors.ink.secondary} variant="eyebrow">{ui(lang, 'Correcto')}</AppText>
      <Words tone="expected" words={line.expected_words} />
    </>}
  </Card>;
}

/**
 * A round of five lines (user request 2026-12-05): each line plays and the learner
 * writes it down with its number; one photo of the page grades the whole round. Then
 * the learner repeats the lines they missed (user request 2026-12-07), picks another
 * five or goes on to the lesson's own result screen. The photo is taken in the guided
 * camera (user request 2026-12-24); builds without it open the phone's camera app.
 */
export function DictationSession({ lesson, items: firstRound, active, onDone, width, height }: {
  lesson: Lesson; items: DictationItem[]; active: boolean; onDone: () => void; width: number; height: number;
}) {
  const lang = useUiLanguage();
  const theme = useLanguageTheme();
  const reduceMotion = useReducedMotion();
  const player = useAudioPlayer(null);
  const { playMissionSound } = useMissionSoundEffects({ enabled: true, isAppActive: active, reducedStimulation: reduceMotion });
  const [items, setItems] = useState(firstRound);
  const [used, setUsed] = useState<ReadonlySet<string>>(() => new Set());
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState<Step>('listen');
  const [lines, setLines] = useState<DictationLineGrade[] | null>(null);
  const request = useRef<AbortController | null>(null);
  // The camera backgrounds the app; coming back must not replay the line over the grading.
  const scanning = useRef(false);
  // Where closing the guided camera returns to.
  const beforeCamera = useRef<Step>('listen');
  const item = items[index];
  const isLast = index >= items.length - 1;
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

  useEffect(() => { if (step === 'listen' && active && !scanning.current) play(); }, [items, index, step === 'listen', active]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!active) stopAudio(); }, [active, stopAudio]);
  useEffect(() => () => { request.current?.abort(); stopAudio(); }, [stopAudio]);

  const grade = useCallback(async (image: string) => {
    setStep('grading');
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const timer = setTimeout(() => controller.abort(), 60000);
    try {
      const graded = await gradeDictationSet({ lesson_id: lesson.id, content_revision: lesson.content_revision,
        lines: items.map(line => ({ slide_id: line.slideId, asset_id: line.asset.id })), image }, controller.signal);
      if (controller.signal.aborted) return;
      setLines(graded.lines);
      setStep(graded.legible ? 'result' : 'unreadable');
      if (graded.legible) {
        const right = graded.lines.filter(line => line.correct).length;
        playMissionSound(right * 2 >= graded.lines.length ? 'voice-stamp' : 'try-again');
      }
    } catch {
      if (request.current === controller) setStep('failed');
    } finally {
      clearTimeout(timer);
    }
  }, [items, lesson.content_revision, lesson.id, playMissionSound]);

  const phoneCamera = useCallback(async () => {
    let photo;
    scanning.current = true;
    try { photo = await takeDictationPhoto(); } catch { photo = { cancelled: true as const }; } finally { scanning.current = false; }
    if ('denied' in photo) { setStep('denied'); return; }
    // A device without a camera (2026-12-07) says so once and goes on; it is not offered again.
    if ('noCamera' in photo) { setStep('noCamera'); return; }
    if ('cancelled' in photo) return;
    await grade(photo.base64);
  }, [grade]);

  const scan = useCallback(async () => {
    stopAudio();
    if (!guidedCameraAvailable()) { await phoneCamera(); return; }
    let allowed = false;
    scanning.current = true;
    try { allowed = await allowGuidedCamera(); } catch { /* Shown as a camera that is not allowed. */ } finally { scanning.current = false; }
    if (!allowed) { setStep('denied'); return; }
    if (step !== 'camera') beforeCamera.current = step;
    setStep('camera');
  }, [phoneCamera, step, stopAudio]);

  const closeCamera = useCallback(() => setStep(beforeCamera.current), []);
  const cameraUnavailable = useCallback(() => { closeCamera(); void phoneCamera(); }, [closeCamera, phoneCamera]);

  const nextLine = useCallback(() => { stopAudio(); setIndex(current => Math.min(current + 1, items.length - 1)); }, [items.length, stopAudio]);

  const anotherRound = useCallback(() => {
    stopAudio();
    const dictated = new Set([...used, ...items.map(line => line.asset.id)]);
    setUsed(dictated);
    setItems(pickDictationItems(lesson, Math.random, DICTATION_ITEM_COUNT, dictated));
    setLines(null);
    setIndex(0);
    setStep('listen');
  }, [items, lesson, stopAudio, used]);

  // A round of only the lines read wrong, in the same order (user request 2026-12-07).
  const missed = step === 'result' && lines ? items.filter((_, position) => lines[position] && !lines[position].correct) : [];
  const repeatMissed = useCallback(() => {
    stopAudio();
    setUsed(current => new Set([...current, ...items.map(line => line.asset.id)]));
    setItems(missed);
    setLines(null);
    setIndex(0);
    setStep('listen');
  }, [items, missed, stopAudio]);

  // No dictation score (2026-12-04): leaving goes to the lesson's own result screen.
  const finish = useCallback(() => { stopAudio(); onDone(); }, [onDone, stopAudio]);

  useBackAction(finish);

  const allRight = Boolean(lines?.length) && Boolean(lines?.every(line => line.correct));
  const pose = step === 'grading' ? 'grading' : step === 'result' && allRight ? 'cheer' : 'listening';
  const listening = step === 'listen';

  if (step === 'camera') return <GuidedDictationCamera active={active} landscape={landscape} lineCount={items.length}
    onClose={closeCamera} onPhoto={image => void grade(image)} onUnavailable={cameraUnavailable} />;

  return <View style={styles.page}>
    <View style={styles.header}>
      <View accessibilityLabel={`${ui(lang, 'Dictado')} · ${ui(lang, '{current} de {total}', { current: index + 1, total: items.length })}`}
        accessible style={styles.progress}>
        <AppText color={colors.ink.secondary} variant="label">{ui(lang, 'Dictado')}</AppText>
        {items.map((_, position) => <View key={position} style={[styles.dot,
          lines && !listening ? { backgroundColor: lines[position]?.correct ? theme.accent : colors.line.strong }
            : position < index ? { backgroundColor: theme.accent }
              : position === index ? [styles.dotCurrent, { borderColor: theme.accent }] : null]} />)}
      </View>
      <IconButton accessibilityLabel={ui(lang, 'Terminar el dictado')} icon="close" onPress={finish} variant="plain" />
    </View>
    <ScrollView contentContainerStyle={[styles.body, landscape ? styles.bodyLandscape : null]}>
      <DictationMascot pose={listening && !active ? 'idle' : pose} size={mascot} />
      <View style={[styles.panel, landscape ? styles.panelLandscape : null]}>
        {listening ? <>
          <AppText align="center" color={theme.accent} variant="title">{ui(lang, 'Frase {number}', { number: index + 1 })}</AppText>
          <AppText align="center" variant="heading">{ui(lang, 'Escríbela en tu papel con su número.')}</AppText>
          <IconButton accessibilityLabel={ui(lang, 'Escuchar otra vez')} icon="volume-high" onPress={play} style={styles.speaker} variant="tonal" />
          {isLast ? <>
            <AppText align="center" color={colors.ink.secondary}>{items.length === 1 ? ui(lang, 'Ahora toma una foto de la frase.')
              : ui(lang, 'Ahora toma una foto de las {count} frases.', { count: items.length })}</AppText>
            <Button icon="camera-outline" label={ui(lang, 'Listo, tomar foto')} onPress={() => void scan()} />
          </> : <Button icon="arrow-forward" label={ui(lang, 'Siguiente frase')} onPress={nextLine} />}
        </> : null}
        {step === 'grading' ? <AppText align="center" variant="heading">{ui(lang, 'Revisando…')}</AppText> : null}
        {step === 'result' && lines ? <>
          <AppText align="center" color={allRight ? colors.status.success : colors.ink.primary} variant="title">
            {allRight ? ui(lang, '¡Muy bien!') : ui(lang, 'Compara tus frases.')}
          </AppText>
          {lines.map((line, position) => <LineResult key={`${position}-${line.expected}`} line={line} number={position + 1} />)}
          {allRight ? null : <Button icon="camera-outline" label={ui(lang, 'Otra foto')} onPress={() => void scan()} variant="tonal" />}
          {missed.length ? <>
            <AppText align="center" variant="heading">
              {missed.length === 1 ? ui(lang, '¿Repetimos la que fallaste?') : ui(lang, '¿Repetimos las que fallaste?')}
            </AppText>
            <Button icon="repeat" label={missed.length === 1 ? ui(lang, 'Repetir la que fallé')
              : ui(lang, 'Repetir las {count} que fallé', { count: missed.length })} onPress={repeatMissed} />
            <Button icon="refresh" label={ui(lang, 'Otras {count} frases', { count: DICTATION_ITEM_COUNT })} onPress={anotherRound} variant="tonal" />
          </> : <>
            <AppText align="center" variant="heading">{ui(lang, '¿Otras {count} frases o continuamos?', { count: DICTATION_ITEM_COUNT })}</AppText>
            <Button icon="refresh" label={ui(lang, 'Otras {count} frases', { count: DICTATION_ITEM_COUNT })} onPress={anotherRound} />
          </>}
          <Button label={ui(lang, 'Continuar')} onPress={finish} variant="outline" />
        </> : null}
        {step === 'unreadable' || step === 'failed' ? <>
          <AppText align="center" variant="heading">
            {step === 'unreadable' ? ui(lang, 'No pude leerlo. Toma otra foto con buena luz.') : ui(lang, 'No pudimos revisar la foto. Inténtalo otra vez.')}
          </AppText>
          <Button icon="camera-outline" label={ui(lang, 'Otra foto')} onPress={() => void scan()} />
          <Button label={ui(lang, 'Continuar')} onPress={finish} variant="outline" />
        </> : null}
        {step === 'noCamera' ? <>
          <AppText align="center" variant="heading">{ui(lang, 'Este dispositivo no tiene cámara para leer tu papel.')}</AppText>
          <Button label={ui(lang, 'Continuar')} onPress={finish} />
        </> : null}
        {step === 'denied' ? <>
          <AppText align="center" variant="heading">{ui(lang, 'Para leer tu papel, permite la cámara en los ajustes.')}</AppText>
          <Button label={ui(lang, 'Continuar')} onPress={finish} />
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
  compare: { gap: spacing.xs },
  divider: { backgroundColor: colors.line.soft, height: 1, marginVertical: spacing.xs },
  words: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  wrongWord: { backgroundColor: colors.status.errorTint, borderRadius: radii.sm, paddingHorizontal: spacing.xs, textDecorationLine: 'line-through' },
  missingWord: { backgroundColor: colors.teal[100], borderRadius: radii.sm, paddingHorizontal: spacing.xs },
});
