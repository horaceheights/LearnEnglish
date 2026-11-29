import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import { bubbleLayout, type SpeakerAnchor } from '../speakerBubble';
import { ui } from '../uiText';
import { useUiLanguage } from '../uiLanguage';

const INK = '#176f73';
const PAPER = '#fffef9';
const WAVE = '#e8613c';

/**
 * The speaker bubble: a round badge with an outlined talking head and sound waves, next to the
 * pictured person who is talking (user decisions, 2026-11-12 and 2026-11-28). It never covers a
 * head (speakerBubble.ts places it above, beside or under it, with its pointer toward the head),
 * is drawn from Views and an icon font, never an Image, sits above the photo without catching
 * touches, and pulses while that person's voice plays.
 */
export function SpeakerBubble({ anchor, speaking = false }: { anchor: SpeakerAnchor | null; speaking?: boolean }) {
  const lang = useUiLanguage();
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!speaking) {
      pulse.stopAnimation();
      pulse.setValue(1);
      return undefined;
    }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1.18, duration: 320, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 1, duration: 320, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse, speaking]);

  if (!anchor) return null;
  const layout = bubbleLayout(anchor, frame.width, frame.height);
  const size = layout?.size ?? 0;
  // The pointer is a square turned 45 degrees whose inner half hides under the badge.
  const corner = layout ? layout.pointer * 1.3 : 0;
  const pointerCentre = !layout ? { x: 0, y: 0 }
    : layout.side === 'above' ? { x: layout.tailX, y: size - 1 }
      : layout.side === 'below' ? { x: layout.tailX, y: 1 }
        : layout.side === 'left' ? { x: size - 1, y: size / 2 } : { x: 1, y: size / 2 };
  const stroke = Math.max(1.2, size * 0.07);
  return <View pointerEvents="none" style={styles.layer}
    onLayout={event => {
      const { width, height } = event.nativeEvent.layout;
      if (width !== frame.width || height !== frame.height) setFrame({ width, height });
    }}>
    {layout ? <Animated.View accessible accessibilityRole="image" accessibilityLabel={ui(lang, 'Persona que habla')}
      testID="speaker-bubble"
      style={[styles.bubble, { left: layout.left, top: layout.top, width: size, height: size, transform: [{ scale: pulse }] }]}>
      <View style={[styles.pointer, {
        width: corner, height: corner, left: pointerCentre.x - corner / 2, top: pointerCentre.y - corner / 2,
      }]} />
      <View style={[styles.body, { borderRadius: size / 2 }]}>
        <MaterialCommunityIcons name="head-outline" color={INK} size={size * 0.58}
          style={[styles.head, { left: size * 0.09, top: size * 0.19 }]} />
        {[0.2, 0.37].map(scale => <View key={scale} style={[styles.wave, {
          width: size * scale, height: size * scale, borderRadius: size * scale / 2, borderWidth: stroke,
          left: size * (0.63 - scale / 2), top: size * (0.53 - scale / 2),
        }]} />)}
      </View>
    </Animated.View> : null}
  </View>;
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 4 },
  bubble: { position: 'absolute' },
  body: {
    position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, overflow: 'hidden',
    backgroundColor: PAPER, borderWidth: 1.5, borderColor: INK,
  },
  pointer: {
    position: 'absolute', backgroundColor: PAPER, borderColor: INK, borderWidth: 1.5, transform: [{ rotate: '45deg' }],
  },
  // The font's head looks left; it is mirrored so the sound waves leave its mouth.
  head: { position: 'absolute', transform: [{ scaleX: -1 }] },
  wave: { position: 'absolute', borderColor: 'transparent', borderRightColor: WAVE },
});
