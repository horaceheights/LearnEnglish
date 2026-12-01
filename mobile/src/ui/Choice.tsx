import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from 'react-native';

import { colors, elevation, radii, spacing } from '../theme';
import { AppText } from './AppText';
import { useLanguageTheme } from './LanguageTheme';
import { ScenePhoto } from './ScenePhoto';
import { usePressFeedback } from './usePressFeedback';

type Props = {
  title: string;
  /** A smaller second line, such as why the choice is unavailable. */
  note?: string;
  /** A photo on the right of a row, dissolving into the card; the row grows taller. */
  scene?: ImageSourcePropType;
  /** Leading content of a row, such as a flag. */
  leading?: ReactNode;
  /** The chosen or current item: a ring in the accent and, for a radio, a filled mark. */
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
  title, note, leading, scene, selected = false, disabled = false, onPress, layout = 'row', role = 'radio',
  accessibilityLabel, style,
}: Props) {
  const { onPressIn, onPressOut, pressStyle } = usePressFeedback();
  const theme = useLanguageTheme();
  // On a photo row the name always carries the language's ink.
  const ink = disabled ? colors.ink.muted : selected || scene ? theme.ink : colors.ink.primary;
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
          scene ? styles.sceneRow : null,
          selected ? { backgroundColor: scene ? colors.surface.card : theme.tint, borderColor: theme.accent } : null,
          disabled ? styles.disabled : null,
        ]}
      >
        {layout === 'chip' ? <AppText align="center" color={ink} variant="heading">{title}</AppText> : (
          <>
            {scene ? <ScenePhoto fade="left" into={colors.surface.card} source={scene} style={styles.scene} /> : null}
            {leading}
            <View style={styles.copy}>
              <AppText color={ink} variant="heading">{title}</AppText>
              {note ? <AppText color={colors.ink.secondary} variant="label">{note}</AppText> : null}
            </View>
            {disabled || scene ? null : role === 'button' ? (
              <Ionicons color={colors.ink.muted} name="chevron-forward" size={20} />
            ) : (
              <View style={[styles.mark, selected ? { backgroundColor: theme.accent, borderColor: theme.accent } : null]}>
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
  sceneRow: { minHeight: 92 },
  // Fills the right of the row behind the name, which sits on the dissolved part.
  // It rounds its own corners: clipping the row would cut the row's shadow on iOS.
  scene: {
    borderBottomRightRadius: radii.md - 2, borderTopRightRadius: radii.md - 2,
    bottom: 0, position: 'absolute', right: 0, top: 0, width: '58%',
  },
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
});
