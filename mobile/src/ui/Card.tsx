import { StyleSheet, View, type ViewProps } from 'react-native';

import { colors, elevation, radii, spacing } from '../theme';
import { useLanguageTheme } from './LanguageTheme';

type Props = ViewProps & {
  /** A ring in the accent that marks the current or chosen item. */
  selected?: boolean;
  /** A sheet or popover that floats above the page. */
  raised?: boolean;
  padding?: keyof typeof spacing;
};

export function Card({ selected = false, raised = false, padding = 'lg', style, ...rest }: Props) {
  const theme = useLanguageTheme();
  return (
    <View
      {...rest}
      style={[
        styles.card,
        raised ? elevation.raised : elevation.card,
        { padding: spacing[padding] },
        selected ? { backgroundColor: theme.tint, borderColor: theme.accent } : null,
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  // The transparent border reserves the ring's width, so selecting a card
  // never shifts its content.
  card: { backgroundColor: colors.surface.card, borderColor: 'transparent', borderRadius: radii.lg, borderWidth: 2 },
});
