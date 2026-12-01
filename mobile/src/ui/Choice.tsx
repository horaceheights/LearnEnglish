import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, elevation, radii, spacing } from '../theme';
import { AppText } from './AppText';
import { usePressFeedback } from './usePressFeedback';

type Props = {
  title: string;
  /** A smaller second line, such as why the choice is unavailable. */
  note?: string;
  /** Leading content of a row, such as a flag. */
  leading?: ReactNode;
  /** The chosen or current item: a teal ring and, for a radio, a filled mark. */
  selected?: boolean;
  disabled?: boolean;
  onPress: () => void;
  /** 'row' fills the width; 'chip' is a short tile for numbers and durations. */
  layout?: 'row' | 'chip';
  /** 'radio' is one answer among several; 'button' opens the item. */
  role?: 'radio' | 'button';
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

export function Choice({
  title, note, leading, selected = false, disabled = false, onPress, layout = 'row', role = 'radio',
  accessibilityLabel, style,
}: Props) {
  const { onPressIn, onPressOut, pressStyle } = usePressFeedback();
  const ink = disabled ? colors.ink.muted : selected ? colors.teal[700] : colors.ink.primary;
  return (
    <Animated.View style={[pressStyle, style]}>
      <Pressable
        accessibilityLabel={accessibilityLabel}
        accessibilityRole={role}
        accessibilityState={role === 'radio' ? { checked: selected, disabled } : { disabled, selected }}
        disabled={disabled}
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        style={[
          styles.base,
          layout === 'chip' ? styles.chip : styles.row,
          selected ? styles.selected : null,
          disabled ? styles.disabled : null,
        ]}
      >
        {layout === 'chip' ? <AppText align="center" color={ink} variant="heading">{title}</AppText> : (
          <>
            {leading}
            <View style={styles.copy}>
              <AppText color={ink} variant="heading">{title}</AppText>
              {note ? <AppText color={colors.ink.secondary} variant="label">{note}</AppText> : null}
            </View>
            {disabled ? null : role === 'button' ? (
              <Ionicons color={colors.ink.muted} name="chevron-forward" size={20} />
            ) : (
              <View style={[styles.mark, selected ? styles.markOn : null]}>
                {selected ? <Ionicons color={colors.ink.inverse} name="checkmark" size={16} /> : null}
              </View>
            )}
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // The transparent border reserves the ring's width, so choosing an item
  // never shifts its content.
  base: {
    alignItems: 'center',
    backgroundColor: colors.surface.card,
    borderColor: 'transparent',
    borderRadius: radii.md,
    borderWidth: 2,
    ...elevation.card,
  },
  row: { flexDirection: 'row', gap: spacing.md, minHeight: 64, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  chip: { justifyContent: 'center', minHeight: 56, minWidth: 64, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  selected: { backgroundColor: colors.teal[50], borderColor: colors.teal[600] },
  disabled: { backgroundColor: colors.surface.disabled, elevation: 0, shadowOpacity: 0 },
  copy: { flex: 1, gap: 2, minWidth: 0 },
  mark: {
    alignItems: 'center',
    borderColor: colors.line.strong,
    borderRadius: radii.pill,
    borderWidth: 2,
    height: 24,
    justifyContent: 'center',
    width: 24,
  },
  markOn: { backgroundColor: colors.teal[600], borderColor: colors.teal[600] },
});
