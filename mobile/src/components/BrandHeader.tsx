import { Image, Pressable, StyleSheet, View } from 'react-native';

import { colors, minTouchTarget, spacing } from '../theme';
import { AppText } from '../ui';

type Props = {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  compact?: boolean;
  prominentLogo?: boolean;
  onLogoPress?: () => void;
};

const LOGO = require('../../assets/neoglot-header-logo.png');

export function BrandHeader({ eyebrow, title, subtitle, compact = false, prominentLogo = false, onLogoPress }: Props) {
  const logo = (
    <Image
      accessible={false}
      accessibilityIgnoresInvertColors
      resizeMode="cover"
      source={LOGO}
      style={[styles.logo, compact ? styles.logoCompact : null, prominentLogo ? styles.logoProminent : null]}
    />
  );

  return (
    <View style={styles.hero}>
      {onLogoPress ? (
        <Pressable accessibilityLabel="Ir a Inicio" accessibilityRole="button" onPress={onLogoPress}>{logo}</Pressable>
      ) : logo}
      {eyebrow ? <AppText align="center" color={colors.ink.muted} style={styles.eyebrow} variant="eyebrow">{eyebrow}</AppText> : null}
      <AppText accessibilityRole="header" align="center" variant={compact ? 'title' : 'display'}>{title}</AppText>
      {subtitle ? <AppText align="center" color={colors.ink.secondary}>{subtitle}</AppText> : null}
    </View>
  );
}

/** The slim top bar of a step screen: the logo on the left, a short note on the right. */
export function BrandBar({ note, onLogoPress, logoLabel, disabled = false }: {
  note?: string;
  /** Makes the logo a button; `logoLabel` is its spoken name. */
  onLogoPress?: () => void;
  logoLabel?: string;
  disabled?: boolean;
}) {
  const logo = <Image accessible={false} accessibilityIgnoresInvertColors resizeMode="cover" source={LOGO} style={styles.barLogo} />;
  return (
    <View style={styles.bar}>
      {onLogoPress ? (
        <Pressable accessibilityLabel={logoLabel} accessibilityRole="button" disabled={disabled} onPress={onLogoPress} style={styles.barButton}>
          {logo}
        </Pressable>
      ) : logo}
      {note ? <AppText color={colors.ink.secondary} style={styles.barNote} variant="label">{note}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: spacing.xs },
  logo: { height: 82, marginBottom: spacing.sm, width: 250 },
  logoCompact: { height: 54, marginBottom: spacing.xs, width: 170 },
  logoProminent: { height: 108, marginBottom: spacing.sm, maxWidth: 340, width: '100%' },
  eyebrow: { textTransform: 'uppercase' },
  bar: { alignItems: 'center', flexDirection: 'row', gap: spacing.md, justifyContent: 'space-between' },
  barButton: { justifyContent: 'center', minHeight: minTouchTarget },
  barNote: { flexShrink: 1, textAlign: 'right' },
  barLogo: { height: 40, width: 123 },
});
