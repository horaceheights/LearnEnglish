import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { useReducedMotion } from '../hooks/useReducedMotion';
import { BUBBLE_BARS, bubbleLayout, bubbleTail, type SpeakerAnchor } from '../speakerBubble';
import { ui } from '../uiText';
import { useUiLanguage } from '../uiLanguage';

const VOICE = '#e4572e';
const EDGE = '#ffffff';
const SHORT = 0.4;

/** One bar's height through the cycle: it rises and falls once, starting at its own point. */
function barScale(voice: Animated.Value, phase: number) {
  const inputRange = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];
  return voice.interpolate({
    inputRange,
    outputRange: inputRange.map(at => SHORT + (1 - SHORT) * (0.5 + 0.5 * Math.cos(2 * Math.PI * (at - phase)))),
  });
}

/**
 * The speaker bubble: an orange speech bubble with white sound bars, beside the pictured person who
 * is talking (user decision, 2026-12-21; it replaced the outlined talking head). It never covers a
 * head (speakerBubble.ts places it over the empty side of the head, with its tail toward it), is
 * drawn from Views, never an Image, and sits above the photo without catching touches. While that
 * person's voice plays the bubble stays still and its bars rise and fall; otherwise they rest.
 */
export function SpeakerBubble({ anchor, speaking = false, visible }: {
  anchor: SpeakerAnchor | null;
  speaking?: boolean;
  /** The part of the photo's width that shows, when its frame is cropped (a photo pair). */
  visible?: readonly [number, number];
}) {
  const lang = useUiLanguage();
  const reduceMotion = useReducedMotion();
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  // One cycle of speech, 0 to 1; every bar reads it from its own starting point.
  const voice = useRef(new Animated.Value(0)).current;
  const moving = speaking && !reduceMotion;

  useEffect(() => {
    if (!moving) {
      voice.stopAnimation();
      voice.setValue(0);
      return undefined;
    }
    const loop = Animated.loop(Animated.timing(voice, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [voice, moving]);

  if (!anchor) return null;
  const layout = bubbleLayout(anchor, frame.width, frame.height, visible);
  const size = layout?.size ?? 0;
  const height = layout?.height ?? 0;
  const edge = Math.max(1.5, size * 0.055);
  const tail = layout ? bubbleTail(layout) : null;
  // A triangle hanging from its base, turned about the base's centre toward the talker.
  const triangle = (width: number, length: number, color: string) => tail ? <View style={[styles.tail, {
    width, height: length * 2, left: tail.base.x - width / 2, top: tail.base.y - length,
    transform: [{ rotate: `${tail.turn}deg` }],
  }]}>
    <View style={{ width: 0, height: 0, marginTop: length, borderLeftWidth: width / 2, borderRightWidth: width / 2,
      borderTopWidth: length, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: color }} />
  </View> : null;
  return <View pointerEvents="none" style={styles.layer}
    onLayout={event => {
      const { width, height: frameHeight } = event.nativeEvent.layout;
      if (width !== frame.width || frameHeight !== frame.height) setFrame({ width, height: frameHeight });
    }}>
    {layout && tail ? <View accessible accessibilityRole="image" accessibilityLabel={ui(lang, 'Persona que habla')}
      testID="speaker-bubble"
      style={[styles.bubble, { left: layout.left, top: layout.top, width: size, height }]}>
      {/* White tail, body with its white edge, then the orange tail that joins the body. */}
      {triangle(tail.width + edge * 2.6, tail.length + edge * 1.6, EDGE)}
      <View style={[styles.body, { borderRadius: height * 0.42, borderWidth: edge }]} />
      {triangle(tail.width, tail.length - edge * 0.6, VOICE)}
      {BUBBLE_BARS.map(bar => <Animated.View key={bar.x} style={[styles.bar, {
        left: size * (bar.x - bar.width / 2), top: height / 2 - size * bar.height / 2,
        width: size * bar.width, height: size * bar.height, borderRadius: size * bar.width / 2,
        transform: [{ scaleY: moving ? barScale(voice, bar.phase) : 1 }],
      }]} />)}
    </View> : null}
  </View>;
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 4 },
  bubble: { position: 'absolute' },
  body: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: VOICE, borderColor: EDGE },
  tail: { position: 'absolute' },
  bar: { position: 'absolute', backgroundColor: EDGE },
});
