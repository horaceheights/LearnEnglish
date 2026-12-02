import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { RULE_BUZZ_HITS, type ProhibitAnchor } from '../prohibitSign';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { ui } from '../uiText';
import { useUiLanguage } from '../uiLanguage';

const RED = '#e24b4a';
const PHOTO_ASPECT = 3 / 2;
const REST_OPACITY = 0.82;
const DIM_OPACITY = 0.28;

/**
 * The prohibit sign (user decision, 2026-12-01): a large, see-through red circle with a slash over
 * the forbidden action. It is drawn from Views, never baked into the photo, and never catches
 * touches. Each time `blinkKey` changes it lights up with each blast of the rule buzzer, then stays
 * on, see-through, while its rule is the line. With reduced motion it simply stays on.
 */
export function ProhibitSign({ anchor, blinkKey = 0 }: { anchor: ProhibitAnchor | null; blinkKey?: number }) {
  const lang = useUiLanguage();
  const reduceMotion = useReducedMotion();
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const glow = useRef(new Animated.Value(REST_OPACITY)).current;
  const pop = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    glow.stopAnimation();
    pop.stopAnimation();
    glow.setValue(REST_OPACITY);
    pop.setValue(1);
    if (!anchor || !blinkKey || reduceMotion) return undefined;
    const steps: Animated.CompositeAnimation[] = [];
    let clock = 0;
    for (const hit of RULE_BUZZ_HITS) {
      if (hit.at > clock) {
        steps.push(Animated.parallel([
          Animated.timing(glow, { toValue: DIM_OPACITY, duration: hit.at - clock, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(pop, { toValue: 0.94, duration: hit.at - clock, useNativeDriver: true }),
        ]));
      }
      steps.push(Animated.parallel([
        Animated.sequence([
          Animated.timing(glow, { toValue: 1, duration: 40, useNativeDriver: true }),
          Animated.delay(Math.max(0, hit.length - 40)),
        ]),
        Animated.sequence([
          Animated.timing(pop, { toValue: 1.1, duration: 90, easing: Easing.out(Easing.back(2)), useNativeDriver: true }),
          Animated.timing(pop, { toValue: 1, duration: Math.max(0, hit.length - 90), useNativeDriver: true }),
        ]),
      ]));
      clock = hit.at + hit.length;
    }
    steps.push(Animated.timing(glow, { toValue: REST_OPACITY, duration: 220, useNativeDriver: true }));
    const blink = Animated.sequence(steps);
    blink.start();
    return () => blink.stop();
  }, [anchor, blinkKey, glow, pop, reduceMotion]);

  if (!anchor) return null;
  // Every lesson frame shows the complete 3:2 photo with a centred cover crop.
  const scale = frame.width && frame.height ? Math.max(frame.width / PHOTO_ASPECT, frame.height) : 0;
  const shownWidth = scale * PHOTO_ASPECT;
  const radius = anchor.r * shownWidth;
  const left = (frame.width - shownWidth) / 2 + anchor.x * shownWidth - radius;
  const top = (frame.height - scale) / 2 + anchor.y * scale - radius;
  const stroke = Math.max(4, radius * 0.17);
  return <View pointerEvents="none" style={styles.layer}
    onLayout={event => {
      const { width, height } = event.nativeEvent.layout;
      if (width !== frame.width || height !== frame.height) setFrame({ width, height });
    }}>
    {radius > 0 ? <Animated.View accessible accessibilityRole="image"
      accessibilityLabel={ui(lang, 'Prohibido')} testID="prohibit-sign"
      style={[styles.sign, {
        left, top, width: radius * 2, height: radius * 2,
        opacity: glow, transform: [{ scale: pop }],
      }]}>
      <View style={[styles.ring, { borderRadius: radius, borderWidth: stroke }]} />
      <View style={[styles.slash, {
        width: radius * 2 - stroke, height: stroke, borderRadius: stroke / 2,
        left: stroke / 2, top: radius - stroke / 2,
      }]} />
    </Animated.View> : null}
  </View>;
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 3, overflow: 'hidden' },
  sign: { position: 'absolute' },
  ring: {
    position: 'absolute', left: 0, right: 0, top: 0, bottom: 0,
    borderColor: RED, backgroundColor: 'rgba(226, 75, 74, 0.14)',
  },
  slash: { position: 'absolute', backgroundColor: RED, transform: [{ rotate: '45deg' }] },
});
