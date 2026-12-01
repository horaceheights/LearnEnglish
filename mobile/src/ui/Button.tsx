import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, elevation, minTouchTarget, radii, spacing } from '../theme';
import { AppText } from './AppText';
import { useLanguageTheme } from './LanguageTheme';
import { usePressFeedback } from './usePressFeedback';

export type ButtonVariant = 'primary' | 'tonal' | 'outline' | 'ghost' | 'destructive';

type Props = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  /** A second, smaller line under the label, such as the next lesson's name. */
  detail?: string;
  icon?: ComponentProps<typeof Ionicons>['name'];
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

// Tonal and ghost buttons wear the language's accent; the orange primary
// action and the red destructive action never change.
const INK: Record<Exclude<ButtonVariant, 'tonal' | 'ghost'>, string> = {
  primary: colors.ink.inverse,
  outline: colors.ink.primary,
  destructive: colors.status.error,
};

export function Button({
  label, onPress, variant = 'primary', detail, icon, disabled = false, loading = false,
  accessibilityLabel, accessibilityHint, style, testID,
}: Props) {
  const { onPressIn, onPressOut, pressStyle } = usePressFeedback();
  const inactive = disabled || loading;
  const theme = useLanguageTheme();
  const ink = variant === 'tonal' ? theme.ink : variant === 'ghost' ? theme.accent : INK[variant];
  return (
    <Animated.View style={[pressStyle, style]}>
      <Pressable
        accessibilityHint={accessibilityHint}
        accessibilityLabel={accessibilityLabel ?? [label, detail].filter(Boolean).join('. ')}
        accessibilityRole="button"
        accessibilityState={{ busy: loading, disabled: inactive }}
        disabled={inactive}
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        style={[styles.base, styles[variant], variant === 'tonal' ? { backgroundColor: theme.tint === colors.teal[50] ? colors.teal[100] : theme.tint } : null, inactive ? styles.inactive : null]}
        testID={testID}
      >
        {loading ? <ActivityIndicator color={ink} /> : (
          <>
            <View style={styles.copy}>
              <AppText align={icon ? 'left' : 'center'} color={ink} variant="button">{label}</AppText>
              {detail ? <AppText align={icon ? 'left' : 'center'} color={ink} variant="label">{detail}</AppText> : null}
            </View>
            {icon ? <Ionicons color={ink} name={icon} size={22} /> : null}
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    borderRadius: radii.md,
    flexDirection: 'row',
    gap: spacing.md,
    justifyContent: 'center',
    minHeight: 52,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
  },
  copy: { flexShrink: 1 },
  primary: { backgroundColor: colors.action[600], ...elevation.action },
  tonal: {},
  outline: { borderColor: colors.line.strong, borderWidth: 1.5 },
  ghost: { minHeight: minTouchTarget, paddingHorizontal: spacing.lg },
  destructive: { backgroundColor: colors.status.errorTint },
  inactive: { opacity: 0.5 },
});
