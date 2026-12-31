import { Pressable, StyleSheet, View } from 'react-native';

import {
  reminderTimeLabel, shiftReminderTime, toggleReminderDay, type ReminderSettings,
} from '../reminders/reminderPlan';
import { colors, minTouchTarget, radii, spacing } from '../theme';
import { AppText, IconButton, useLanguageTheme } from '../ui';
import { ui, type UiLanguage } from '../uiText';

// Monday first, like the goal card and ReminderSettings.days.
export const DAY_NAMES = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];

/** The weekdays and the one time of the practice reminder, in the offer and the profile. */
export function ReminderSchedule({ lang, settings, onChange }: {
  lang: UiLanguage; settings: ReminderSettings; onChange: (settings: ReminderSettings) => void;
}) {
  const theme = useLanguageTheme();
  return (
    <View style={styles.schedule}>
      <View accessibilityLabel={ui(lang, 'Días del recordatorio')} style={styles.days}>
        {DAY_NAMES.map((name, day) => {
          const chosen = settings.days.includes(day);
          return (
            <Pressable accessibilityLabel={ui(lang, name)} accessibilityRole="checkbox" accessibilityState={{ checked: chosen }}
              key={name} onPress={() => onChange(toggleReminderDay(settings, day))}
              style={[styles.day, chosen ? { backgroundColor: theme.accent, borderColor: theme.accent } : null]}>
              <AppText color={chosen ? colors.ink.inverse : colors.ink.secondary} variant="label">{ui(lang, name)}</AppText>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.time}>
        <IconButton accessibilityLabel={ui(lang, '30 minutos antes')} icon="remove"
          onPress={() => onChange(shiftReminderTime(settings, -1))} variant="tonal" />
        <AppText accessibilityLabel={`${ui(lang, 'Hora del recordatorio')}: ${reminderTimeLabel(settings)}`}
          accessibilityLiveRegion="polite" align="center" style={styles.clock} variant="heading">
          {reminderTimeLabel(settings)}
        </AppText>
        <IconButton accessibilityLabel={ui(lang, '30 minutos después')} icon="add"
          onPress={() => onChange(shiftReminderTime(settings, 1))} variant="tonal" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  schedule: { gap: spacing.md },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, justifyContent: 'center' },
  day: {
    alignItems: 'center', backgroundColor: colors.surface.card, borderColor: colors.line.strong, borderRadius: radii.pill,
    borderWidth: 1.5, justifyContent: 'center', minHeight: minTouchTarget, minWidth: minTouchTarget, paddingHorizontal: spacing.xs,
  },
  time: { alignItems: 'center', flexDirection: 'row', gap: spacing.md, justifyContent: 'center' },
  clock: { minWidth: 110 },
});
