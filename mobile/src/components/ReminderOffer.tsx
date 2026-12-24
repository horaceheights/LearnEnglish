import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import type { ReminderSettings } from '../reminders/reminderPlan';
import { colors, spacing } from '../theme';
import { AppText, Button, Sheet } from '../ui';
import { ui, type UiLanguage } from '../uiText';
import { ReminderSchedule } from './ReminderSchedule';

/**
 * Asked once, on the course home after the first finished lesson (user decision
 * 2026-12-23). The phone's own permission question opens only after a yes here.
 */
export function ReminderOffer({ lang, initial, onChoose }: {
  lang: UiLanguage; initial: ReminderSettings; onChoose: (settings: ReminderSettings) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const decline = () => onChoose({ ...draft, on: false });
  return (
    <Sheet closeLabel={ui(lang, 'Ahora no')} onClose={decline} placement="bottom" style={styles.panel} visible>
      <ScrollView contentContainerStyle={styles.content} style={styles.scroll}>
        <AppText accessibilityRole="header" align="center" variant="title">{ui(lang, '¿Te recordamos practicar?')}</AppText>
        <AppText align="center" color={colors.ink.secondary} variant="body">
          {ui(lang, 'Un aviso los días que elijas. Si ya cumpliste tu meta, no te avisamos.')}
        </AppText>
        <ReminderSchedule lang={lang} onChange={setDraft} settings={draft} />
      </ScrollView>
      <View style={styles.actions}>
        <Button icon="notifications-outline" label={ui(lang, 'Sí, recuérdame')} onPress={() => onChoose({ ...draft, on: true })} />
        <Button label={ui(lang, 'Ahora no')} onPress={decline} variant="ghost" />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  panel: { alignSelf: 'center', gap: spacing.md, maxHeight: '100%' },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { gap: spacing.md },
  actions: { gap: spacing.xs },
});
