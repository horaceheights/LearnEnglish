import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, ScrollView, StyleSheet, View } from 'react-native';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { resultSummary, remainingReviewCards, type LessonResult } from '../lessonResult';
import { BrandBar } from './BrandHeader';
import { LessonPracticeEntry } from './LessonPracticeEntry';
import { practiceAfterLesson } from '../lessonPractice';
import { NeoAfterUnit } from './NeoPracticeEntry';
import { neoAfterLesson, neoUnitLessons } from '../neoPractice';
import type { CoachMessage } from '../hooks/useLessonCoach';
import type { SectionHostVoice } from '../sectionHost';
import { LessonEnding } from './LessonEnding';
import { colors, radii, spacing } from '../theme';
import type { Lesson, LessonSummary } from '../types';
import { AppText, Button, Card, Chip, LanguageThemeProvider, ScenePhoto, languageScene, useLanguageTheme, type ButtonVariant } from '../ui';
import { useMissionSoundEffects } from '../missionSoundEffects';
import { ui } from '../uiText';
import { targetLanguageForLesson, useUiLanguage } from '../uiLanguage';

const HAPPY = require('../../assets/mascots/soft3d/celebrating.png');
const FRIENDLY = require('../../assets/mascots/soft3d/listening-06.png');
export const GOODBYE_MESSAGE = 'Te espero pronto para seguir practicando.';
const CONFETTI = [colors.status.warning, colors.action[600], colors.status.success];

/** The score, in the accent of the lesson's language once the lesson is passed. */
function Score({ passed, percentage }: { passed: boolean; percentage: number }) {
  const theme = useLanguageTheme();
  return <AppText color={passed ? theme.accent : colors.ink.primary} variant="numeral">{percentage}%</AppText>;
}

function ResultMascot({ happy, moving, size, onPhoto = false }: { happy: boolean; moving: boolean; size: number; onPhoto?: boolean }) {
  const motion = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!moving) return;
    const animation = Animated.sequence([
      Animated.timing(motion, { toValue: 1, duration: 230, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(motion, { toValue: 0, duration: 400, easing: Easing.bounce, useNativeDriver: true }),
      Animated.timing(motion, { toValue: .6, duration: 190, useNativeDriver: true }),
      Animated.timing(motion, { toValue: 0, duration: 400, easing: Easing.bounce, useNativeDriver: true }),
    ]);
    animation.start();
    return () => { animation.stop(); motion.setValue(0); };
  }, [motion, moving]);
  return <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[styles.mascotScene, { height: size + 18, width: size + 24 }]}>
    <View style={[styles.halo, onPhoto ? styles.haloOnPhoto : null, { width: size * .8, height: size * .8 }]} />
    <Animated.Image resizeMode="contain" source={happy ? HAPPY : FRIENDLY} style={{ width: size, height: size,
      transform: [{ translateY: motion.interpolate({ inputRange: [0, 1], outputRange: [0, -12] }) },
        { rotate: motion.interpolate({ inputRange: [0, 1], outputRange: ['0deg', happy ? '-4deg' : '4deg'] }) }] }} />
  </View>;
}

