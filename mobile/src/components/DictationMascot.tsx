import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { useReducedMotion } from '../hooks/useReducedMotion';
import { colors } from '../theme';

// The squirrel professor: listening while the line plays, grading while the photo is read.
const LISTENING = [
  require('../../assets/mascots/serious/listening-frames-normalized/listening-01.png'),
  require('../../assets/mascots/serious/listening-frames-normalized/listening-02.png'),
  require('../../assets/mascots/serious/listening-frames-normalized/listening-03.png'),
  require('../../assets/mascots/serious/listening-frames-normalized/listening-04.png'),
  require('../../assets/mascots/serious/listening-frames-normalized/listening-05.png'),
  require('../../assets/mascots/serious/listening-frames-normalized/listening-06.png'),
];
const GRADING = [
  require('../../assets/mascots/serious/grading-frames-normalized/grading-01.png'),
  require('../../assets/mascots/serious/grading-frames-normalized/grading-02.png'),
  require('../../assets/mascots/serious/grading-frames-normalized/grading-03.png'),
  require('../../assets/mascots/serious/grading-frames-normalized/grading-04.png'),
  require('../../assets/mascots/serious/grading-frames-normalized/grading-05.png'),
  require('../../assets/mascots/serious/grading-frames-normalized/grading-06.png'),
];
const HAPPY = require('../../assets/mascots/serious/squirrel-professor-celebrating-v1.png');

/** `talking` bobs the cheerful squirrel while it explains the dictation; `cheer` hops once. */
export type DictationMascotPose = 'idle' | 'listening' | 'grading' | 'happy' | 'talking' | 'cheer';

export function DictationMascot({ pose, size }: { pose: DictationMascotPose; size: number }) {
  const reduceMotion = useReducedMotion();
  const [frame, setFrame] = useState(0);
  const bob = useRef(new Animated.Value(0)).current;
  const moving = !reduceMotion && (pose === 'listening' || pose === 'grading');
  useEffect(() => {
    setFrame(0);
    if (!moving) return;
    const timer = setInterval(() => setFrame(current => (current + 1) % LISTENING.length), 150);
    return () => clearInterval(timer);
  }, [moving, pose]);
  useEffect(() => {
    bob.stopAnimation();
    bob.setValue(0);
    if (reduceMotion) return;
    if (pose === 'talking') {
      const loop = Animated.loop(Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 260, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ]));
      loop.start();
      return () => loop.stop();
    }
    if (pose === 'cheer') {
      const hop = Animated.sequence([
        Animated.timing(bob, { toValue: 3, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.spring(bob, { toValue: 0, friction: 4, useNativeDriver: true }),
      ]);
      hop.start();
      return () => hop.stop();
    }
  }, [bob, pose, reduceMotion]);
  const cheerful = pose === 'happy' || pose === 'talking' || pose === 'cheer';
  const source = cheerful ? HAPPY : pose === 'grading' ? GRADING[frame] : LISTENING[pose === 'idle' ? 5 : frame];
  const translateY = bob.interpolate({ inputRange: [0, 1, 3], outputRange: [0, -size * .025, -size * .12] });
  const rotate = bob.interpolate({ inputRange: [0, 1, 3], outputRange: ['0deg', '-2deg', '0deg'] });
  return <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[styles.scene, { width: size + 24, height: size + 12 }]}>
    <View style={[styles.halo, { width: size * .8, height: size * .8, borderRadius: size }]} />
    <Animated.Image resizeMode="contain" source={source} style={{ width: size, height: size, transform: [{ translateY }, { rotate }] }} />
  </View>;
}

const styles = StyleSheet.create({
  scene: { alignItems: 'center', justifyContent: 'center' },
  halo: { backgroundColor: colors.teal[50], position: 'absolute' },
});
