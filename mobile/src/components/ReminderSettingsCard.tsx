import { Linking, StyleSheet, Switch, View } from 'react-native';

import type { PracticeReminders } from '../hooks/usePracticeReminders';
import { reminderTimeLabel } from '../reminders/reminderPlan';
import { colors, spacing } from '../theme';
import { AppText, Button, Card } from '../ui';
import { ui, type UiLanguage } from '../uiText';
import { DAY_NAMES, ReminderSchedule } from './ReminderSchedule';

/** "hoy, 19:00" or "mié, 19:00". */
function reminderMoment(lang: UiLanguage, moment: Date): string {
  const day = moment.toDateString() === new Date().toDateString() ? ui(lang, 'hoy') : ui(lang, DAY_NAMES[(moment.getDay() + 6) % 7]);
  return `${day}, ${reminderTimeLabel({ hour: moment.getHours(), minute: moment.getMinutes() })}`;
}

/** The profile's practice reminder: a switch, and the days, the time and the next one while it is on. */
export function ReminderSettingsCard({ lang, reminders }: { lang: UiLanguage; reminders: PracticeReminders }) {
  const { settings, blocked, next, goalMet, change } = reminders;
  const title = ui(lang, 'Recordatorios de práctica');
  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <View style={styles.copy}>
          <AppText variant="bodyStrong">{title}</AppText>
          <AppText color={colors.ink.secondary} variant="caption">{ui(lang, 'Un aviso al día como máximo, solo si te falta cumplir tu meta.')}</AppText>
        </View>
        <Switch accessibilityLabel={title} onValueChange={on => change({ ...settings, on })}
          thumbColor={colors.surface.card} trackColor={{ false: colors.line.strong, true: colors.teal[600] }} value={settings.on} />
      </View>
      {settings.on ? <ReminderSchedule lang={lang} onChange={change} settings={settings} /> : null}
      {settings.on && !blocked && next !== undefined ? (
        <AppText accessibilityLiveRegion="polite" align="center" color={colors.ink.secondary} variant="caption">
          {goalMet ? `${ui(lang, 'Ya cumpliste tu meta de hoy.')} ` : ''}
          {next ? ui(lang, 'Próximo aviso: {when}', { when: reminderMoment(lang, next) }) : ui(lang, 'No hay ningún aviso programado.')}
        </AppText>
      ) : null}
      {settings.on && blocked ? (
        <View>
          <AppText accessibilityRole="alert" color={colors.status.error} variant="label">
            {ui(lang, 'Las notificaciones de Neoglot están apagadas en tu teléfono.')}
          </AppText>
          <Button label={ui(lang, 'Abrir ajustes del teléfono')} onPress={() => void Linking.openSettings()} variant="ghost" />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  header: { alignItems: 'center', flexDirection: 'row', gap: spacing.md },
  copy: { flex: 1, gap: spacing.xs },
});
