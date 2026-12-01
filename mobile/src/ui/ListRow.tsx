import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, elevation, radii, spacing } from '../theme';
import { AppText } from './AppText';

type Props = {
  title: string;
  description?: string;
  /** A second line between the title and the description, such as a version. */
  note?: string;
  icon?: ComponentProps<typeof Ionicons>['name'];
  /** Custom leading content in place of the icon tile. */
  leading?: ReactNode;
  /** Custom trailing content in place of the chevron. */
  trailing?: ReactNode;
  tone?: 'default' | 'notice' | 'danger';
  onPress?: () => void;
  disabled?: boolean;
  accessibilityHint?: string;
};

const TONES = {
  default: { tile: colors.teal[100], icon: colors.teal[600], title: colors.ink.primary },
  notice: { tile: colors.action[100], icon: colors.action.ink, title: colors.ink.primary },
  danger: { tile: colors.status.errorTint, icon: colors.status.error, title: colors.status.error },
} as const;

export function ListRow({
  title, description, note, icon, leading, trailing, tone = 'default', onPress, disabled = false, accessibilityHint,
}: Props) {
  const palette = TONES[tone];
  return (
    <Pressable
      accessibilityHint={accessibilityHint}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityState={onPress ? { disabled } : undefined}
      disabled={disabled || !onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed ? styles.pressed : null, disabled ? styles.inactive : null]}
    >
      {leading ?? (icon ? (
        <View style={[styles.tile, { backgroundColor: palette.tile }]}>
          <Ionicons color={palette.icon} name={icon} size={20} />
        </View>
      ) : null)}
      <View style={styles.copy}>
        <AppText color={palette.title} variant="bodyStrong">{title}</AppText>
        {note ? <AppText color={colors.teal[600]} variant="label">{note}</AppText> : null}
        {description ? <AppText color={colors.ink.secondary} variant="caption">{description}</AppText> : null}
      </View>
      {trailing ?? (onPress ? <Ionicons color={colors.ink.muted} name="chevron-forward" size={20} /> : null)}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    backgroundColor: colors.surface.card,
    borderRadius: radii.md,
    flexDirection: 'row',
    gap: spacing.md,
    minHeight: 60,
    padding: spacing.md,
    ...elevation.card,
  },
  tile: { alignItems: 'center', borderRadius: radii.sm, height: 40, justifyContent: 'center', width: 40 },
  copy: { flex: 1, gap: 2, minWidth: 0 },
  pressed: { backgroundColor: colors.surface.sunken },
  inactive: { opacity: 0.6 },
});
