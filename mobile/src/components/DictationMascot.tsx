import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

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

export type DictationMascotPose = 'idle' | 'listening' | 'grading' | 'happy';

export function DictationMascot({ pose, size }: { pose: DictationMascotPose; size: number }) {
  const reduceMotion = useReducedMotion();
  const [frame, setFrame] = useState(0);
  const moving = !reduceMotion && (pose === 'listening' || pose === 'grading');
  useEffect(() => {
    setFrame(0);
    if (!moving) return;
    const timer = setInterval(() => setFrame(current => (current + 1) % LISTENING.length), 150);
    return () => clearInterval(timer);
  }, [moving, pose]);
  const source = pose === 'happy' ? HAPPY : pose === 'grading' ? GRADING[frame] : LISTENING[pose === 'idle' ? 5 : frame];
  return <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[styles.scene, { width: size + 24, height: size + 12 }]}>
    <View style={[styles.halo, { width: size * .8, height: size * .8, borderRadius: size }]} />
    <Image resizeMode="contain" source={source} style={{ width: size, height: size }} />
  </View>;
}

const styles = StyleSheet.create({
  scene: { alignItems: 'center', justifyContent: 'center' },
  halo: { backgroundColor: colors.teal[50], position: 'absolute' },
});
