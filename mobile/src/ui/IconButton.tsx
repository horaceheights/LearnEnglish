import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { colors, elevation, minTouchTarget, radii } from '../theme';
import { usePressFeedback } from './usePressFeedback';

type Props = {
  /** Icon-only controls have no visible text, so the spoken name is required. */
  accessibilityLabel: string;
  accessibilityHint?: string;
  onPress: () => void;
  icon?: ComponentProps<typeof Ionicons>['name'];
  /** Custom content, such as a flag, in place of an icon. */
  children?: ReactNode;
  variant?: 'surface' | 'tonal' | 'filled' | 'plain';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function IconButton({
  accessibilityLabel, accessibilityHint, onPress, icon, children, variant = 'surface', disabled = false, style,
}: Props) {
  const { onPressIn, onPressOut, pressStyle } = usePressFeedback();
  return (
    <Animated.View style={[pressStyle, style]}>
      <Pressable
        accessibilityHint={accessibilityHint}
        accessibilityLabel={accessibilityLabel}
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        style={[styles.base, styles[variant], disabled ? styles.inactive : null]}
      >
        {children ?? (icon ? (
          <Ionicons color={variant === 'filled' ? colors.ink.inverse : colors.teal[600]} name={icon} size={22} />
        ) : null)}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    borderRadius: radii.pill,
    height: minTouchTarget,
    justifyContent: 'center',
    width: minTouchTarget,
  },
  surface: { backgroundColor: colors.surface.card, ...elevation.card },
  tonal: { backgroundColor: colors.teal[100] },
  filled: { backgroundColor: colors.teal[600] },
  plain: {},
  inactive: { opacity: 0.5 },
});
