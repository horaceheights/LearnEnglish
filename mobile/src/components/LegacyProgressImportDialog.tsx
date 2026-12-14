import { Modal, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';

import { colors, elevation, radii, spacing } from '../theme';
import { AppText, Button } from '../ui';
import { ui, type UiLanguage } from '../uiText';

type Props = {
  visible: boolean;
  previousName: string;
  accountName: string;
  importing: boolean;
  error: string;
  onImport: () => void;
  onSkip: () => void;
  /** Account screens follow the device language (AccountGate). */
  lang?: UiLanguage;
};

export function LegacyProgressImportDialog({ visible, previousName, accountName, importing, error, onImport, onSkip, lang = 'es' }: Props) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const dismiss = () => { if (!importing) onSkip(); };
  return <Modal transparent animationType="fade" statusBarTranslucent visible={visible} onRequestClose={dismiss}>
    <View style={[styles.backdrop, {
      paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16,
      paddingLeft: insets.left + 16, paddingRight: insets.right + 16,
    }]}>
      <View accessibilityViewIsModal style={[styles.panel, { maxHeight: height - insets.top - insets.bottom - 32 }]}>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
          <View style={styles.heading}>
            <View accessible={false} style={styles.icon}><Ionicons name="cloud-upload-outline" size={28} color={colors.teal[600]} /></View>
            <AppText accessibilityRole="header" align="center" variant="title">{ui(lang, 'Tu progreso, contigo')}</AppText>
            <AppText align="center" color={colors.ink.secondary}>{ui(lang, 'Guarda tu avance en tu cuenta.')}</AppText>
          </View>
          <View style={styles.transfer}>
            <View style={styles.source}>
              <AppText color={colors.ink.secondary} variant="caption">{ui(lang, 'Este dispositivo')}</AppText>
              <AppText variant="bodyStrong">{previousName}</AppText>
            </View>
            <View accessible={false}><Ionicons name="arrow-forward" size={18} color={colors.ink.muted} /></View>
            <View style={styles.destination}>
              <AppText color={colors.ink.secondary} variant="caption">{ui(lang, 'Tu cuenta')}</AppText>
              <AppText variant="bodyStrong">{accountName || ui(lang, 'Cuenta actual')}</AppText>
            </View>
          </View>
          {error ? <AppText accessibilityRole="alert" accessibilityLiveRegion="polite" color={colors.status.error} style={styles.error}>{error}</AppText> : null}
          <View style={styles.actions}>
            <Button disabled={importing} label={importing ? ui(lang, 'Guardando progreso…') : error ? ui(lang, 'Reintentar') : ui(lang, 'Conservar progreso')}
              onPress={() => { if (!importing) onImport(); }} />
            <Button disabled={importing} label={ui(lang, 'Ahora no')} onPress={dismiss} variant="ghost" />
          </View>
          <AppText align="center" color={colors.ink.muted} variant="label">{ui(lang, 'Tu copia local se conserva.')}</AppText>
        </ScrollView>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { alignItems: 'center', backgroundColor: colors.surface.scrim, flex: 1, justifyContent: 'center' },
  panel: { backgroundColor: colors.surface.card, borderRadius: radii.lg, maxWidth: 420, overflow: 'hidden', width: '100%', ...elevation.raised },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { gap: spacing.lg, padding: spacing.xl },
  heading: { alignItems: 'center', gap: spacing.sm },
  icon: { alignItems: 'center', backgroundColor: colors.teal[100], borderRadius: radii.md, height: 56, justifyContent: 'center', marginBottom: spacing.xs, width: 56 },
  transfer: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm },
  source: { backgroundColor: colors.surface.sunken, borderRadius: radii.md, flex: 1, gap: spacing.xs, padding: spacing.md },
  destination: { backgroundColor: colors.teal[100], borderRadius: radii.md, flex: 1, gap: spacing.xs, padding: spacing.md },
  actions: { gap: spacing.xs },
  error: { backgroundColor: colors.status.errorTint, borderRadius: radii.sm, padding: spacing.md },
});
