import { StyleSheet, View, type ViewProps } from 'react-native';

import { colors, elevation, radii, spacing } from '../theme';

type Props = ViewProps & {
  /** A teal ring that marks the current or chosen item. */
  selected?: boolean;
  /** A sheet or popover that floats above the page. */
  raised?: boolean;
  padding?: keyof typeof spacing;
};

export function Card({ selected = false, raised = false, padding = 'lg', style, ...rest }: Props) {
  return (
    <View
      {...rest}
      style={[
        styles.card,
        raised ? elevation.raised : elevation.card,
        { padding: spacing[padding] },
        selected ? styles.selected : null,
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  // The transparent border reserves the ring's width, so selecting a card
  // never shifts its content.
  card: { backgroundColor: colors.surface.card, borderColor: 'transparent', borderRadius: radii.lg, borderWidth: 2 },
  selected: { backgroundColor: colors.teal[50], borderColor: colors.teal[600] },
});
