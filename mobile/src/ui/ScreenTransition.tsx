import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet } from 'react-native';

import { motion } from '../theme';

const RISE = 8;

// How a screen arrives: a short fade with a slight rise. Give each screen its
// own `key` so a change of screen mounts a new one. Reduced motion shows the
// screen at once.
export function ScreenTransition({ children }: { children: ReactNode }) {
  const progress = useRef(new Animated.Value(0)).current;
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    let active = true;
    let animation: Animated.CompositeAnimation | null = null;
    const settle = () => { if (active) setSettled(true); };
    void AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((reduced) => {
      if (!active) return;
      if (reduced) {
        progress.setValue(1);
        settle();
        return;
      }
      animation = Animated.timing(progress, {
        duration: motion.screen,
        easing: Easing.out(Easing.cubic),
        toValue: 1,
        useNativeDriver: true,
      });
      animation.start(settle);
    });
    return () => {
      active = false;
      animation?.stop();
    };
  }, [progress]);

  // Once it has arrived the screen is a plain view again, so nothing inside it
  // is drawn through a fading layer.
  return (
    <Animated.View
      renderToHardwareTextureAndroid={!settled}
      style={[styles.screen, settled ? null : {
        opacity: progress,
        transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [RISE, 0] }) }],
      }]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
});
