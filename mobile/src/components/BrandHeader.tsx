import { Image, Pressable, StyleSheet, View } from 'react-native';

import { colors, minTouchTarget, radii, spacing } from '../theme';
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
// The same artwork cropped to its edges, so a bar logo shows at the lesson
// header's size (about 160x40 visible) without empty margins (2026-12-02).
const BAR_LOGO = require('../../assets/neoglot-logo-trimmed.png');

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
export function BrandBar({ note, onLogoPress, logoLabel, disabled = false, onPhoto = false }: {
  note?: string;
  /** Makes the logo a button; `logoLabel` is its spoken name. */
  onLogoPress?: () => void;
  logoLabel?: string;
  disabled?: boolean;
  /** The bar sits on a photo: the logo and the note get a near-white backing. */
  onPhoto?: boolean;
}) {
  const image = <Image accessible={false} accessibilityIgnoresInvertColors resizeMode="cover" source={BAR_LOGO} style={styles.barLogo} />;
  const logo = onPhoto ? <View style={styles.veil}>{image}</View> : image;
  return (
    <View style={styles.bar}>
      {onLogoPress ? (
        <Pressable accessibilityLabel={logoLabel} accessibilityRole="button" disabled={disabled} onPress={onLogoPress} style={styles.barButton}>
          {logo}
        </Pressable>
      ) : logo}
      {note ? <AppText color={colors.ink.secondary} style={[styles.barNote, onPhoto ? styles.veil : null]} variant="label">{note}</AppText> : null}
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
  barLogo: { height: 40, width: 160 },
  veil: { backgroundColor: colors.surface.veil, borderRadius: radii.pill, overflow: 'hidden', paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
});
