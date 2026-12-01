import { Image, StyleSheet, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '../theme';

const STEPS = 20;

type Props = {
  source: ImageSourcePropType;
  /** The edge where the photo dissolves into the surface behind the text. */
  fade: 'bottom' | 'left';
  /** The colour it dissolves into: the page, or a white card. */
  into?: string;
  /** Share of the photo, from its far edge, that stays fully clear. */
  clear?: number;
  style?: StyleProp<ViewStyle>;
};

/**
 * A place or people photo behind a header, a card or a row. It is decoration:
 * screen readers skip it, and text only ever sits on the dissolved part.
 *
 * The dissolve is drawn as thin bands of rising opacity, so it needs no
 * gradient module and looks the same on every installed build.
 */
export function ScenePhoto({ source, fade, into = colors.surface.page, clear = 0.4, style }: Props) {
  const horizontal = fade === 'left';
  return (
    <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      pointerEvents="none" style={[styles.frame, style]}>
      <Image resizeMode="cover" source={source} style={styles.fill} />
      <View style={[styles.fill, horizontal ? styles.bandsLeft : styles.bandsBottom]}>
        <View style={{ flex: clear * STEPS }} />
        {Array.from({ length: STEPS }, (_, index) => (
          <View key={index} style={{ backgroundColor: into, flex: 1 - clear, opacity: (index + 1) / STEPS }} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden' },
  fill: { bottom: 0, height: '100%', left: 0, position: 'absolute', right: 0, top: 0, width: '100%' },
  bandsBottom: { flexDirection: 'column' },
  // The clear part is on the right, so the bands run from right to left.
  bandsLeft: { flexDirection: 'row-reverse' },
});