export function LessonResultScreen({ result, lessonLabel, hasNext, nextLessonName = '', onNext, onLessons, onRestart, onReview, onExit,
  width, height, active, celebrate, saving, error, onRetrySave, offline = false, lesson, catalog = [], sequence = [], qaMode = false, ending = null }: {
  result: LessonResult; lessonLabel: string; hasNext: boolean; nextLessonName?: string; onNext: () => void; onLessons: () => void;
  onRestart: () => void; onReview: () => void; onExit: () => void; width: number; height: number;
  active: boolean; celebrate: boolean; saving: boolean; error: string;
  onRetrySave: () => void;
  offline?: boolean; lesson?: Lesson; catalog?: LessonSummary[];
  /** Every course's lessons in order, so the end of a unit is known in every language. */
  sequence?: Parameters<typeof neoAfterLesson>[1]; qaMode?: boolean;
  /** The squirrel's spoken closing, where the lesson has one. */
  ending?: { live: CoachMessage | null; recorded: SectionHostVoice } | null;
}) {
  const lang = useUiLanguage();
  const reduceMotion = useReducedMotion();
  const summary = resultSummary(result);
  const landscape = width > height;
  const compact = height < 730;
  const burst = useRef(new Animated.Value(0)).current;
  const played = useRef(false);
  const [practicing, setPracticing] = useState(false);
  const { playMissionSound, stopMissionSound } = useMissionSoundEffects({ enabled: true, isAppActive: active, reducedStimulation: reduceMotion });
  useEffect(() => {
    if (!summary.passed || !celebrate || !active || reduceMotion || played.current) return;
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (cancelled || reduced || played.current) return;
      played.current = true;
      playMissionSound('lesson-passed');
      Animated.timing(burst, { toValue: 1, duration: 2200, useNativeDriver: true }).start();
    });
    return () => { cancelled = true; stopMissionSound(); burst.stopAnimation(); };
  }, [active, burst, celebrate, playMissionSound, reduceMotion, stopMissionSound, summary.passed]);
  const openPractice = () => { stopMissionSound(); setPracticing(true); };
  const actionsDisabled = saving || Boolean(error);
  const button = (label: string, onPress: () => void, variant: ButtonVariant = 'tonal', recommended = false, detail = '') => (
    <Button accessibilityLabel={[label, detail, recommended ? 'Recomendado' : ''].filter(Boolean).join('. ')}
      detail={detail || (recommended ? 'RECOMENDADO' : undefined)} disabled={actionsDisabled}
      icon={detail ? 'arrow-forward' : undefined} label={label} onPress={onPress} variant={variant} />
  );
  const score = summary.pending ? null : <Score passed={summary.passed} percentage={summary.percentage} />;
  // The lesson's language gives the screen its accent and, upright, its place.
  const target = targetLanguageForLesson(result.lessonId);
  const scene = landscape ? null : languageScene(target);
  return <LanguageThemeProvider target={target}><ScrollView style={styles.page} contentContainerStyle={styles.pageContent}>
    {scene ? <ScenePhoto fade="bottom" source={scene.hero} style={[styles.scene, { height: compact ? 240 : 330 }]} /> : null}
    <View style={styles.brandRow}>
      <BrandBar disabled={actionsDisabled} onPhoto={Boolean(scene)} logoLabel={ui(lang, 'Neoglot. Volver a las lecciones')} note={lessonLabel} onLogoPress={onLessons} />
    </View>
    <View style={[styles.body, landscape ? styles.landscape : null]}>
      <View style={styles.hero}>
        {ending ? <LessonEnding active={active && !practicing} celebrated={summary.passed && celebrate && !reduceMotion}
          live={ending.live} recorded={ending.recorded} row={false} size={landscape ? Math.min(150, height * .3) : compact ? 110 : 150} />
          : <ResultMascot happy={summary.passed} moving={active && celebrate && !reduceMotion} onPhoto={Boolean(scene)} size={landscape ? Math.min(235, height * .48) : compact ? 130 : 185} />}
        {summary.passed && celebrate && !reduceMotion ? <View pointerEvents="none" accessible={false} style={styles.confetti}>
          {Array.from({ length: 12 }, (_, index) => <Animated.View key={index} style={[styles.particle, {
            left: `${8 + (index * 19) % 84}%`, backgroundColor: CONFETTI[index % 3],
            opacity: burst.interpolate({ inputRange: [0, .15, .85, 1], outputRange: [0, 1, 1, 0] }),
            transform: [{ translateY: burst.interpolate({ inputRange: [0, 1], outputRange: [0, 130] }) },
              { rotate: `${index * 37}deg` }],
          }]} />)}
        </View> : null}
        <Chip label={summary.pending ? ui(lang, 'RESULTADO PENDIENTE') : summary.passed ? ui(lang, 'LECCIÓN APROBADA') : ui(lang, 'SIGAMOS PRACTICANDO')}
          style={styles.status} tone={summary.passed ? 'success' : 'notice'} />
        <AppText accessibilityRole="header" align="center" variant={compact ? 'title' : 'display'}>
          {summary.pending ? ui(lang, 'Sigamos aprendiendo') : summary.passed ? hasNext ? ui(lang, '¡Lo lograste!') : ui(lang, '¡Curso completado!') : ui(lang, '¡Tú puedes!')}
        </AppText>
      </View>
      <View style={styles.controls}>
        <Card style={styles.scoreCard}>
          {score}
          <View style={styles.scoreCopy}>
            <AppText color={colors.ink.secondary} variant="label">{summary.pending ? ui(lang, 'Falta evaluar algunas actividades.') : summary.afterReview ? ui(lang, 'Resultado después del repaso') : ui(lang, 'Aciertos al primer intento')}</AppText>
            <AppText variant="bodyStrong">{summary.pending ? ui(lang, 'Puedes completarlas cuando tengas conexión.') : summary.passed ? ui(lang, 'Cada día hablas mejor.') : ui(lang, 'Un repaso te ayudará a mejorar.')}</AppText>
          </View>
        </Card>
        {!summary.passed ? <AppText align="center" variant="heading">{ui(lang, '¿Qué quieres hacer?')}</AppText> : null}
        <View style={styles.actions}>
          {summary.passed ? <>
            {hasNext ? button(ui(lang, 'Continuar'), onNext, 'primary', false, nextLessonName ? ui(lang, 'Siguiente lección: {name}', { name: nextLessonName }) : '') : null}
            {button(ui(lang, 'Volver a las lecciones'), onLessons, hasNext ? 'tonal' : 'primary')}
            {ending && !summary.afterReview && remainingReviewCards(result).length ? button(ui(lang, 'Repasar solo los errores'), onReview) : null}
            {summary.afterReview && remainingReviewCards(result).length ? button(ui(lang, 'Seguir repasando hasta el 100%'), onReview) : null}
          </> : <>
            {button(ui(lang, 'Reintentar toda la lección'), onRestart)}
            {remainingReviewCards(result).length ? button(summary.pending ? ui(lang, 'Completar actividades pendientes') : ui(lang, 'Repasar solo los errores'), onReview, 'primary', !summary.pending) : null}
          </>}
          <Button disabled={actionsDisabled} label={ui(lang, 'Salir')} onPress={onExit} variant="ghost" />
        </View>
        {!summary.pending && lesson && practiceAfterLesson(lesson, catalog) ? <LessonPracticeEntry lesson={lesson} scope={result.userId + ":" + result.id} active={active} disabled={actionsDisabled || offline} onOpen={openPractice} /> : null}
        {summary.passed && lesson && neoAfterLesson(lesson, sequence) ? <NeoAfterUnit unitId={neoAfterLesson(lesson, sequence)}
          userId={result.userId} lessonId={lesson.id} lessonIds={neoUnitLessons(lesson, sequence)} unlocked={qaMode}
          disabled={actionsDisabled || offline} onOpen={openPractice} /> : null}
        {saving ? <ActivityIndicator accessibilityLabel={ui(lang, 'Guardando progreso')} color={colors.teal[600]} /> : null}
        {offline && !saving && !error ? <AppText align="center" color={colors.ink.secondary} variant="label">{ui(lang, 'Tu progreso está guardado en este dispositivo. Se sincronizará cuando vuelva la conexión.')}</AppText> : null}
        {result.reviewAvailable === false && !summary.passed ? <AppText align="center" color={colors.ink.secondary} variant="label">{ui(lang, 'Este intento anterior no tiene el detalle de errores. Reintenta la lección para activar el repaso.')}</AppText> : null}
        {error ? <View style={styles.actions}><AppText accessibilityRole="alert" align="center" color={colors.status.error}>{error}</AppText>
          <Button disabled={saving} label={ui(lang, 'Guardar de nuevo')} onPress={onRetrySave} variant="outline" /></View> : null}
      </View>
    </View>
  </ScrollView></LanguageThemeProvider>;
}

