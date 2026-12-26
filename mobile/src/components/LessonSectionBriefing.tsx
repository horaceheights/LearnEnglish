import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useReducedMotion } from '../hooks/useReducedMotion';
import { LESSON_STAGE_COLORS } from '../lessonStageTheme';
import type { SectionBriefing } from '../lessonSectionBriefing';
import { sectionHostVoice, type SectionHostStage, type SectionHostVoice } from '../sectionHost';
import { colors, elevation, radii, spacing } from '../theme';
import type { LessonCard } from '../types';
import { AppText } from '../ui';
import { usePressFeedback } from '../ui/usePressFeedback';
import { SECTION_POSES, SectionHost, type HostPart } from './SectionHost';
import { StageJourney, stageIcon } from './StageJourney';
import { ui } from '../uiText';
import { useUiLanguage } from '../uiLanguage';

type Props = {
  active: boolean;
  briefing: SectionBriefing;
  cards: LessonCard[];
  lessonId: string;
  onContinue: () => void;
  /** What the squirrel says about the answers just given, before the message. */
  reaction?: SectionHostVoice | null;
};

const ENTRANCE_MS = 260;

// Gold needs dark ink for contrast; every other journey colour carries white.
function foregroundFor(color: string) {
  return color === LESSON_STAGE_COLORS[4] ? colors.ink.primary : colors.ink.inverse;
}

export function LessonSectionBriefing({ active, briefing, cards, lessonId, onContinue, reaction = null }: Props) {
  const lang = useUiLanguage();
  const reduceMotion = useReducedMotion();
  const entrance = useRef(new Animated.Value(0)).current;
  const { onPressIn, onPressOut, pressStyle } = usePressFeedback();
  const { height, width } = useWindowDimensions();
  const landscape = width > height;
  // Portrait: whatever the message, the next section and Continuar leave free on this phone.
  const mascot = landscape ? Math.min(height * .45, 220) : Math.max(140, Math.min(height - 540, width * .78, 360));
  const voice = sectionHostVoice(lessonId, briefing.nextStage, lang);
  const parts = useMemo<HostPart[]>(() => voice ? [
    ...(reaction ? [{ voice: reaction, poses: ['celebrating', 'pointing'] as const }] : []),
    { voice, poses: SECTION_POSES[briefing.nextStage as SectionHostStage] },
  ] : [], [briefing.nextStage, reaction, voice]);

  useEffect(() => {
    if (reduceMotion) {
      entrance.setValue(1);
      return undefined;
    }
    entrance.setValue(0);
    const animation = Animated.timing(entrance, {
      duration: ENTRANCE_MS,
      easing: Easing.out(Easing.cubic),
      toValue: 1,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [briefing.nextCardIndex, entrance, reduceMotion]);

  const nextColor = briefing.accentColor;

  return (
    <ScrollView contentContainerStyle={styles.page} style={styles.scroll}>
      <View style={styles.journey}>
        <StageJourney
          cards={cards}
          compact
          currentIndex={briefing.nextCardIndex}
          lessonId={lessonId}
          maxVisitedIndex={briefing.nextCardIndex}
          popCompletedIndex={briefing.doneSegmentIndex}
        />
      </View>

      <Animated.View
        style={[
          styles.body,
          {
            opacity: entrance,
            transform: [
              { translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) },
            ],
          },
        ]}
      >
        {parts.length ? (
          <SectionHost
            active={active}
            chime={briefing.kind === 'bridge'}
            row={landscape}
            parts={parts}
            size={mascot}
          />
        ) : null}

        <View style={[styles.footer, landscape ? styles.footerRow : null]}>
          <View style={styles.next}>
            <View style={[styles.stageBadge, { backgroundColor: nextColor }]}>
              <Ionicons color={foregroundFor(nextColor)} name={stageIcon(briefing.nextStage)} size={30} />
            </View>
            <View style={styles.nextText}>
              <AppText accessibilityRole="header" variant="title">{briefing.nextLabel}</AppText>
              <AppText color={colors.ink.secondary}>
                {ui(lang, '{count} tarjetas', { count: briefing.nextCount })}
                {briefing.nextHint ? ` · ${ui(lang, briefing.nextHint)}` : ''}
              </AppText>
            </View>
          </View>

          <Animated.View style={[landscape ? styles.actionRow : null, pressStyle]}>
            <Pressable
              accessibilityRole="button"
              onPress={onContinue}
              onPressIn={onPressIn}
              onPressOut={onPressOut}
              style={styles.button}
            >
              <AppText color={colors.ink.inverse} variant="button">{ui(lang, 'Continuar')}</AppText>
              <Ionicons color={colors.ink.inverse} name="arrow-forward" size={22} />
            </Pressable>
          </Animated.View>
        </View>
      </Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { backgroundColor: colors.surface.page, flex: 1 },
  page: {
    alignItems: 'center',
    flexGrow: 1,
    gap: spacing.md,
    justifyContent: 'center',
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  journey: { height: 44, width: '100%' },
  body: { alignItems: 'center', flexGrow: 1, gap: spacing.lg, justifyContent: 'center', maxWidth: 720, width: '100%' },
  footer: { gap: spacing.lg, width: '100%' },
  footerRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  next: { alignItems: 'center', alignSelf: 'center', flexDirection: 'row', flexShrink: 1, gap: spacing.md },
  nextText: { flexShrink: 1 },
  stageBadge: { alignItems: 'center', borderRadius: radii.pill, height: 56, justifyContent: 'center', width: 56 },
  actionRow: { minWidth: 260 },
  button: {
    alignItems: 'center',
    backgroundColor: colors.action[600],
    borderRadius: radii.md,
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'center',
    minHeight: 54,
    paddingHorizontal: spacing.xxl,
    ...elevation.action,
  },
});
