import Ionicons from '@expo/vector-icons/Ionicons';
import type { PropsWithChildren } from 'react';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LessonMediaFrame } from './LessonMediaFrame';
import { LevelBadge } from './LevelBadge';
import { OptionMediaImage } from './OptionMediaImage';
import type { LanguageTheme } from '../theme/languageThemes';
import type { TeachingClock } from '../types';
import { ui } from '../uiText';
import { useUiLanguage } from '../uiLanguage';

type Props = PropsWithChildren<{
  /** The course level, in its badge (2026-12-31). */
  level?: string;
  location: string; stage: string; color: string; progress: string;
  /** The flag and accent of the language taught (2026-12-02). */
  flag?: string | null; theme?: LanguageTheme;
  imageUrl?: string | null;
  clockCues?: TeachingClock[];
  speakerRole?: string | null;
  speaking?: boolean;
  onBack: () => void; onHome: () => void; onMenu: () => void;
}>;

export function LessonLandscapeRail({ level, location, stage, color, progress, flag, theme, imageUrl, clockCues, speakerRole = null, speaking = false,
  onBack, onHome, onMenu, children }: Props) {
  const lang = useUiLanguage();
  const { fontScale } = useWindowDimensions();
  const [mediaHeight, setMediaHeight] = useState(0);
  return <View style={[styles.rail, theme ? { backgroundColor: theme.tint, borderColor: theme.accent } : null]}>
    <View style={styles.navigation}>
      <Pressable accessibilityRole="button" accessibilityLabel={ui(lang, 'Volver a lecciones')} onPress={onBack} style={styles.button}>
        <Ionicons name="arrow-back" size={24} color="#245f53" />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={ui(lang, 'Neoglot: inicio')} onPress={onHome} style={styles.button}>
        <Ionicons name="home-outline" size={24} color="#dd6844" />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={ui(lang, 'Secciones, ayuda y opciones')} onPress={onMenu} style={styles.button}>
        <Ionicons name="ellipsis-horizontal" size={24} color="#245f53" />
      </Pressable>
    </View>
    <View style={styles.locationRow}>
      {flag ? <Text maxFontSizeMultiplier={1.3} style={styles.location}>{flag}</Text> : null}
      {level ? <LevelBadge level={level} /> : null}
      <Text adjustsFontSizeToFit minimumFontScale={1 / Math.min(1.3, fontScale)} numberOfLines={1} maxFontSizeMultiplier={1.3} style={[styles.location, theme ? { color: theme.ink } : null]}>{location}</Text>
    </View>
    <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} style={[styles.stage, { color }]}>{stage}</Text>
    <Text maxFontSizeMultiplier={1.3} style={styles.progress}>{progress}</Text>
    {children}
    {imageUrl ? <View style={styles.media} onLayout={event => setMediaHeight(event.nativeEvent.layout.height)}>
      {mediaHeight > 0 ? <LessonMediaFrame maxHeight={mediaHeight}>
        <OptionMediaImage imageUrl={imageUrl} clockCues={clockCues} speakerRole={speakerRole} speaking={speaking}
          accessibilityLabel={ui(lang, 'Imagen de la frase')} />
      </LessonMediaFrame> : null}
    </View> : null}
  </View>;
}

const styles = StyleSheet.create({
  rail: { width: '28%', minWidth: 180, maxWidth: 260, flexShrink: 0, gap: 4,
    borderRadius: 18, borderWidth: 1, borderColor: 'transparent', backgroundColor: '#fff0d6', padding: 6 },
  navigation: { flexDirection: 'row', justifyContent: 'space-between', gap: 4 },
  button: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fffdf7', borderRadius: 14 },
  // Narrow rails put the unit and lesson on a second line instead of cutting them.
  locationRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 6 },
  location: { fontSize: 16, lineHeight: 20, fontWeight: '900', color: '#8b765d', textAlign: 'center' },
  stage: { fontSize: 20, lineHeight: 24, fontWeight: '900', textAlign: 'center' },
  progress: { fontSize: 12, color: '#67583f', textAlign: 'center' },
  media: { flex: 1, minHeight: 0, justifyContent: 'center' },
});
