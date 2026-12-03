import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';

import type { LessonProgress, LessonSummary } from '../types';
import { colors, spacing } from '../theme';
import { AppText, Card, ProgressBar, tapHaptic, useLanguageTheme } from '../ui';
import { ui, type UiLanguage } from '../uiText';

export type CourseLevel = { id: string; title: string };

/** "Español A1+ (beta)" -> "A1+": the card names the level; the language is already on the screen. */
export function levelTag(title: string): string {
  return title.match(/[ABC][12]\+?/)?.[0] ?? title;
}

const LEVEL_NAMES: Record<string, string> = { A1: 'Principiante', 'A1+': 'Sigue creciendo', A2: 'Elemental' };

/**
 * The course levels of the active language as big cards above the units (user
 * choice, 2026-12-02, replacing two small tabs): level, a short name, the share of
 * lessons passed and the unit count. The chosen level wears the language accent.
 */
export function CourseLevelCards({ courses, activeCourseId, lessons, progress, lang, onSelect }: {
  courses: CourseLevel[];
  activeCourseId?: string;
  lessons: LessonSummary[];
  progress: Record<string, LessonProgress | undefined>;
  lang: UiLanguage;
  onSelect: (courseId: string) => void;
}) {
  const theme = useLanguageTheme();
  return (
    <View style={styles.section}>
      <AppText color={theme.ink} variant="eyebrow">{ui(lang, 'TU CAMINO')}</AppText>
      <View accessibilityRole="tablist" style={styles.row}>
        {courses.map(course => {
          const own = lessons.filter(lesson => (lesson.course_id || lesson.level) === course.id);
          const passed = own.filter(lesson => progress[lesson.id]?.passed).length;
          const share = own.length ? passed / own.length : 0;
          const percent = Math.round(share * 100);
          const units = new Set(own.map(lesson => lesson.unit_id || lesson.id)).size;
          const tag = levelTag(course.title);
          const name = LEVEL_NAMES[tag] ? ui(lang, LEVEL_NAMES[tag]) : '';
          const selected = course.id === activeCourseId;
          const done = own.length > 0 && passed === own.length;
          return (
            <Pressable key={course.id} accessibilityRole="tab" accessibilityState={{ selected }}
              accessibilityLabel={ui(lang, '{level}: {percent}% · {count} unidades', { level: course.title, percent, count: units })}
              onPress={() => { tapHaptic(); onSelect(course.id); }} style={styles.cell}>
              <Card padding="md" selected={selected} style={styles.card}>
                <View style={styles.top}>
                  <AppText color={selected ? theme.ink : colors.ink.primary} variant="title">{tag}</AppText>
                  {done ? <Ionicons color={colors.status.success} name="checkmark-circle" size={22} /> : null}
                </View>
                {name ? <AppText color={selected ? theme.ink : colors.ink.secondary} numberOfLines={1} variant="label">{name}</AppText> : null}
                <ProgressBar color={selected ? theme.accent : colors.ink.muted} height={6} style={styles.bar} value={share} />
                <AppText color={selected ? theme.ink : colors.ink.muted} variant="caption">
                  {ui(lang, '{percent}% · {count} unidades', { percent, count: units })}
                </AppText>
              </Card>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  cell: { flex: 1, minWidth: 0 },
  card: { flex: 1, gap: 2 },
  top: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  bar: { marginBottom: 2, marginTop: spacing.sm },
});
