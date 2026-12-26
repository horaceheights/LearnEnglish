import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { useReducedMotion } from '../hooks/useReducedMotion';
import { hostWordAt, hostWords, type SectionHostStage, type SectionHostVoice } from '../sectionHost';
import { colors, elevation, fontFamily, radii, spacing } from '../theme';
import { AppText, IconButton, useLanguageTheme } from '../ui';
import { ui } from '../uiText';
import { useUiLanguage } from '../uiLanguage';

const PICTURES = {
  waving: require('../../assets/mascots/soft3d/waving.png'),
  celebrating: require('../../assets/mascots/soft3d/celebrating.png'),
  pointing: require('../../assets/mascots/soft3d/listening-01.png'),
  resting: require('../../assets/mascots/soft3d/listening-02.png'),
  hearing: require('../../assets/mascots/soft3d/listening-05.png'),
  checking: require('../../assets/mascots/soft3d/grading-06.png'),
  speaking: require('../../assets/mascots/soft3d/speaking.png'),
  building: require('../../assets/mascots/soft3d/building.png'),
};
export type HostPose = keyof typeof PICTURES;
/** One message: its recording and the pose of each of its sentences. */
export type HostPart = { voice: SectionHostVoice; poses: readonly HostPose[] };

// One pose per sentence; the last one stays. It always ends on what the section asks for.
export const SECTION_POSES: Record<SectionHostStage, readonly HostPose[]> = {
  Learn: ['waving', 'pointing'],
  Recognize: ['resting', 'checking'],
  Listen: ['celebrating', 'waving', 'hearing'],
  Speak: ['hearing', 'speaking'],
  Use: ['celebrating', 'building'],
};

const FINISHED_CHIME = require('../../assets/sfx/voice-confirm-v2.mp3');
const CHIME_VOLUME = 0.45;
const VOICE_AFTER_CHIME_MS = 900;
const VOICE_AFTER_OPENING_MS = 350;
const PAUSE_BETWEEN_PARTS_MS = 350;
// A recording that cannot play never keeps the next message off the screen.
const PART_TIMEOUT_MS = 4000;

/**
 * The squirrel tells the learner what was just practiced and what comes next
 * (user decision 2026-12-24/25). The message plays once on arrival with its words
 * on screen, the speaker repeats it, and nothing waits for it to end. A reaction to
 * the learner's answers (2026-12-26) is a first part that gives way to the message.
 */
