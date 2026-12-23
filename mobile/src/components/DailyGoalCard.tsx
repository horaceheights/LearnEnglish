import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { useReducedMotion } from '../hooks/useReducedMotion';
import type { PracticeWeek } from '../practiceTime';
import { colors, elevation, radii, spacing } from '../theme';
import { AppText, ProgressRing, useLanguageTheme } from '../ui';
import { ui, type UiLanguage } from '../uiText';

// Monday first, matching PracticeWeek.days.
const DAY_NAMES = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];

// The goal-met bounce plays once per day, not on every visit to the home.
let celebratedDay = '';

/**
 * Today's goal on the course home (user request, 2026-12-02; two compact rows
 * since 2026-12-23): a small ring that fills with today's minutes beside the
 * title and one short fact, then this week's days as marks to collect. The card
 * turns gold, with the streak, once the goal is met.
 */
export function DailyGoalCard({ week, lang }: { week: PracticeWeek; lang: UiLanguage }) {
  const theme = useLanguageTheme();
  const reduceMotion = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const today = week.days.find(day => day.today)?.day ?? '';
  const done = Math.min(week.todayMinutes, week.goalMinutes);
  const progress = week.goalMet ? 1 : done / Math.max(1, week.goalMinutes);
  const remaining = Math.max(1, week.goalMinutes - week.todayMinutes);

  useEffect(() => {
    if (!week.goalMet || reduceMotion || celebratedDay === today) return;
    celebratedDay = today;
    Animated.sequence([
      Animated.timing(scale, { duration: 160, toValue: 1.04, useNativeDriver: true }),
      Animated.spring(scale, { friction: 4, toValue: 1, useNativeDriver: true }),
    ]).start();
  }, [week.goalMet, reduceMotion, today, scale]);

  const amount = ui(lang, '{done} de {goal} min', { done, goal: week.goalMinutes });
  const title = week.goalMet
    ? ui(lang, '¡Meta cumplida!')
    : progress >= 0.5 ? ui(lang, '¡Vas a la mitad!') : ui(lang, 'Meta de hoy');
  const line = week.goalMet
    ? week.streak >= 2
      ? ui(lang, '{days} días seguidos', { days: week.streak })
      : ui(lang, '{minutes} min hoy', { minutes: week.todayMinutes })
    : progress >= 0.5
      ? ui(lang, 'Faltan {minutes} min', { minutes: remaining })
      : amount;

  return (
    <Animated.View accessibilityLabel={ui(lang, 'Meta diaria')}
      style={[styles.card, week.goalMet ? styles.cardMet : null, { transform: [{ scale }] }]}>
      <View style={styles.top}>
        <View accessible accessibilityLabel={amount}>
          <ProgressRing centre={week.goalMet ? colors.tint.gold : colors.surface.card}
            color={week.goalMet ? colors.status.warning : theme.accent} progress={progress} size={30} thickness={4}
            track={week.goalMet ? colors.status.warning : theme.tint}>
            <Ionicons color={week.goalMet ? colors.status.warning : colors.action[500]}
              name={week.goalMet ? 'trophy' : 'flame'} size={13} />
          </ProgressRing>
        </View>
        <AppText accessibilityRole="header" style={styles.title} variant="bodyStrong">{title}</AppText>
        <AppText color={colors.ink.secondary} variant="caption">{line}</AppText>
      </View>
      <View accessible accessibilityLabel={ui(lang, 'Esta semana: {met} de {planned} días', { met: week.daysMet, planned: week.daysPlanned })}
        style={styles.week}>
        {week.days.map((day, index) => {
          const star = day.today && day.met;
          return (
            <View key={day.day} style={[
              styles.mark,
              day.met ? { backgroundColor: theme.accent } : null,
              day.today && !day.met ? { backgroundColor: theme.tint, borderColor: theme.accent, borderWidth: 2 } : null,
              star ? styles.markStar : null,
            ]}>
              {star ? <Ionicons color={colors.ink.inverse} name="star" size={13} />
                : day.met ? <Ionicons color={colors.ink.inverse} name="checkmark" size={14} />
                  : <AppText color={day.today ? theme.ink : colors.ink.secondary} maxFontSizeMultiplier={1.2} variant="caption">
                    {ui(lang, DAY_NAMES[index]).charAt(0).toUpperCase()}
                  </AppText>}
            </View>
          );
        })}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface.card, borderColor: 'transparent', borderRadius: radii.lg, borderWidth: 2, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, ...elevation.card },
  cardMet: { backgroundColor: colors.tint.gold, borderColor: colors.status.warning },
  top: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm },
  title: { flex: 1, minWidth: 0 },
  week: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.sm },
  mark: { alignItems: 'center', backgroundColor: colors.surface.sunken, borderRadius: radii.pill, height: 24, justifyContent: 'center', width: 24 },
  markStar: { backgroundColor: colors.status.warning },
});
