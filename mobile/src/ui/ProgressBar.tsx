import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radii } from '../theme';
import { useLanguageTheme } from './LanguageTheme';

type Props = {
  /** Share completed, from 0 to 1. */
  value: number;
  accessibilityLabel?: string;
  height?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
};

export function ProgressBar({ value, accessibilityLabel, height = 8, color, style }: Props) {
  const theme = useLanguageTheme();
  const percent = Math.round(Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0)) * 100);
  return (
    <View
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="progressbar"
      accessibilityValue={{ max: 100, min: 0, now: percent }}
      style={[styles.track, { height }, style]}
    >
      <View style={[styles.fill, { backgroundColor: color ?? theme.accent, width: `${percent}%` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { backgroundColor: colors.surface.sunken, borderRadius: radii.pill, overflow: 'hidden' },
  fill: { borderRadius: radii.pill, height: '100%' },
});
