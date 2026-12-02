import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors } from '../theme';
import { useLanguageTheme } from './LanguageTheme';

type Props = {
  /** 0 to 1; filled clockwise from twelve o'clock. */
  progress: number;
  size?: number;
  thickness?: number;
  /** Ring colour; the language accent by default. */
  color?: string;
  /** Unfilled part; the language tint by default. */
  track?: string;
  /** Centre colour, matching the card behind the ring. */
  centre?: string;
  children?: ReactNode;
};

/**
 * A round progress ring drawn with plain views (two rotating half discs, each
 * clipped to one side), so it needs no SVG or native module (2026-12-02).
 */
export function ProgressRing({ progress, size = 64, thickness = 7, color, track, centre = colors.surface.card, children }: Props) {
  const theme = useLanguageTheme();
  const fill = color ?? theme.accent;
  const value = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const half = size / 2;
  const right = Math.min(value, 0.5) * 360;
  const left = Math.max(0, value - 0.5) * 360;
  const disc = { backgroundColor: fill, height: size, position: 'absolute' as const, top: 0, width: half };
  return (
    <View style={{ height: size, width: size }}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: track ?? theme.tint, borderRadius: half }]} />
      {/* Right side: a left half disc turns clockwise into view, 12 to 6 o'clock. */}
      <View style={[styles.clip, { height: size, left: half, width: half }]}>
        <View style={{ height: size, left: -half, position: 'absolute', transform: [{ rotate: `${right}deg` }], width: size }}>
          {right > 0 ? <View style={[disc, { borderBottomLeftRadius: half, borderTopLeftRadius: half, left: 0 }]} /> : null}
        </View>
      </View>
      {/* Left side: a right half disc turns clockwise into view, 6 to 12 o'clock. */}
      <View style={[styles.clip, { height: size, left: 0, width: half }]}>
        <View style={{ height: size, left: 0, position: 'absolute', transform: [{ rotate: `${left}deg` }], width: size }}>
          {left > 0 ? <View style={[disc, { borderBottomRightRadius: half, borderTopRightRadius: half, left: half }]} /> : null}
        </View>
      </View>
      <View style={[styles.centre, {
        backgroundColor: centre, borderRadius: half - thickness, height: size - thickness * 2,
        left: thickness, top: thickness, width: size - thickness * 2,
      }]}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden', position: 'absolute', top: 0 },
  centre: { alignItems: 'center', justifyContent: 'center', position: 'absolute' },
});
