import { StyleSheet, Text } from 'react-native';

/** The course level in the lesson header (user choice, 2026-12-31): dark blue in every language. */
export function LevelBadge({ level }: { level: string }) {
  return <Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={styles.badge}>{level}</Text>;
}

const styles = StyleSheet.create({
  badge: {
    backgroundColor: '#1d3266', borderRadius: 6, color: '#ffffff', fontSize: 15, fontWeight: '900',
    lineHeight: 20, overflow: 'hidden', paddingHorizontal: 8, textAlign: 'center',
  },
});
