import { useRef } from 'react';
import { Animated } from 'react-native';

import { useReducedMotion } from '../hooks/useReducedMotion';
import { motion } from '../theme';
import { tapHaptic } from './haptics';

// The one press behaviour for every shared control: a slight shrink and a light
// tap. Reduced motion keeps the control still and silent to the hand.
export function usePressFeedback() {
  const reduceMotion = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const animate = (toValue: number, duration: number) => {
    if (reduceMotion) return;
    Animated.timing(scale, { duration, toValue, useNativeDriver: true }).start();
  };
  return {
    onPressIn: () => {
      if (!reduceMotion) tapHaptic();
      animate(motion.pressScale, motion.pressIn);
    },
    onPressOut: () => animate(1, motion.pressOut),
    pressStyle: { transform: [{ scale }] },
  };
}