export function LessonGoodbye({ onDone, width, height, active }: { onDone: () => void; width: number; height: number; active: boolean }) {
  const lang = useUiLanguage();
  const reduceMotion = useReducedMotion();
  const [screenReader, setScreenReader] = useState<boolean | null>(null);
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isScreenReaderEnabled().then((enabled) => {
      if (!mounted) return;
      setScreenReader(enabled);
      if (enabled) AccessibilityInfo.announceForAccessibility(ui(lang, GOODBYE_MESSAGE));
    });
    return () => { mounted = false; };
  }, []);
  useEffect(() => {
    if (screenReader !== false || !active) return;
    const timer = setTimeout(onDone, 3500);
    return () => clearTimeout(timer);
  }, [active, onDone, screenReader]);
  return <ScrollView style={styles.page} contentContainerStyle={[styles.goodbye, width > height ? styles.landscape : null]}>
    <ResultMascot happy={false} moving={active && !reduceMotion} size={Math.min(240, height * .35)} />
    <View style={styles.controls}>
      <AppText accessibilityRole="header" align="center" variant="display">{ui(lang, '¡Nos vemos pronto!')}</AppText>
      <AppText align="center" style={styles.goodbyeMessage} variant="reading">{ui(lang, GOODBYE_MESSAGE)}</AppText>
      <AppText align="center" color={colors.ink.secondary} variant="label">{ui(lang, 'Tu progreso está guardado.')}</AppText>
      {screenReader ? <Button label={ui(lang, 'Salir')} onPress={onDone} style={styles.goodbyeAction} /> : null}
    </View>
  </ScrollView>;
}

