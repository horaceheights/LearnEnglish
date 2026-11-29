import { useEffect, useRef, useState } from 'react';
import { Animated, Image, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { lessonOptionImageSource } from '../lessonImageSources';
import {
  TIMELINE_DAYS, TIMELINE_GAP, TIMELINE_LABEL_HEIGHT, TIMELINE_LABELS, timelineSquares,
  type TimelineFocus,
} from '../photoTimeline';
import type { PhotoTimeline as PhotoTimelineData } from '../types';
import { useUiLanguage } from '../uiLanguage';

/** Yesterday, today and tomorrow in one row; the day being spoken about is the bigger photo. */
export function PhotoTimeline({
  timeline,
  focus,
  reduceMotion = false,
  onLoad,
}: {
  timeline: PhotoTimelineData;
  focus: TimelineFocus;
  reduceMotion?: boolean;
  onLoad?: () => void;
}) {
  const labels = TIMELINE_LABELS[useUiLanguage()] ?? TIMELINE_LABELS.es;
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  // 0 = today is the bigger photo, 1 = yesterday is.
  const progress = useRef(new Animated.Value(focus === 'yesterday' ? 1 : 0)).current;
  useEffect(() => {
    const toValue = focus === 'yesterday' ? 1 : 0;
    if (reduceMotion) { progress.setValue(toValue); return undefined; }
    const animation = Animated.timing(progress, { toValue, duration: 260, useNativeDriver: false });
    animation.start();
    return () => animation.stop();
  }, [focus, progress, reduceMotion]);

  const { big, small } = timelineSquares(frame.width, frame.height);
  const sides = {
    yesterday: progress.interpolate({ inputRange: [0, 1], outputRange: [small, big] }),
    today: progress.interpolate({ inputRange: [0, 1], outputRange: [big, small] }),
    tomorrow: small,
  };
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width !== frame.width || height !== frame.height) setFrame({ width, height });
  };

  return (
    <View onLayout={onLayout} style={styles.row}>
      {big > 0 ? TIMELINE_DAYS.map(day => {
        const focused = day === focus;
        return (
          <View key={day} style={styles.day}>
            <Animated.View
              accessible
              accessibilityRole="image"
              accessibilityLabel={labels[day]}
              style={[
                styles.square,
                { width: sides[day], height: sides[day] },
                focused ? styles.focused : null,
                day === 'tomorrow' ? styles.notTaughtYet : null,
              ]}
            >
              <Image
                accessibilityIgnoresInvertColors
                resizeMode="cover"
                source={lessonOptionImageSource(timeline[day])}
                onLoad={day === timeline.focus ? onLoad : undefined}
                style={styles.photo}
              />
            </Animated.View>
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              style={[styles.label, focused ? styles.focusedLabel : null, day === 'tomorrow' ? styles.notTaughtYet : null]}
            >
              {labels[day]}
            </Text>
          </View>
        );
      }) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center', backgroundColor: '#fffdf8', flexDirection: 'row', gap: TIMELINE_GAP,
    height: '100%', justifyContent: 'center', width: '100%',
  },
  day: { alignItems: 'center' },
  square: { backgroundColor: '#eef1ee', borderColor: '#d8ded9', borderRadius: 10, borderWidth: 1, overflow: 'hidden' },
  focused: { borderColor: '#173e3b', borderWidth: 3 },
  photo: { height: '100%', width: '100%' },
  label: { color: '#627470', fontSize: 12, height: TIMELINE_LABEL_HEIGHT, lineHeight: TIMELINE_LABEL_HEIGHT, textAlign: 'center' },
  focusedLabel: { color: '#173e3b', fontWeight: '700' },
  // Tomorrow is on the timeline but the future is not taught yet.
  notTaughtYet: { opacity: 0.35 },
});
