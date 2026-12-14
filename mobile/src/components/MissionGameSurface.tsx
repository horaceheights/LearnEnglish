import Ionicons from '@expo/vector-icons/Ionicons';
import { Animated, Easing, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useReducedMotion } from '../hooks/useReducedMotion';
import { fitMissionHeadScene, type HeadMarker } from '../missionTargetInteraction';
import { missionChallengeLabel } from '../missionPresentation';
import type { LessonCard, MissionGame, MissionGameTarget, TeachingClock } from '../types';
import { OptionMediaImage } from './OptionMediaImage';
import { ProhibitSign } from './ProhibitSign';
import { missionProhibitSign } from '../prohibitSign';
import { TutorButton } from './TutorButton';
import { useMissionTransition } from '../hooks/useMissionTransition';
import type { TutorMissionFocus } from '../lessonTutor';
import { MissionConversationDecision } from './MissionConversationDecision';
import { ui } from '../uiText';
import { useUiLanguage } from '../uiLanguage';

type Result = 'correct' | 'wrong' | null;

type Props = {
  card: LessonCard & { mission_game: MissionGame };
  cueOrder: number[];
  cueUnavailable: boolean;
  interactionReady: boolean;
  paused?: boolean;
  onTutor?: () => void;
  onTutorInset?: (height: number) => void;
  onTutorFocus?: (focus: TutorMissionFocus) => void;
  landscapeHeader?: ReactNode;
  onCueRequest: (cueIndex: number) => void;
  /** Set when the rule buzzer starts for a clue: that clue's prohibit sign shows and blinks. */
  prohibitBlink?: { cueIndex: number; key: number } | null;
  onMisstep: (optionIds: string[]) => void;
  onTargetFound: () => void;
  onSubmit: (optionIds: string[]) => void;
  result: Result;
  decisionImageUrl?: string | null;
  decisionClockCues?: TeachingClock[];
  onDecisionResponse?: () => Promise<boolean>;
  onDecisionAdvance?: () => void;
  onDecisionRetry?: () => void;
};

function TargetDot({
  disabled,
  isSolved,
  isWrong,
  onPress,
  marker,
  target,
}: {
  disabled: boolean;
  isSolved: boolean;
  isWrong: boolean;
  onPress: () => void;
  marker: HeadMarker;
  target: MissionGameTarget;
}) {
  const lang = useUiLanguage();
  const reduceMotion = useReducedMotion();
  const pulse = useRef(new Animated.Value(0)).current;
  const { collective, width: targetWidth, height: targetHeight } = marker;

  useEffect(() => {
    pulse.stopAnimation();
    if (reduceMotion || isSolved) {
      pulse.setValue(0);
      return undefined;
    }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, {
        duration: 760,
        easing: Easing.out(Easing.quad),
        toValue: 1,
        useNativeDriver: true,
      }),
      Animated.timing(pulse, {
        duration: 380,
        easing: Easing.in(Easing.quad),
        toValue: 0,
        useNativeDriver: true,
      }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [isSolved, pulse, reduceMotion]);

  return (
    <Pressable
      accessibilityHint={target.subject_kind === 'object' ? ui(lang, 'Escucha la frase y toca si describe este objeto, lugar o grupo.') : ui(lang, 'Escucha la frase y toca si describe a esta persona o grupo.')}
      accessibilityLabel={target.label_es || 'Persona'}
      accessibilityRole="button"
      accessibilityState={{ disabled, selected: isSolved }}
      disabled={disabled || isSolved}
      onPress={onPress}
      style={[
        styles.targetHitArea,
        {
          left: marker.x,
          top: marker.y,
          height: targetHeight,
          width: targetWidth,
        },
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.pulseRing,
          collective ? [styles.pulseRingCollective, { width: targetWidth - 8 }] : null,
          isWrong ? styles.pulseRingWrong : null,
          {
            opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.72, 0.06] }),
            transform: [{
              scale: pulse.interpolate({
                inputRange: [0, 1],
                outputRange: [0.9, 1.12],
              }),
            }],
          },
        ]}
      />
      <View style={[
        styles.targetDot,
        collective ? [styles.targetDotCollective, { width: targetWidth - 14 }] : null,
        isWrong ? styles.targetDotWrong : null,
        isSolved ? styles.targetDotSolved : null,
      ]}>
        <Ionicons
          color="#fff"
          name={isSolved ? 'checkmark' : collective ? target.subject_kind === 'object' ? 'layers' : 'people' : 'radio-button-on'}
          size={isSolved ? 22 : collective ? 18 : 16}
        />
      </View>
    </Pressable>
  );
}