const styles = StyleSheet.create({
  page: { backgroundColor: colors.surface.page, flex: 1 },
  pageContent: { alignItems: 'center', flexGrow: 1, padding: spacing.lg },
  brandRow: { maxWidth: 900, width: '100%' },
  body: { alignItems: 'center', flexGrow: 1, gap: spacing.md, justifyContent: 'center', maxWidth: 900, paddingVertical: spacing.sm, width: '100%' },
  landscape: { flexDirection: 'row', gap: spacing.xl },
  hero: { alignItems: 'center', flexShrink: 1, gap: spacing.sm, position: 'relative' },
  controls: { alignItems: 'stretch', flexShrink: 1, gap: spacing.sm, maxWidth: 380, width: '100%' },
  mascotScene: { alignItems: 'center', justifyContent: 'center' },
  halo: { backgroundColor: colors.action[100], borderRadius: radii.pill, position: 'absolute' },
  haloOnPhoto: { backgroundColor: colors.surface.veil },
  scene: { left: 0, position: 'absolute', right: 0, top: 0 },
  confetti: { height: 170, position: 'absolute', top: 0, width: '100%' },
  particle: { borderRadius: 2, height: 12, position: 'absolute', width: 7 },
  status: { alignSelf: 'center' },
  scoreCard: { alignItems: 'center', flexDirection: 'row', gap: spacing.lg },
  scoreCopy: { flex: 1, gap: 2, minWidth: 0 },
  actions: { gap: spacing.sm, marginTop: spacing.xs },
  goodbye: { alignItems: 'center', flexGrow: 1, gap: spacing.xl, justifyContent: 'center', padding: spacing.xl },
  goodbyeMessage: { marginVertical: spacing.md },
  goodbyeAction: { marginTop: spacing.md },
});
