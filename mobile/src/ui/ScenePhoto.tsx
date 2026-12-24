import { Image, StyleSheet, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '../theme';

const STEPS = 20;
// Behind a header (user choice 2026-12-23): how much of the page colour lies over
// the photo from its top edge to its bottom edge. The logo, the greeting and the
// clock stay readable on it without a white box.
const HAZE_STEPS = 40;
const HAZE: readonly (readonly [number, number])[] = [[0, 0.86], [0.3, 0.7], [0.55, 0.62], [0.75, 0.78], [1, 1]];

/** Opacity of the haze at a share (0 to 1) of the photo's height. */
export function hazeAt(share: number): number {
  const next = HAZE.findIndex(([stop]) => stop >= share);
  if (next <= 0) return HAZE[0][1];
  const [fromStop, from] = HAZE[next - 1];
  const [toStop, to] = HAZE[next];
  return from + ((to - from) * (share - fromStop)) / (toStop - fromStop);
}

export type PhotoPlacement = { height: number; left: number; top: number; width: number };

type Props = {
  source: ImageSourcePropType;
  /** The edge where the photo dissolves into the surface behind the text. */
  fade: 'bottom' | 'left';
  /** The colour it dissolves into: the page, or a white card. */
  into?: string;
  /** Share of the photo, from its far edge, that stays fully clear. */
  clear?: number;
  /** A haze of the page colour over the whole photo, for a header that sits on it. */
  haze?: boolean;
  /** Where the whole picture lies in the frame; centred and cropped by default. */
  placement?: PhotoPlacement;
  style?: StyleProp<ViewStyle>;
};

/**
 * A place or people photo behind a header, a card or a row. It is decoration:
 * screen readers skip it, and text only ever sits on the dissolved part.
 *
 * The dissolve is drawn as thin bands of rising opacity, so it needs no
 * gradient module and looks the same on every installed build.
 */
export function ScenePhoto({ source, fade, into = colors.surface.page, clear = 0.4, haze = false, placement, style }: Props) {
  const horizontal = fade === 'left';
  return (
    <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      pointerEvents="none" style={[styles.frame, style]}>
      <Image resizeMode="cover" source={source} style={placement ? [styles.placed, placement] : styles.fill} />
      <View style={[styles.fill, horizontal ? styles.bandsLeft : styles.bandsBottom]}>
        {haze ? Array.from({ length: HAZE_STEPS }, (_, index) => (
          <View key={index} style={{ backgroundColor: into, flex: 1, opacity: hazeAt((index + 1) / HAZE_STEPS) }} />
        )) : (
          <>
            <View style={{ flex: clear * STEPS }} />
            {Array.from({ length: STEPS }, (_, index) => (
              <View key={index} style={{ backgroundColor: into, flex: 1 - clear, opacity: (index + 1) / STEPS }} />
            ))}
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden' },
  fill: { bottom: 0, height: '100%', left: 0, position: 'absolute', right: 0, top: 0, width: '100%' },
  placed: { position: 'absolute' },
  bandsBottom: { flexDirection: 'column' },
  // The clear part is on the right, so the bands run from right to left.
  bandsLeft: { flexDirection: 'row-reverse' },
});
