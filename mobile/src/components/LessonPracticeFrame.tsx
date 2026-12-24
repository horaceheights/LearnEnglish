import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePracticeTimer } from '../hooks/usePracticeTimer';
import { ui, type TargetLanguage, type UiLanguage } from '../uiText';

/** Wraps a lesson to count practice time for its language. When today's goal is met,
 * a banner says so for a few seconds without blocking taps; the lesson goes on
 * (user decision 2026-11-28). QA lessons pass no target and are not counted. */
export function LessonPracticeFrame({ children, dailyMinutes, lang, onGoalReached, target, userId }: {
  children: ReactNode; dailyMinutes?: number; lang: UiLanguage; onGoalReached?: (target: TargetLanguage) => void; target: TargetLanguage | null; userId?: string;
}) {
  const { touch, goalReached } = usePracticeTimer(userId, target, dailyMinutes);
  const [visible, setVisible] = useState(false);
  const opacity = useRef(new Animated.Value(0)).current;
  const insets = useSafeAreaInsets();

  // Today's practice reminder is no longer needed (2026-12-23).
  useEffect(() => {
    if (goalReached && target) onGoalReached?.(target);
  }, [goalReached]);

  useEffect(() => {
    if (!goalReached) return;
    setVisible(true);
    Animated.timing(opacity, { toValue: 1, duration: 250, useNativeDriver: true }).start();
    const timer = setTimeout(() => Animated.timing(opacity, { toValue: 0, duration: 400, useNativeDriver: true })
      .start(() => setVisible(false)), 5000);
    return () => clearTimeout(timer);
  }, [goalReached, opacity]);

  return (
    <View onStartShouldSetResponderCapture={touch} style={styles.frame}>
      {children}
      {visible ? (
        <Animated.View accessibilityLiveRegion="polite" pointerEvents="none"
          style={[styles.banner, { opacity, top: insets.top + 10 }]}>
          <Text style={styles.title}>{ui(lang, '¡Meta de hoy cumplida!')}</Text>
          <Text style={styles.text}>{ui(lang, 'Practicaste {minutes} minutos. Puedes seguir si quieres.', { minutes: dailyMinutes ?? 0 })}</Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1 },
  banner: {
    alignSelf: 'center', backgroundColor: '#244c45', borderRadius: 16, left: 16, paddingHorizontal: 16,
    paddingVertical: 12, position: 'absolute', right: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.18, shadowRadius: 10, elevation: 6,
  },
  title: { color: '#fff', fontSize: 16, fontWeight: '900', textAlign: 'center' },
  text: { color: '#d9efe9', fontSize: 13, marginTop: 3, textAlign: 'center' },
});
