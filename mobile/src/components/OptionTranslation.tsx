import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ChoiceOption } from '../types';
import { ui } from '../uiText';
import { useUiLanguage } from '../uiLanguage';

type Props = {
  option: ChoiceOption;
  visible: boolean;
  onShow: (optionId: string) => void;
  /** The band the tile keeps free under its phrase. */
  height: number;
  bottom: number;
  fontSize: number;
  lines: number;
  maxFontSizeMultiplier: number;
};

/**
 * The Learn translate icon inside an answer tile, under its phrase (user decision 2026-12-31).
 * The Spanish takes the icon's place, so the tile never moves. It lies beside the answer
 * button, not in it: a tap here, even on the open Spanish, never answers.
 */
export function OptionTranslation({ option, visible, onShow, height, bottom, fontSize, lines, maxFontSizeMultiplier }: Props) {
  const lang = useUiLanguage();
  const spanish = option.spanish_translation?.trim() ?? '';
  return <View pointerEvents="box-none" style={[styles.band, { bottom, height }]}>
    <Pressable accessibilityRole="button" accessibilityLabel={ui(lang, 'Traducir: {text}', { text: option.label ?? '' })}
      hitSlop={{ top: 4, bottom, left: 14, right: 14 }} onPress={() => onShow(option.id)}
      style={({ pressed }) => [visible ? styles.open : styles.icon, pressed ? styles.pressed : null]}>
      {visible ? <Text accessibilityLiveRegion="polite" adjustsFontSizeToFit maxFontSizeMultiplier={maxFontSizeMultiplier}
        minimumFontScale={0.85} numberOfLines={lines} style={[styles.text, { fontSize, maxHeight: height }]}>{spanish}</Text>
        : <Ionicons name="language" size={18} color="#23856f" />}
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  band: { alignItems: 'center', justifyContent: 'center', left: 14, position: 'absolute', right: 14 },
  icon: { alignItems: 'center', backgroundColor: '#eef7f4', borderColor: '#9fcfc2', borderRadius: 14, borderWidth: 1,
    height: 28, justifyContent: 'center', width: 44 },
  open: { justifyContent: 'center', maxWidth: '100%', minHeight: 28, minWidth: 44 },
  pressed: { opacity: 0.7 },
  text: { color: '#176b5d', fontWeight: '700', includeFontPadding: false, textAlign: 'center', textAlignVertical: 'center' },
});
