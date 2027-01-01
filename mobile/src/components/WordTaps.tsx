import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, type GestureResponderEvent, type StyleProp, type TextStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { createAudioPlayer, setAudioModeAsync, type AudioSource } from 'expo-audio';

import { hasWordAudio, wordAudioReady, wordAudioSource } from '../wordAudio';
import { wordTapParts, type WordLanguages, type WordTapPart } from '../wordTaps';
import { NEW_VOCABULARY_COLOR, vocabularyParts } from '../lessonVocabulary';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { captureDiagnosticError } from '../diagnostics';
import { ui } from '../uiText';
import { useUiLanguage } from '../uiLanguage';

/** The translation stays as long as every other translation the learner opens. */
export const WORD_BUBBLE_MS = 3000;
/** After it closes, the card waits this long for another word before it moves on by itself. */
const WORD_GRACE_MS = 1200;
/** A clip that never reports its end must not leave the card waiting. */
const WORD_CLIP_LIMIT_MS = 2500;
const EDGE = 6;

type Bubble = { key: string; meaning: string; x: number; y: number };
export type WordTap = {
  /** The one word shown as tapped: its surface plus its position in the sentence. */
  key: string; word: string; meaning: string;
  /** Where the finger landed, and how far above it the word ends. */
  event: GestureResponderEvent; lift: number;
  /** The sound waits for this, such as the microphone closing; the meaning does not. */
  ready?: Promise<unknown>;
  onEnd?: () => void;
};
export type WordTapApi = {
  activeKey: string | null; tap: (tap: WordTap) => void; clear: () => void; stopSound: () => void;
  /** The words of a sentence in this lesson's language, each with its meaning in the learner's. */
  parts: (sentence: string, translation: string) => WordTapPart[];
  /** Whether a word's recording is on the device, and the recording itself. */
  canSay: (word: string) => boolean; audio: (word: string) => Promise<AudioSource>;
};

/** Present only in lessons whose words can be tapped; everywhere else sentences keep their own gestures. */
export const WordTapContext = createContext<WordTapApi | null>(null);
export const useWordTaps = () => useContext(WordTapContext);

/**
 * Says one word and shows its meaning above it. `onStart` lets the lesson silence its own audio first, and
 * `onEnd` lets it pick up again; `holding` stays true while the learner is reading or may tap another word.
 */
export function useWordTapController(languages: WordLanguages | null, cardKey: string, onStart: () => void, onEnd: () => void) {
  const target = languages?.target;
  const help = languages?.help;
  const [bubble, setBubble] = useState<Bubble | null>(null);
  const [holding, setHolding] = useState(false);
  const holdingRef = useRef(false);
  const run = useRef(0);
  const player = useRef<ReturnType<typeof createAudioPlayer> | null>(null);
  const timers = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const callbacks = useRef({ onStart, onEnd });
  callbacks.current = { onStart, onEnd };

  /** Stops the clip without running its follow-up: whoever interrupts it owns the sound now. */
  const stopSound = useCallback(() => {
    run.current += 1;
    const playing = player.current;
    player.current = null;
    if (!playing) return;
    try {
      playing.pause();
      playing.release();
    } catch {
      // A short clip may already have ended while the screen changes.
    }
  }, []);
  const hold = useCallback((value: boolean) => {
    holdingRef.current = value;
    setHolding(value);
  }, []);
  const clear = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setBubble(null);
    hold(false);
  }, [hold]);

  const tap = useCallback(({ key, word, meaning, event, lift, ready, onEnd: afterWord }: WordTap) => {
    if (!target || !hasWordAudio(target, word)) return;
    stopSound();
    const current = run.current;
    timers.current.forEach(clearTimeout);
    callbacks.current.onStart();
    hold(true);
    setBubble({ key, meaning, x: event.nativeEvent.pageX, y: event.nativeEvent.pageY - lift });
    timers.current = [
      setTimeout(() => setBubble(null), WORD_BUBBLE_MS),
      setTimeout(() => hold(false), WORD_BUBBLE_MS + WORD_GRACE_MS),
    ];
    const finish = () => {
      if (run.current !== current) return;
      stopSound();
      if (afterWord) afterWord();
      else callbacks.current.onEnd();
    };
    // Until the language has downloaded, a later word shows its meaning without a sound.
    if (!wordAudioReady(target, word)) { void Promise.resolve(ready).then(finish); return; }
    void Promise.resolve(ready).then(() => setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true })).then(() => wordAudioSource(target, word)).then((source) => {
      if (run.current !== current) return;
      const next = createAudioPlayer(source, { keepAudioSessionActive: true });
      player.current = next;
      next.addListener('playbackStatusUpdate', (status) => { if (status.didJustFinish) finish(); });
      next.play();
      timers.current.push(setTimeout(finish, WORD_CLIP_LIMIT_MS));
    }).catch((error) => {
      captureDiagnosticError(error, 'word_tap_playback', { word }, 'warning');
      finish();
    });
  }, [hold, stopSound, target]);

  useEffect(() => () => { stopSound(); clear(); }, [cardKey, clear, stopSound]);
  const activeKey = bubble?.key ?? null;
  const words = useMemo(() => target && help ? {
    parts: (sentence: string, translation: string) => wordTapParts(sentence, translation, { target, help }),
    canSay: (word: string) => wordAudioReady(target, word),
    audio: (word: string) => wordAudioSource(target, word),
  } : null, [help, target]);
  const api = useMemo<WordTapApi | null>(() => words ? { ...words, activeKey, tap, clear, stopSound } : null, [activeKey, clear, stopSound, tap, words]);
  return { api, bubble, clear, holding, holdingRef, stopSound };
}

