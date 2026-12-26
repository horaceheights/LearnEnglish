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
type Pose = keyof typeof PICTURES;

// One pose per sentence; the last one stays. It always ends on what the section asks for.
const POSES: Record<SectionHostStage, readonly Pose[]> = {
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

/**
 * The squirrel tells the learner what was just practiced and what comes next
 * (user decision 2026-12-24/25). The message plays once on arrival with its words
 * on screen, the speaker repeats it, and nothing waits for it to end.
 */
export function SectionHost({ voice, stage, chime, active, size, row }: {
  voice: SectionHostVoice; stage: SectionHostStage; chime: boolean; active: boolean; size: number; row: boolean;
}) {
  const lang = useUiLanguage();
  const theme = useLanguageTheme();
  const reduceMotion = useReducedMotion();
  const player = useAudioPlayer(voice.audio, { updateInterval: 100 });
  const status = useAudioPlayerStatus(player);
  const chimePlayer = useAudioPlayer(FINISHED_CHIME);
  const request = useRef(0);
  const arrived = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bob = useRef(new Animated.Value(0)).current;
  const words = useMemo(() => hostWords(voice), [voice]);
  const [heard, setHeard] = useState(false);
  const talking = status.playing && active;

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
    timer.current = setTimeout(() => { void speak(); }, chime ? VOICE_AFTER_CHIME_MS : VOICE_AFTER_OPENING_MS);
  }, [active, chime, chimePlayer, quiet, speak]);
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
  const poses = POSES[stage];
  const pose = poses[Math.min(sentence, poses.length - 1)];

  return <View style={[styles.host, row ? styles.row : null]}>
    <View style={[styles.bubble, row ? styles.bubbleRow : null]}>
      <AppText accessibilityLabel={words.map(word => word.text).join(' ')} style={styles.words} variant="reading">
        {words.map((word, index) => <AppText
          color={!talking || index < current ? colors.ink.primary : index === current ? theme.ink : colors.ink.muted}
          key={index} style={word.studied ? styles.studied : null} variant="reading">
          {index ? ' ' : ''}{word.text}
        </AppText>)}
      </AppText>
      <IconButton accessibilityLabel={ui(lang, 'Escuchar otra vez')} icon={talking ? 'volume-high' : 'volume-medium-outline'}
        onPress={() => { void speak(); }} variant="tonal" />
      <View style={[styles.tail, row ? styles.tailRow : null]} />
    </View>
    <Animated.View accessibilityElementsHidden accessible={false} importantForAccessibility="no-hide-descendants"
      style={{ height: size, width: size, transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -size * .025] }) }] }}>
      {[...new Set(poses)].map(name => <Animated.Image fadeDuration={0} key={name} resizeMode="contain" source={PICTURES[name]}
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
  words: { flex: 1 },
  studied: { fontFamily: fontFamily.extrabold },
  tail: {
    backgroundColor: colors.surface.card, bottom: -spacing.sm, height: spacing.lg, left: '50%', marginLeft: -spacing.sm,
    position: 'absolute', transform: [{ rotate: '45deg' }], width: spacing.lg,
  },
  tailRow: { bottom: undefined, left: -spacing.sm, marginLeft: 0, marginTop: -spacing.sm, top: '50%' },
  picture: { height: '100%', position: 'absolute', width: '100%' },
});
