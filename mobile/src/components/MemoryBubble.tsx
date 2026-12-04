import { useState } from 'react';
import { Image, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { lessonOptionImageSource } from '../lessonImageSources';
import { memoryBubbleLayout, memoryLabel, personCrop } from '../memoryBubble';
import { TIMELINE_LABELS } from '../photoTimeline';
import type { MemoryBubble as MemoryBubbleData } from '../types';
import { useUiLanguage } from '../uiLanguage';
import { OptionMediaImage } from './OptionMediaImage';

/** A person today, small in a lower corner, remembering the scene in a big thought bubble. */
export function MemoryBubble({ bubble, onLoad }: { bubble: MemoryBubbleData; onLoad?: () => void }) {
  const language = useUiLanguage();
  const today = (TIMELINE_LABELS[language] ?? TIMELINE_LABELS.es).today;
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width !== frame.width || height !== frame.height) setFrame({ width, height });
  };
  const layout = memoryBubbleLayout(frame.width, frame.height, bubble.direction);
  const personSource = lessonOptionImageSource(bubble.person);
  // Optional call: the native test harness stands in for Image with a bare host name.
  const resolved = Image.resolveAssetSource?.(personSource);
  const aspect = resolved?.width && resolved?.height ? resolved.width / resolved.height : 3 / 2;
  const crop = personCrop(layout.person.size, aspect, bubble.person_focus, bubble.person_zoom);

  return (
    <View onLayout={onLayout} style={styles.frame}>
      {layout.person.size > 0 ? (
        <>
          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={memoryLabel(bubble, language)}
            style={[styles.bubble, { ...layout.bubble, borderRadius: layout.radius }]}
          >
            <OptionMediaImage imageUrl={bubble.scene} onLoad={onLoad} />
            <View pointerEvents="none" style={styles.whenRow}>
              <View style={styles.when}>
                <Text allowFontScaling={false} numberOfLines={1} style={styles.whenText}>{memoryLabel(bubble, language)}</Text>
              </View>
            </View>
          </View>
          {layout.dots.map((dot, index) => (
            <View
              key={index}
              style={[styles.dot, { left: dot.left, top: dot.top, width: dot.size, height: dot.size, borderRadius: dot.size / 2 }]}
            />
          ))}
          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={today}
            style={[styles.person, {
              left: layout.person.left, top: layout.person.top,
              width: layout.person.size, height: layout.person.size, borderRadius: layout.person.size / 2,
            }]}
          >
            <Image
              accessibilityIgnoresInvertColors
              resizeMode="cover"
              source={personSource}
              style={{ position: 'absolute', left: crop.left, top: crop.top, width: crop.width, height: crop.height }}
            />
            <View style={styles.todayChip}>
              <Text allowFontScaling={false} numberOfLines={1} style={styles.todayText}>{today}</Text>
            </View>
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { backgroundColor: '#fffdf8', height: '100%', width: '100%' },
  bubble: { backgroundColor: '#eef1ee', borderColor: '#173e3b', borderWidth: 3, overflow: 'hidden', position: 'absolute' },
  whenRow: { alignItems: 'center', bottom: 8, left: 0, position: 'absolute', right: 0 },
  when: { backgroundColor: 'rgba(23, 62, 59, 0.88)', borderRadius: 6, maxWidth: '70%', paddingHorizontal: 8, paddingVertical: 3 },
  whenText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
  dot: { backgroundColor: '#eef1ee', borderColor: '#173e3b', borderWidth: 2, position: 'absolute' },
  person: { backgroundColor: '#eef1ee', borderColor: '#173e3b', borderWidth: 3, overflow: 'hidden', position: 'absolute' },
  todayChip: { alignItems: 'center', backgroundColor: 'rgba(23, 62, 59, 0.88)', bottom: 0, left: 0, paddingBottom: 3, position: 'absolute', right: 0 },
  todayText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
});