/** The meaning of the tapped word, just above it. It never catches a touch. */
export function WordBubble({ bubble }: { bubble: Bubble | null }) {
  const reduceMotion = useReducedMotion();
  const layer = useRef<View | null>(null);
  const appear = useRef(new Animated.Value(0)).current;
  const [area, setArea] = useState({ x: 0, y: 0, width: 0 });
  const [size, setSize] = useState({ key: '', width: 0, height: 0 });
  const id = bubble ? `${bubble.key}:${bubble.x}:${bubble.y}` : '';
  const measured = Boolean(bubble) && size.key === id;
  useEffect(() => {
    if (!measured) return undefined;
    appear.setValue(reduceMotion ? 1 : 0);
    if (reduceMotion) return undefined;
    const pop = Animated.spring(appear, { friction: 6, tension: 160, toValue: 1, useNativeDriver: true });
    pop.start();
    return () => pop.stop();
  }, [appear, id, measured, reduceMotion]);
  const x = (bubble?.x ?? 0) - area.x;
  const left = Math.max(EDGE, Math.min(x - size.width / 2, area.width - size.width - EDGE));
  const top = Math.max(EDGE, (bubble?.y ?? 0) - area.y - size.height);
  return (
    <View ref={layer} collapsable={false} pointerEvents="none" style={styles.layer}
      onLayout={() => layer.current?.measure((_x, _y, width, _height, pageX, pageY) => setArea({ x: pageX, y: pageY, width }))}>
      {bubble ? <Animated.View key={id}
        onLayout={({ nativeEvent: { layout } }) => setSize({ key: id, width: layout.width, height: layout.height })}
        style={[styles.bubble, { left: measured ? left : 0, top: measured ? top : 0, opacity: measured ? appear : 0,
          transform: [{ scale: appear.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] }]}>
        <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.4} style={styles.bubbleText}>{bubble.meaning}</Text>
        <View style={[styles.arrow, { left: Math.max(10, Math.min(x - left - 7, size.width - 24)) }]} />
      </Animated.View> : null}
    </View>
  );
}

/** Props that make one word of a sentence tappable; spread them on the `Text` that draws the word. */
export function wordTapProps(api: WordTapApi | null, part: WordTapPart | undefined, surface: string, lift: number,
  onWord?: (part: WordTapPart, tap: WordTap) => void) {
  if (!api || !part?.word) return null;
  const key = `${surface}:${part.start}`;
  return {
    accessibilityRole: 'button' as const,
    suppressHighlighting: true,
    onPress: (event: GestureResponderEvent) => {
      const tap = { key, word: part.word!, meaning: part.meaning ?? '', event, lift };
      if (onWord) onWord(part, tap);
      else api.tap(tap);
    },
    style: api.activeKey === key ? styles.tapped : null,
  };
}

/** The words of a sentence as inline text: new vocabulary keeps its color and each word can be tapped. */
export function tappableWords({ api, parts, surface, lift, vocabulary = [], wordStyle, onWord }: {
  api: WordTapApi | null; parts: readonly WordTapPart[]; surface: string; lift: number; vocabulary?: readonly string[];
  wordStyle?: (part: WordTapPart) => StyleProp<TextStyle>; onWord?: (part: WordTapPart, tap: WordTap) => void;
}): ReactNode {
  const first = parts[0]?.start ?? 0;
  // New vocabulary can sit inside a tapped word, such as `eau` in `l'eau`.
  const newWords = vocabularyParts(parts.map((part) => part.text).join(''), vocabulary)
    .filter((part) => part.highlighted).map((part) => part.start + first);
  return parts.map((part) => {
    const tap = wordTapProps(api, part, surface, lift, onWord);
    return <Text key={part.start} {...tap}
      style={[newWords.some((at) => at >= part.start && at < part.start + part.text.length) ? styles.vocabulary : null, wordStyle?.(part), tap?.style]}>{part.text}</Text>;
  });
}

/** The icon below a sentence; its translation takes the icon's place, so nothing else on the card moves. */
export function SentenceTranslateIcon({ onPress, style }: { onPress: () => void; style?: StyleProp<TextStyle> }) {
  const lang = useUiLanguage();
  return <Pressable accessibilityRole="button" accessibilityLabel={ui(lang, 'Traducir la frase')} hitSlop={{ top: 6, bottom: 6, left: 14, right: 14 }}
    onPress={onPress} style={({ pressed }) => [styles.icon, style, pressed ? styles.iconPressed : null]}>
    <Ionicons name="language" size={20} color="#23856f" />
  </Pressable>;
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 60, elevation: 60 },
  bubble: { position: 'absolute', maxWidth: 220, paddingBottom: 7 },
  bubbleText: { backgroundColor: '#176b5d', borderRadius: 12, color: '#fff', fontSize: 18, fontWeight: '800', overflow: 'hidden', paddingHorizontal: 14, paddingVertical: 7, textAlign: 'center' },
  arrow: { position: 'absolute', bottom: 0, width: 0, height: 0, borderLeftWidth: 7, borderRightWidth: 7, borderTopWidth: 8, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: '#176b5d' },
  tapped: { backgroundColor: '#fff2cf' },
  vocabulary: { color: NEW_VOCABULARY_COLOR, fontWeight: '900' },
  icon: { alignItems: 'center', alignSelf: 'center', backgroundColor: '#eef7f4', borderColor: '#9fcfc2', borderRadius: 16, borderWidth: 1, height: 32, justifyContent: 'center', width: 44 },
  iconPressed: { opacity: 0.7 },
});
