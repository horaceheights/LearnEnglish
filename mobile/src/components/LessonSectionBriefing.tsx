import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useReducedMotion } from '../hooks/useReducedMotion';
import { LESSON_STAGE_COLORS, lessonStageColorForSegment } from '../lessonStageTheme';
import type { SectionBriefing } from '../lessonSectionBriefing';
import { colors, elevation, radii, spacing } from '../theme';
import type { LessonCard } from '../types';
import { AppText, Card, Chip } from '../ui';
import { usePressFeedback } from '../ui/usePressFeedback';
import { StageJourney, stageIcon } from './StageJourney';
import { ui } from '../uiText';
import { useUiLanguage } from '../uiLanguage';

type Props = {
  briefing: SectionBriefing;
  cards: LessonCard[];
  lessonId: string;
  onContinue: () => void;
};

const ENTRANCE_MS = 260;

// Gold needs dark ink for contrast; every other journey colour carries white.
function foregroundFor(color: string) {
  return color === LESSON_STAGE_COLORS[4] ? colors.ink.primary : colors.ink.inverse;
}

export function LessonSectionBriefing({ briefing, cards, lessonId, onContinue }: Props) {
  const lang = useUiLanguage();
  const reduceMotion = useReducedMotion();
  const entrance = useRef(new Animated.Value(0)).current;
  const { onPressIn, onPressOut, pressStyle } = usePressFeedback();
  const isOpening = briefing.kind === 'opening';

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

  const doneColor = briefing.doneSegmentIndex === null
    ? LESSON_STAGE_COLORS[0]
    : lessonStageColorForSegment(briefing.doneSegmentIndex);
  const nextColor = briefing.accentColor;

  return (
    <ScrollView contentContainerStyle={styles.page} style={styles.scroll}>
      <StageJourney
        cards={cards}
        compact
        currentIndex={briefing.nextCardIndex}
        lessonId={lessonId}
        maxVisitedIndex={briefing.nextCardIndex}
      />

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
        <Card style={[styles.panel, { borderColor: doneColor }]}>
          <AppText align="center" color={doneColor} variant="eyebrow">
            {isOpening ? ui(lang, 'VAS A APRENDER') : ui(lang, 'LO QUE ACABAS DE PRACTICAR')}
          </AppText>
          {briefing.doneSummary ? (
            <AppText align="center" variant="heading">{briefing.doneSummary}</AppText>
          ) : null}
          {briefing.doneChips.length > 0 ? (
            <View
              accessibilityLabel={isOpening ? ui(lang, 'Palabras de esta lección') : ui(lang, 'Lo que practicaste')}
              style={styles.chipRow}
            >
              {briefing.doneChips.map((chip) => (
                <View key={chip} style={[styles.chip, { borderColor: doneColor }]}>
                  <AppText variant="bodyStrong">{chip}</AppText>
                </View>
              ))}
            </View>
          ) : null}
        </Card>

        <Ionicons color={colors.line.strong} name="arrow-down-circle" size={26} />

        <Card style={[styles.panel, { borderColor: nextColor }]}>
          <AppText align="center" color={nextColor} variant="eyebrow">{ui(lang, 'AHORA')}</AppText>
          <View style={styles.nextHeading}>
            <View style={[styles.stageBadge, { backgroundColor: nextColor }]}>
              <Ionicons color={foregroundFor(nextColor)} name={stageIcon(briefing.nextStage)} size={22} />
            </View>
            <AppText accessibilityRole="header" style={styles.nextTitle} variant="title">{briefing.nextLabel}</AppText>
            <Chip label={ui(lang, '{count} tarjetas', { count: briefing.nextCount })} style={styles.count} />
          </View>
          <AppText align="center" color={colors.ink.secondary}>{briefing.nextIntro}</AppText>
          <AppText align="center" color={nextColor} variant="heading">{briefing.nextMechanic}</AppText>
        </Card>

        <Animated.View style={[styles.action, pressStyle]}>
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
  body: { alignItems: 'center', gap: spacing.sm, maxWidth: 720, width: '100%' },
  // The ring keeps the section's own colour from the journey strip.
  panel: { gap: spacing.sm, width: '100%' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  chip: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    justifyContent: 'center',
    minHeight: 34,
    paddingHorizontal: spacing.md,
  },
  nextHeading: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm, justifyContent: 'center' },
  stageBadge: { alignItems: 'center', borderRadius: radii.pill, height: 40, justifyContent: 'center', width: 40 },
  nextTitle: { flexShrink: 1 },
  count: { alignSelf: 'center' },
  action: { marginTop: spacing.sm },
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