export function MissionGameSurface({
  card,
  cueOrder,
  cueUnavailable,
  interactionReady,
  landscapeHeader,
  paused = false,
  onTutor,
  onTutorFocus,
  onTutorInset,
  onCueRequest,
  prohibitBlink = null,
  onMisstep,
  onTargetFound,
  onSubmit,
  result,
  decisionImageUrl,
  decisionClockCues,
  onDecisionResponse,
  onDecisionAdvance,
  onDecisionRetry,
}: Props) {
  const lang = useUiLanguage();
  const { height: viewportHeight, width: viewportWidth } = useWindowDimensions();
  const game = card.mission_game;
  const [cueIndex, setCueIndex] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [showCompletionScene, setShowCompletionScene] = useState(false);
  const [solvedTargetIds, setSolvedTargetIds] = useState<string[]>([]);
  const [wrongTargetId, setWrongTargetId] = useState<string | null>(null);
  const [sceneSlotSize, setSceneSlotSize] = useState({ height: 0, width: 0 });
  const scheduleTransition = useMissionTransition(paused, card.slide_id);
  const [submittedTarget, setSubmittedTarget] = useState<string | undefined>();
  const selectionLockRef = useRef(false);
  const currentCue = game.cues[cueOrder[cueIndex] ?? cueIndex] ?? game.cues[0];
  const completionScene = showCompletionScene ? game.completion_scene : undefined;
  // A rule's sign shows only once its own clue has started, never ahead of the answer.
  const prohibitAnchor = !completionScene && prohibitBlink?.cueIndex === cueIndex
    ? missionProhibitSign(card, currentCue) : null;
  const heroImageUrl = completionScene?.image_url || card.prompt_image_url
    || card.options.find((option) => option.image_url)?.image_url
    || '';
  const useLandscapeGameRail = viewportWidth > viewportHeight && viewportHeight < 600;
  const landscapeInstruction = game.targets.every(target => target.subject_kind === 'object')
    ? game.instruction_es
    : game.targets.every((target) => (target.head_anchors?.length ?? 1) > 1)
    ? ui(lang, 'Escucha y toca al grupo.')
    : game.targets.some((target) => (target.head_anchors?.length ?? 1) > 1)
      ? ui(lang, 'Escucha y toca a la persona o al grupo.')
      : ui(lang, 'Escucha y toca a la persona.');
  const resolving = Boolean(feedback);
  const disabled = paused || !interactionReady || resolving || showCompletionScene || result === 'correct';
  const cueProgress = useMemo(
    () => ui(lang, '{current} de {total}', { current: Math.min(cueIndex + 1, game.cues.length), total: game.cues.length }),
    [cueIndex, game.cues.length, lang],
  );
  const sceneFrame = useMemo(
    () => fitMissionHeadScene(
      sceneSlotSize.width,
      sceneSlotSize.height,
      game.targets,
    ),
    [game.targets, sceneSlotSize.height, sceneSlotSize.width],
  );

  useEffect(() => {
    setCueIndex(0);
    setFeedback('');
    setShowCompletionScene(false);
    setSolvedTargetIds([]);
    setWrongTargetId(null);
    selectionLockRef.current = false;
    setSubmittedTarget(undefined);
  }, [card.slide_id]);

  useEffect(() => {
    if (game.kind === 'conversation-decision') return;
    onTutorFocus?.({ slide_id: card.slide_id || '', cue_index: cueOrder[cueIndex] ?? cueIndex, target_id: submittedTarget });
  }, [card.slide_id, cueOrder, cueIndex, submittedTarget, onTutorFocus, game.kind]);

  const chooseTarget = useCallback((target: MissionGameTarget) => {
    if (disabled || !currentCue || selectionLockRef.current) return;
    selectionLockRef.current = true;
    setSubmittedTarget(target.id);
    if (target.id !== currentCue.target_id) {
      setWrongTargetId(target.id);
      setFeedback(ui(lang, 'Escucha otra vez. Tus aciertos siguen guardados.'));
      onMisstep([target.id]);
      scheduleTransition(() => {
        setWrongTargetId(null);
        setFeedback('');
        selectionLockRef.current = false;
        onCueRequest(cueIndex);
      }, 850);
      return;
    }

    const nextSolved = [...new Set([...solvedTargetIds, target.id])];
    setSolvedTargetIds(nextSolved);
    setWrongTargetId(null);
    setFeedback(currentCue.answer_text);
    onTargetFound();
    scheduleTransition(() => {
      const nextCueIndex = cueIndex + 1;
      if (nextCueIndex < game.cues.length) {
        setSubmittedTarget(undefined);
        setCueIndex(nextCueIndex);
        setFeedback('');
        selectionLockRef.current = false;
        onCueRequest(nextCueIndex);
        return;
      }
      if (game.completion_scene) {
        setFeedback('');
        setShowCompletionScene(true);
        selectionLockRef.current = false;
      } else {
        onSubmit(game.cues.map((cue) => cue.option_id));
      }
    }, 2200);
  }, [cueIndex, currentCue, disabled, game.cues, game.completion_scene, onCueRequest, onMisstep, onSubmit, onTargetFound, solvedTargetIds, scheduleTransition]);

  if (game.kind === 'conversation-decision') {
    return <MissionConversationDecision card={card} imageUrl={decisionImageUrl || card.prompt_image_url} clockCues={decisionClockCues}
      interactionReady={interactionReady} cueUnavailable={cueUnavailable} paused={paused}
      landscapeHeader={landscapeHeader} onTutor={onTutor} onTutorInset={onTutorInset}
      onReplay={() => onCueRequest(0)} onSubmit={onSubmit}
      onResponse={onDecisionResponse || (() => Promise.resolve(false))}
      onAdvance={onDecisionAdvance || (() => undefined)} onRetry={onDecisionRetry || (() => undefined)} />;
  }
  if (!currentCue || !heroImageUrl) return null;

  const moreHelp = submittedTarget && submittedTarget !== currentCue.target_id && onTutor
    ? <TutorButton more onPress={onTutor} /> : null;
  const instructionPanel = (
    <View onLayout={event => onTutorInset?.(useLandscapeGameRail ? 0 : event.nativeEvent.layout.height + 8)} style={[
      styles.instructionPanel,
      useLandscapeGameRail ? styles.instructionPanelLandscape : null,
      useLandscapeGameRail && feedback ? (wrongTargetId ? styles.landscapeWrong : styles.landscapeCorrect) : null,
    ]}>
      <View style={[styles.instructionCopy, useLandscapeGameRail ? styles.instructionCopyLandscape : null]}>
        <View style={[styles.instructionMeta, useLandscapeGameRail ? styles.instructionMetaLandscape : null]}>
          {!useLandscapeGameRail ? <Text style={styles.kindLabel}>{missionChallengeLabel(game)}</Text> : null}
          <Text style={styles.cueProgress}>{completionScene ? ui(lang, 'LA HISTORIA CONTINÚA') : `PISTA ${cueProgress}`}</Text>
        </View>
        <Text accessibilityLiveRegion={completionScene || useLandscapeGameRail ? 'polite' : 'none'} adjustsFontSizeToFit minimumFontScale={0.78} numberOfLines={useLandscapeGameRail ? 4 : completionScene ? 3 : 2} style={styles.instruction}>
          {completionScene ? completionScene.context_es : useLandscapeGameRail && feedback ? feedback
            : useLandscapeGameRail && cueUnavailable ? ui(lang, 'Toca el botón de sonido para escuchar otra vez.')
              : useLandscapeGameRail ? landscapeInstruction : game.instruction_es}
        </Text>
      </View>
      {completionScene ? <Pressable
        accessibilityRole="button"
        accessibilityLabel={ui(lang, 'Continuar la historia')}
        disabled={paused || result === 'correct'}
        onPress={() => {
          if (selectionLockRef.current) return;
          selectionLockRef.current = true;
          onSubmit(game.cues.map(cue => cue.option_id));
        }}
        style={styles.audioButton}
      ><Ionicons color="#fff" name="arrow-forward" size={23} /></Pressable> : <Pressable
        accessibilityHint={ui(lang, 'Reproduce otra vez la frase en inglés.')}
        accessibilityLabel={ui(lang, 'Repetir la frase')}
        accessibilityRole="button"
        disabled={paused || resolving || result === 'correct'}
      hitSlop={useLandscapeGameRail ? 0 : 7}
        onPress={() => onCueRequest(cueIndex)}
        style={({ pressed }) => [
          styles.audioButton,
          useLandscapeGameRail ? styles.audioButtonLandscape : null,
          !interactionReady && !cueUnavailable ? styles.audioButtonPlaying : null,
          cueUnavailable ? styles.audioButtonRetry : null,
          pressed ? styles.pressed : null,
        ]}
      >
        <Ionicons
          color="#fff"
          name={cueUnavailable || interactionReady ? 'volume-high' : 'volume-medium'}
          size={23}
        />
      </Pressable>}
    </View>
  );
  const progressDots = (
    <View style={styles.progressDots}>
      {game.cues.map((cue, index) => (
        <View
          accessibilityLabel={ui(lang, 'Pista {number}', { number: index + 1 })}
          key={cue.id}
          style={[
            styles.progressDot,
            index < cueIndex ? styles.progressDotDone : null,
            index === cueIndex ? styles.progressDotCurrent : null,
          ]}
        />
      ))}
    </View>
  );

  return (
    <View style={[styles.surface, useLandscapeGameRail ? styles.surfaceLandscape : null]}>
      {useLandscapeGameRail ? (
        <View style={styles.landscapeRail}>
          {landscapeHeader}
          {instructionPanel}
          {moreHelp}
        </View>
      ) : instructionPanel}

      <View
        onLayout={({ nativeEvent }) => {
          const width = Math.round(nativeEvent.layout.width * 2) / 2;
          const height = Math.round(nativeEvent.layout.height * 2) / 2;
          setSceneSlotSize((current) => (
            current.width === width && current.height === height ? current : { height, width }
          ));
        }}
        style={[styles.sceneSlot, useLandscapeGameRail ? styles.sceneSlotLandscape : null]}
      >
        {sceneFrame ? (
          <View style={{ height: sceneFrame.height, width: sceneFrame.width }}>
            <View style={[styles.imageFrame, {
              left: sceneFrame.imageX - 4, top: sceneFrame.imageY - 4,
              width: sceneFrame.imageWidth + 8, height: sceneFrame.imageHeight + 8,
            }]}>
              <View style={styles.sceneCanvas}>
              <OptionMediaImage accessibilityLabel={completionScene?.context_es || ui(lang, 'Escena de la misión')} imageUrl={heroImageUrl} />
              <ProhibitSign anchor={prohibitAnchor} blinkKey={prohibitBlink?.key ?? 0} />

              {!completionScene && !useLandscapeGameRail && !interactionReady && !feedback && !cueUnavailable ? (
                <View pointerEvents="none" style={styles.listeningBadge}>
                  <Ionicons color="#fff" name="ear" size={18} />
                  <Text style={styles.listeningText}>{ui(lang, 'Escucha…')}</Text>
                </View>
              ) : null}

              {!completionScene && !useLandscapeGameRail && cueUnavailable && !feedback ? (
                <View accessibilityLiveRegion="assertive" pointerEvents="none" style={styles.retryBadge}>
                  <Ionicons color="#fff" name="volume-high" size={19} />
                  <Text style={styles.retryText}>{ui(lang, 'El audio no se pudo reproducir. Toca el botón de sonido.')}</Text>
                </View>
              ) : null}

              {!useLandscapeGameRail && feedback ? (
                <View accessibilityLiveRegion="polite" pointerEvents="none" style={[
                  styles.feedback,
                  wrongTargetId ? styles.feedbackWrong : styles.feedbackCorrect,
                ]}>
                  <Ionicons color="#fff" name={wrongTargetId ? 'ear' : 'checkmark-circle'} size={22} />
                  <Text adjustsFontSizeToFit minimumFontScale={0.74} numberOfLines={2} style={styles.feedbackText}>
                    {feedback}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
          <View pointerEvents={disabled ? 'none' : 'box-none'} style={StyleSheet.absoluteFill}>
            {!completionScene ? sceneFrame.markers.map((marker, index) => (
              <View key={marker.id} pointerEvents="box-none" style={StyleSheet.absoluteFill}>
                {!marker.chest && (marker.leaderHeads || marker.heads).map((head, headIndex) => {
                  const fromX = marker.leaderFrom?.x ?? marker.x + marker.width / 2;
                  const fromY = marker.leaderFrom?.y ?? marker.y + marker.height - 7;
                  const dx = head.x - fromX;
                  const dy = head.y - 3 - fromY;
                  const length = Math.hypot(dx, dy);
                  return <View key={headIndex} pointerEvents="none" style={{
                    position: 'absolute', backgroundColor: '#fff', borderColor: '#245f53',
                    borderWidth: .5, height: 3, width: length,
                    left: (fromX + head.x) / 2 - length / 2,
                    top: (fromY + head.y - 3) / 2 - 1.5,
                    transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
                  }} />;
                })}
                <TargetDot disabled={disabled}
                  isSolved={solvedTargetIds.includes(marker.id)}
                  isWrong={wrongTargetId === marker.id}
                  onPress={() => chooseTarget(game.targets[index])}
                  marker={marker} target={game.targets[index]} />
              </View>
            )) : null}
          </View>
          </View>
        ) : null}
      </View>

      {!useLandscapeGameRail && !completionScene ? <>{moreHelp}{progressDots}</> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  surface: { alignSelf: 'center', flex: 1, gap: 8, maxWidth: 900, minHeight: 0, width: '100%' },
  surfaceLandscape: { flexDirection: 'row', maxWidth: '100%' },
  landscapeRail: { flexBasis: '30%', flexGrow: 0, flexShrink: 0, gap: 8, justifyContent: 'space-between', maxWidth: 280, minWidth: 210 },
  instructionPanel: { alignItems: 'center', backgroundColor: '#fffdf7', borderColor: '#9bcdbf', borderRadius: 17, borderWidth: 1.5, flexDirection: 'row', gap: 10, paddingHorizontal: 12, paddingVertical: 8 },
  instructionPanelLandscape: { alignItems: 'stretch', flexDirection: 'column', gap: 0, paddingHorizontal: 10, paddingVertical: 4, position: 'relative' },
  instructionMetaLandscape: { alignItems: 'flex-start', justifyContent: 'center', minHeight: 48, paddingRight: 50 },
  audioButtonLandscape: { position: 'absolute', right: 8, top: 4 },
  landscapeCorrect: { backgroundColor: '#e5f6ec', borderColor: '#32a77e' },
  landscapeWrong: { backgroundColor: '#fff0e8', borderColor: '#c95048' },
  instructionCopy: { flex: 1, minWidth: 0 },
  // Reset the portrait flex shorthand too: Yoga otherwise retains a zero basis
  // and collapses the panel while its text/speaker overflow below the viewport.
  instructionCopyLandscape: { flex: 0, flexBasis: 'auto', flexGrow: 0, flexShrink: 1 },
  instructionMeta: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  kindLabel: { color: '#d86643', fontSize: 10, fontWeight: '900', letterSpacing: 0.8 },
  cueProgress: { color: '#477069', fontSize: 10, fontWeight: '900', letterSpacing: 0.4 },
  instruction: { color: '#203c37', fontSize: 15, fontWeight: '900', lineHeight: 19, marginTop: 2 },
  audioButton: { alignItems: 'center', backgroundColor: '#278c73', borderRadius: 15, height: 48, justifyContent: 'center', width: 48 },
  audioButtonPlaying: { backgroundColor: '#d06845' },
  audioButtonRetry: { backgroundColor: '#b9553f' },
  sceneSlot: { alignItems: 'center', flex: 1, justifyContent: 'center', minHeight: 0, width: '100%' },
  sceneSlotLandscape: { width: 'auto' },
  imageFrame: { position: 'absolute', backgroundColor: '#dbe8e2', borderColor: '#fff', borderRadius: 22, borderWidth: 4, overflow: 'hidden' },
  sceneCanvas: { borderRadius: 18, flex: 1, overflow: 'hidden', position: 'relative' },
  targetHitArea: { alignItems: 'center', justifyContent: 'center', position: 'absolute' },
  pulseRing: { backgroundColor: 'rgba(255,255,255,0.72)', borderColor: '#f4c75f', borderRadius: 999, borderWidth: 3, height: 38, position: 'absolute', width: 38 },
  pulseRingCollective: { height: 42 },
  pulseRingWrong: { borderColor: '#e15d52' },
  targetDot: { alignItems: 'center', backgroundColor: '#245f53', borderColor: '#fff', borderRadius: 999, borderWidth: 3, elevation: 6, height: 38, justifyContent: 'center', shadowColor: '#173a34', shadowOffset: { height: 2, width: 0 }, shadowOpacity: 0.34, shadowRadius: 4, width: 38 },
  targetDotCollective: { height: 38 },
  targetDotWrong: { backgroundColor: '#c95048' },
  targetDotSolved: { backgroundColor: '#32a77e', borderColor: '#dcfff3' },
  listeningBadge: { alignItems: 'center', alignSelf: 'center', backgroundColor: 'rgba(24,58,53,0.92)', borderRadius: 999, bottom: 14, flexDirection: 'row', gap: 7, paddingHorizontal: 13, paddingVertical: 7, position: 'absolute' },
  listeningText: { color: '#fff', fontSize: 13, fontWeight: '900' },
  retryBadge: { alignItems: 'center', alignSelf: 'center', backgroundColor: 'rgba(151,71,55,0.96)', borderColor: 'rgba(255,255,255,0.9)', borderRadius: 16, borderWidth: 2, bottom: 12, flexDirection: 'row', gap: 7, maxWidth: '92%', minHeight: 48, paddingHorizontal: 14, paddingVertical: 8, position: 'absolute' },
  retryText: { color: '#fff', flexShrink: 1, fontSize: 15, fontWeight: '900', lineHeight: 19, textAlign: 'center' },
  feedback: { alignItems: 'center', alignSelf: 'center', borderColor: 'rgba(255,255,255,0.88)', borderRadius: 16, borderWidth: 2, bottom: 12, flexDirection: 'row', gap: 7, maxWidth: '92%', minHeight: 48, paddingHorizontal: 14, paddingVertical: 8, position: 'absolute' },
  feedbackCorrect: { backgroundColor: 'rgba(29,126,96,0.96)' },
  feedbackWrong: { backgroundColor: 'rgba(151,71,55,0.96)' },
  feedbackText: { color: '#fff', flexShrink: 1, fontSize: 16, fontWeight: '900', lineHeight: 20, textAlign: 'center' },
  progressDots: { alignItems: 'center', flexDirection: 'row', gap: 6, justifyContent: 'center', minHeight: 9 },
  progressDot: { backgroundColor: '#d5ddd8', borderRadius: 999, height: 7, width: 7 },
  progressDotDone: { backgroundColor: '#56ae91' },
  progressDotCurrent: { backgroundColor: '#d77b4c', width: 22 },
  pressed: { opacity: 0.76, transform: [{ scale: 0.96 }] },
});
