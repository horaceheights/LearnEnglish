import { Image, Pressable, StyleSheet, View } from 'react-native';

import { colors, minTouchTarget, radii, spacing } from '../theme';
import { AppText, IconButton } from '../ui';

type Props = {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  compact?: boolean;
  prominentLogo?: boolean;
  onLogoPress?: () => void;
  /** Spoken name of the logo button, in the screen's help language. */
  logoLabel?: string;
};

// The one logo picture: small speech bubbles above the name, the sound wave
// below (2026-12-05). It is twice as wide as tall and cropped to its edges, so
// every box here is `height` by `2 * height` and shows no empty margin.
const LOGO = require('../../assets/neoglot-logo-trimmed.png');

export function BrandHeader({ eyebrow, title, subtitle, compact = false, prominentLogo = false, onLogoPress, logoLabel = 'Ir a Inicio' }: Props) {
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
        <Pressable accessibilityLabel={logoLabel} accessibilityRole="button" onPress={onLogoPress}>{logo}</Pressable>
      ) : logo}
      {eyebrow ? <AppText align="center" color={colors.ink.muted} style={styles.eyebrow} variant="eyebrow">{eyebrow}</AppText> : null}
      <AppText accessibilityRole="header" align="center" variant={compact ? 'title' : 'display'}>{title}</AppText>
      {subtitle ? <AppText align="center" color={colors.ink.secondary}>{subtitle}</AppText> : null}
    </View>
  );
}

/** The slim top bar of a step screen: the logo on the left, a short note on the right. */
export function BrandBar({ note, onBack, backLabel = 'Atrás', onLogoPress, logoLabel, disabled = false, onPhoto = false }: {
  note?: string;
  /** Shows a back arrow before the logo; `backLabel` is its spoken name. */
  onBack?: () => void;
  backLabel?: string;
  /** Makes the logo a button; `logoLabel` is its spoken name. */
  onLogoPress?: () => void;
  logoLabel?: string;
  disabled?: boolean;
  /** The bar sits on a photo: the logo and the note get a near-white backing. */
  onPhoto?: boolean;
}) {
  const image = <Image accessible={false} accessibilityIgnoresInvertColors resizeMode="cover" source={LOGO} style={styles.barLogo} />;
  const logo = onPhoto ? <View style={styles.veil}>{image}</View> : image;
  return (
    <View style={styles.bar}>
      <View style={styles.barStart}>
      {onBack ? <IconButton accessibilityLabel={backLabel} disabled={disabled} icon="arrow-back" onPress={onBack} /> : null}
      {onLogoPress ? (
        <Pressable accessibilityLabel={logoLabel} accessibilityRole="button" disabled={disabled} onPress={onLogoPress} style={styles.barButton}>
          {logo}
        </Pressable>
      ) : logo}
      </View>
      {note ? <AppText color={colors.ink.secondary} style={[styles.barNote, onPhoto ? styles.veil : null]} variant="label">{note}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: spacing.xs },
  logo: { height: 68, marginBottom: spacing.sm, width: 136 },
  logoCompact: { height: 48, marginBottom: spacing.xs, width: 96 },
  logoProminent: { height: 92, marginBottom: spacing.sm, width: 184 },
  eyebrow: { textTransform: 'uppercase' },
  bar: { alignItems: 'center', flexDirection: 'row', gap: spacing.md, justifyContent: 'space-between' },
  barStart: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm },
  barButton: { justifyContent: 'center', minHeight: minTouchTarget },
  barNote: { flexShrink: 1, textAlign: 'right' },
  barLogo: { height: 50, width: 100 },
  veil: { backgroundColor: colors.surface.veil, borderRadius: radii.pill, overflow: 'hidden', paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
});
