import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radii, spacing } from '../theme';
import { AppText } from './AppText';
import { useLanguageTheme } from './LanguageTheme';

type Tone = 'success' | 'notice' | 'neutral';

const TONES: Record<Exclude<Tone, 'success'>, { background: string; ink: string }> = {
  notice: { background: colors.action[100], ink: colors.action.ink },
  neutral: { background: colors.surface.sunken, ink: colors.ink.secondary },
};

export function Chip({ label, tone = 'neutral', style }: { label: string; tone?: Tone; style?: StyleProp<ViewStyle> }) {
  const theme = useLanguageTheme();
  // The success chip wears the language's accent; the others never change.
  const look = tone === 'success' ? { background: theme.tint === colors.teal[50] ? colors.teal[100] : theme.tint, ink: theme.ink } : TONES[tone];
  return (
    <View style={[styles.chip, { backgroundColor: look.background }, style]}>
      <AppText color={look.ink} variant="eyebrow">{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { alignSelf: 'flex-start', borderRadius: radii.pill, paddingHorizontal: spacing.md, paddingVertical: 6 },
});
