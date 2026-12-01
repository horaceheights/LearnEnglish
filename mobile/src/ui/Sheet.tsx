import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, elevation, radii, spacing } from '../theme';

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Spoken name of the backdrop's close action, in the screen's language. */
  closeLabel: string;
  children: ReactNode;
  /** Where the panel sits: a centred dialog or a sheet rising from the bottom. */
  placement?: 'center' | 'bottom';
  style?: StyleProp<ViewStyle>;
};

// The one modal surface: one backdrop, one panel shape, one way to dismiss.
export function Sheet({ visible, onClose, closeLabel, children, placement = 'center', style }: Props) {
  return (
    <Modal animationType="fade" onRequestClose={onClose} transparent visible={visible}>
      <View style={[styles.backdrop, placement === 'bottom' ? styles.bottom : styles.center]}>
        <Pressable
          accessibilityLabel={closeLabel}
          accessibilityRole="button"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View accessibilityViewIsModal style={[styles.panel, style]}>{children}</View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: colors.surface.scrim, flex: 1, padding: spacing.lg },
  center: { alignItems: 'center', justifyContent: 'center' },
  bottom: { justifyContent: 'flex-end' },
  panel: {
    backgroundColor: colors.surface.page,
    borderRadius: radii.lg,
    maxWidth: 420,
    padding: spacing.lg,
    width: '100%',
    ...elevation.raised,
  },
});
