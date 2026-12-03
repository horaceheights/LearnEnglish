import { StyleSheet, View } from 'react-native';

import { colors, spacing } from '../theme';
import { AppText, Button } from '../ui';
import { ui } from '../uiText';
import { useUiLanguage } from '../uiLanguage';
import { DictationMascot } from './DictationMascot';

/** Asked once, right after the last card. The lesson score is already saved. */
export function DictationOffer({ onStart, onSkip, onDecline, width, height }: {
  onStart: () => void; onSkip: () => void; onDecline: () => void; width: number; height: number;
}) {
  const lang = useUiLanguage();
  const landscape = width > height;
  const mascot = Math.min(landscape ? height * .38 : width * .42, 168);
  return <View style={[styles.page, landscape ? styles.row : null]}>
    <DictationMascot pose="idle" size={mascot} />
    <View style={[styles.copy, landscape ? styles.copyLandscape : null]}>
      <AppText align="center" color={colors.teal[700]} variant="eyebrow">{ui(lang, 'Dictado')}</AppText>
      <AppText accessibilityRole="header" align="center" variant="title">{ui(lang, '¿Un paso extra?')}</AppText>
      <AppText align="center" color={colors.ink.secondary} variant="reading">{ui(lang, 'Toma papel y lápiz.')}</AppText>
      <View style={styles.actions}>
        <Button icon="create-outline" label={ui(lang, '¡Sí, vamos!')} onPress={onStart} />
        <Button label={ui(lang, 'Ahora no')} onPress={onSkip} variant="outline" />
        <Button label={ui(lang, 'No me interesa')} onPress={onDecline} variant="ghost" />
      </View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  page: { alignItems: 'center', backgroundColor: colors.surface.page, flex: 1, gap: spacing.md, justifyContent: 'center', padding: spacing.lg },
  row: { flexDirection: 'row', gap: spacing.xl },
  copy: { alignSelf: 'stretch', gap: spacing.sm, maxWidth: 420, width: '100%' },
  copyLandscape: { flex: 1 },
  actions: { gap: spacing.sm, marginTop: spacing.md },
});
