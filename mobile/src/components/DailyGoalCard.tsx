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
 * Today's goal on the course home (user request, 2026-12-02): a ring that fills
 * with today's minutes, a line that cheers the learner on, this week's days as
 * marks to collect, and a gold card with the streak once the goal is met.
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

  const title = week.goalMet
    ? ui(lang, '¡Meta de hoy cumplida!')
    : progress >= 0.5 ? ui(lang, '¡Vas a la mitad!') : ui(lang, 'Meta de hoy');
  const line = week.goalMet
    ? week.streak >= 2
      ? ui(lang, '{minutes} min hoy · {days} días seguidos', { minutes: week.todayMinutes, days: week.streak })
      : ui(lang, '{minutes} min hoy', { minutes: week.todayMinutes })
    : progress >= 0.5
      ? ui(lang, 'Faltan {minutes} min. ¡Tú puedes!', { minutes: remaining })
      : week.streak >= 2
        ? ui(lang, 'Llevas {days} días seguidos. ¡No la rompas!', { days: week.streak })
        : ui(lang, '¡Arranca! Una lección corta y llegas.');

  return (
    <Animated.View accessibilityLabel={ui(lang, 'Meta diaria')}
      style={[styles.card, week.goalMet ? styles.cardMet : null, { transform: [{ scale }] }]}>
      <View style={styles.top}>
        <View accessible accessibilityLabel={ui(lang, '{done} de {goal} min', { done, goal: week.goalMinutes })}>
          <ProgressRing centre={week.goalMet ? colors.tint.gold : colors.surface.card}
            color={week.goalMet ? colors.status.warning : theme.accent} progress={progress}
            track={week.goalMet ? colors.status.warning : theme.tint}>
            {week.goalMet ? (
              <Ionicons color={colors.status.warning} name="trophy" size={26} />
            ) : (
              <>
                <Ionicons color={colors.action[500]} name="flame" size={20} />
                <AppText color={theme.ink} variant="caption">{done}/{week.goalMinutes}</AppText>
              </>
            )}
          </ProgressRing>
        </View>
        <View style={styles.copy}>
          <AppText accessibilityRole="header" variant="heading">{title}</AppText>
          <AppText color={colors.ink.secondary} variant="label">{line}</AppText>
        </View>
      </View>
      <View accessible accessibilityLabel={ui(lang, 'Esta semana: {met} de {planned} días', { met: week.daysMet, planned: week.daysPlanned })}
        style={styles.week}>
        {week.days.map((day, index) => {
          const star = day.today && day.met;
          return (
            <View key={day.day} style={styles.day}>
              <View style={[
                styles.mark,
                day.met ? { backgroundColor: theme.accent } : null,
                day.today && !day.met ? { backgroundColor: theme.tint, borderColor: theme.accent, borderWidth: 2 } : null,
                star ? styles.markStar : null,
              ]}>
                {star ? <Ionicons color={colors.ink.inverse} name="star" size={15} />
                  : day.met ? <Ionicons color={colors.ink.inverse} name="checkmark" size={16} />
                    : day.today ? <Ionicons color={theme.accent} name="flame" size={15} /> : null}
              </View>
              <AppText color={day.today ? theme.ink : colors.ink.muted} variant="caption">{ui(lang, DAY_NAMES[index])}</AppText>
            </View>
          );
        })}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface.card, borderColor: 'transparent', borderRadius: radii.lg, borderWidth: 2, padding: spacing.lg, ...elevation.card },
  cardMet: { backgroundColor: colors.tint.gold, borderColor: colors.status.warning },
  top: { alignItems: 'center', flexDirection: 'row', gap: spacing.md },
  copy: { flex: 1, gap: 2, minWidth: 0 },
  week: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.md },
  day: { alignItems: 'center', gap: 2 },
  mark: { alignItems: 'center', backgroundColor: colors.surface.sunken, borderRadius: radii.pill, height: 30, justifyContent: 'center', width: 30 },
  markStar: { backgroundColor: colors.status.warning },
});