export function SectionHost({ parts, chime, active, size, row, delayMs }: {
  parts: readonly HostPart[]; chime: boolean; active: boolean; size: number; row: boolean; delayMs?: number;
}) {
  const lang = useUiLanguage();
  const theme = useLanguageTheme();
  const reduceMotion = useReducedMotion();
  const [turn, setTurn] = useState({ part: 0, run: 0 });
  const { voice, poses } = parts[Math.min(turn.part, parts.length - 1)];
  const last = turn.part >= parts.length - 1;
  const player = useAudioPlayer(voice.audio, { updateInterval: 100 });
  const status = useAudioPlayerStatus(player);
  const chimePlayer = useAudioPlayer(FINISHED_CHIME);
  const request = useRef(0);
  const arrived = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bob = useRef(new Animated.Value(0)).current;
  const spoken = useMemo(() => parts.map(part => hostWords(part.voice)), [parts]);
  const words = spoken[Math.min(turn.part, parts.length - 1)];
  // The longest message holds the bubble's height, so nothing jumps between parts.
  const longest = spoken.reduce((best, item, index) => (item.length > spoken[best].length ? index : best), 0);
  const [heard, setHeard] = useState(false);
  const talking = status.playing && status.id === player.id && active;

  const quiet = useCallback(() => {
    request.current += 1;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    try { player.pause(); } catch { /* Released on unmount. */ }
  }, [player]);

  const speak = useCallback(async () => {
    quiet();
    const mine = request.current;
    try {
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (mine !== request.current) return;
      await player.seekTo(0);
      if (mine === request.current) player.play();
    } catch { /* The words stay on screen. */ }
  }, [player, quiet]);

  const nextPart = useCallback(() => {
    setHeard(false);
    setTurn(current => ({ part: current.part + 1, run: current.run + 1 }));
  }, []);
  const repeat = useCallback(() => {
    if (turn.part === 0) { void speak(); return; }
    quiet();
    setHeard(false);
    setTurn(current => ({ part: 0, run: current.run + 1 }));
  }, [quiet, speak, turn.part]);

  // Every part after the first, and a repeat from the first one, starts on its own player.
  useEffect(() => {
    if (!turn.run || !active) return;
    timer.current = setTimeout(() => { void speak(); }, PAUSE_BETWEEN_PARTS_MS);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [active, speak, turn.run]);
  useEffect(() => {
    if (last || !active) return;
    const lead = turn.run ? PAUSE_BETWEEN_PARTS_MS : chime ? VOICE_AFTER_CHIME_MS : delayMs ?? VOICE_AFTER_OPENING_MS;
    const limit = setTimeout(nextPart, lead + voice.end * 1000 + PART_TIMEOUT_MS);
    const ended = player.addListener('playbackStatusUpdate', ({ didJustFinish }) => { if (didJustFinish) nextPart(); });
    return () => { clearTimeout(limit); ended.remove(); };
  }, [active, chime, delayMs, last, nextPart, player, turn.run, voice.end]);

  // Speaks once on arrival. Leaving the app stops it; the speaker button repeats it.
  useEffect(() => {
    if (!active) {
      quiet();
      try { chimePlayer.pause(); } catch { /* Released on unmount. */ }
      return;
    }
    if (arrived.current) return;
    arrived.current = true;
    const mine = request.current;
    if (chime) {
      void (async () => {
        try {
          // Decorative, so it follows the silent switch, unlike the voice.
          await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: false });
          if (mine !== request.current) return;
          chimePlayer.volume = CHIME_VOLUME;
          chimePlayer.play();
        } catch { /* The voice still follows. */ }
      })();
    }
    timer.current = setTimeout(() => { void speak(); }, chime ? VOICE_AFTER_CHIME_MS : delayMs ?? VOICE_AFTER_OPENING_MS);
  }, [active, chime, chimePlayer, delayMs, quiet, speak]);
  useEffect(() => () => {
    request.current += 1;
    if (timer.current) clearTimeout(timer.current);
  }, []);

  useEffect(() => { if (talking) setHeard(true); }, [talking]);
  useEffect(() => {
    bob.setValue(0);
    if (reduceMotion || !talking) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(bob, { toValue: 1, duration: 300, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(bob, { toValue: 0, duration: 300, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [bob, reduceMotion, talking]);

  const current = talking ? hostWordAt(words, status.currentTime) : -1;
  const sentence = talking ? words[Math.max(current, 0)].sentence : heard ? words.length : 0;
  const pose = poses[Math.min(sentence, poses.length - 1)];

  return <View style={[styles.host, row ? styles.row : null]}>
    <View style={[styles.bubble, row ? styles.bubbleRow : null]}>
      <View style={styles.words}>
        {longest !== turn.part ? <AppText accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
          style={styles.reserve} variant="reading">{spoken[longest].map(word => word.text).join(' ')}</AppText> : null}
        <AppText accessibilityLabel={spoken.flat().map(word => word.text).join(' ')}
          style={longest !== turn.part ? styles.over : null} variant="reading">
          {words.map((word, index) => <AppText
            color={!talking || index < current ? colors.ink.primary : index === current ? theme.ink : colors.ink.muted}
            key={index} style={word.studied ? styles.studied : null} variant="reading">
            {index ? ' ' : ''}{word.text}
          </AppText>)}
        </AppText>
      </View>
      <IconButton accessibilityLabel={ui(lang, 'Escuchar otra vez')} icon={talking ? 'volume-high' : 'volume-medium-outline'}
        onPress={repeat} variant="tonal" />
      <View style={[styles.tail, row ? styles.tailRow : null]} />
    </View>
    <Animated.View accessibilityElementsHidden accessible={false} importantForAccessibility="no-hide-descendants"
      style={{ height: size, width: size, transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -size * .025] }) }] }}>
      {[...new Set(parts.flatMap(part => part.poses))].map(name => <Animated.Image fadeDuration={0} key={name} resizeMode="contain" source={PICTURES[name]}
        style={[styles.picture, { opacity: name === pose ? 1 : 0 }]} />)}
    </Animated.View>
  </View>;
}

const styles = StyleSheet.create({
  host: { alignItems: 'center', gap: spacing.lg, width: '100%' },
  row: { flexDirection: 'row-reverse', justifyContent: 'center' },
  bubble: {
    alignItems: 'center', backgroundColor: colors.surface.card, borderRadius: radii.lg, flexDirection: 'row',
    gap: spacing.md, padding: spacing.lg, width: '100%', ...elevation.card,
  },
  bubbleRow: { flex: 1, width: undefined },
  words: { flex: 1, justifyContent: 'center' },
  reserve: { opacity: 0 },
  over: { left: 0, position: 'absolute', right: 0 },
  studied: { fontFamily: fontFamily.extrabold },
  tail: {
    backgroundColor: colors.surface.card, bottom: -spacing.sm, height: spacing.lg, left: '50%', marginLeft: -spacing.sm,
    position: 'absolute', transform: [{ rotate: '45deg' }], width: spacing.lg,
  },
  tailRow: { bottom: undefined, left: -spacing.sm, marginLeft: 0, marginTop: -spacing.sm, top: '50%' },
  picture: { height: '100%', position: 'absolute', width: '100%' },
});
