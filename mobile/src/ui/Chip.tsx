import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radii, spacing } from '../theme';
import { AppText } from './AppText';

type Tone = 'success' | 'notice' | 'neutral';

const TONES: Record<Tone, { background: string; ink: string }> = {
  success: { background: colors.teal[100], ink: colors.teal[700] },
  notice: { background: colors.action[100], ink: colors.action.ink },
  neutral: { background: colors.surface.sunken, ink: colors.ink.secondary },
};

export function Chip({ label, tone = 'neutral', style }: { label: string; tone?: Tone; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.chip, { backgroundColor: TONES[tone].background }, style]}>
      <AppText color={TONES[tone].ink} variant="eyebrow">{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { alignSelf: 'flex-start', borderRadius: radii.pill, paddingHorizontal: spacing.md, paddingVertical: 6 },
});
