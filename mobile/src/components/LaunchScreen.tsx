import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useReducedMotion } from '../hooks/useReducedMotion';
import { deviceHelpLanguage } from '../learnerLanguages';
import { colors, radii, spacing, typography } from '../theme';
import { AppText } from '../ui';
import { ui } from '../uiText';
import { GreetingCycle, startGreetingsAt } from './GreetingCycle';

// The two bubbles and their overlap are drawn on one 952x608 canvas, so the
// three pictures stack exactly and can move on their own.
const BUBBLE_LEFT = require('../../assets/launch/bubble-left.png');
const BUBBLE_RIGHT = require('../../assets/launch/bubble-right.png');
const LENS = require('../../assets/launch/lens.png');
const WORDMARK = require('../../assets/launch/wordmark.png');
const MARK_RATIO = 608 / 952;
const WORD_RATIO = 304 / 1038;

// The opening took 1.5 s at first and was over before it could be watched
// (user review 2026-12-05). It now takes 2.4 s and the finished scene stays
// another 0.8 s, long enough to see "Hello" turn into the next language.
const INTRO_MS = 2400;
const SETTLE_MS = 800;
const BREATH_MS = 1800;
// The share of the opening after which the greeting comes in.
const GREETING_AT = 0.62;

// The cold start shows this screen from several gates in a row (fonts, update
// check, lesson images, account). They share one clock, so the next gate
// carries the opening on instead of playing it again.
let introStartedAt: number | null = null;
const introProgress = () => (introStartedAt === null ? 0 : Math.min(1, (Date.now() - introStartedAt) / INTRO_MS));
const launchTimeLeft = () => (introStartedAt === null ? 0 : Math.max(0, introStartedAt + INTRO_MS + SETTLE_MS - Date.now()));

/**
 * True while the opening has not played through. The first screen after a
 * cold start waits for it, so a phone that is ready early still shows the
 * whole opening instead of a flash. It holds once: every later launch screen,
 * and anyone who asked for reduced motion, gets no wait.
 */
export function useLaunchHold() {
  const reduceMotion = useReducedMotion();
  const [held, setHeld] = useState(() => launchTimeLeft() > 0);
  useEffect(() => {
    if (!held) return undefined;
    const timer = setTimeout(() => setHeld(false), launchTimeLeft());
    return () => clearTimeout(timer);
  }, [held]);
  return held && !reduceMotion;
}

// The sound wave under the name: dots at the ends, tall bars in the middle.
const WAVE = Array.from({ length: 31 }, (_, index) => {
  const fromCentre = Math.abs(index - 15) / 15;
  return Math.max(3, Math.round(3 + 25 * Math.pow(1 - fromCentre, 1.8) * (index % 2 === 0 ? 1 : 0.78)));
});
const BREATH_STEPS = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];

/** The tagline is two short sentences; each gets its own line instead of wrapping mid-sentence. */
export const sentencePerLine = (text: string) => text.replace('. ', '.\n');

type Props = {
  /** What the app is doing, for the small status line and for screen readers. */
  label?: string;
  /** False until the app typeface is registered: the screen then shows the logo only. */
  textReady?: boolean;
};

/**
 * The first screen of the app: the logo assembles, the sound wave comes
 * alive and "hello" turns through the languages while the app gets ready.
 */
export function LaunchScreen({ label = ui(deviceHelpLanguage(), 'Preparando Neoglot…'), textReady = true }: Props) {
  const reduceMotion = useReducedMotion();
  const { height } = useWindowDimensions();
  const intro = useRef(new Animated.Value(introProgress())).current;
  const breath = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (introStartedAt === null) {
      introStartedAt = Date.now();
      // "Hello" is the word on screen when the greeting comes in.
      startGreetingsAt(introStartedAt + GREETING_AT * INTRO_MS);
    }
    intro.stopAnimation();
    breath.stopAnimation();
    if (reduceMotion) {
      intro.setValue(1);
      breath.setValue(0);
      return undefined;
    }
    const done = introProgress();
    intro.setValue(done);
    breath.setValue(0);
    const opening = Animated.timing(intro, {
      duration: Math.max(1, (1 - done) * INTRO_MS),
      easing: Easing.linear,
      toValue: 1,
      useNativeDriver: true,
    });
    const breathing = Animated.loop(
      Animated.timing(breath, { duration: BREATH_MS, easing: Easing.linear, toValue: 1, useNativeDriver: true }),
    );
    opening.start();
    breathing.start();
    return () => {
      opening.stop();
      breathing.stop();
    };
  }, [intro, breath, reduceMotion]);

  // One part of the opening: `from` to `to` between two moments, slowing as it arrives.
  const part = (from: number, to: number, start: number, end: number) => intro.interpolate({
    extrapolate: 'clamp',
    inputRange: [start, start + (end - start) * 0.25, start + (end - start) * 0.5, start + (end - start) * 0.75, end],
    outputRange: [from, from + (to - from) * 0.58, from + (to - from) * 0.875, from + (to - from) * 0.984, to],
  });
  const lensPop = intro.interpolate({ extrapolate: 'clamp', inputRange: [0.22, 0.33, 0.42], outputRange: [0.6, 1.1, 1] });

  // A short window (a phone on its side) gets a smaller logo and no greeting.
  const compact = height < 520;
  const markWidth = compact ? 150 : 214;
  const wordWidth = compact ? 168 : 236;

  return (
    <View
      accessibilityLabel={label}
      accessibilityLiveRegion="polite"
      accessibilityRole="progressbar"
      accessible
      style={styles.page}
    >
      <BrandBackdrop />
      <View accessible={false} importantForAccessibility="no-hide-descendants" style={styles.brand}>
        <View style={{ height: Math.round(markWidth * MARK_RATIO), width: markWidth }}>
          <Animated.Image
            resizeMode="contain"
            source={BUBBLE_LEFT}
            style={[styles.layer, { opacity: part(0, 1, 0, 0.12), transform: [{ translateX: part(-64, 0, 0, 0.3) }] }]}
          />
          <Animated.Image
            resizeMode="contain"
            source={BUBBLE_RIGHT}
            style={[styles.layer, { opacity: part(0, 1, 0, 0.12), transform: [{ translateX: part(64, 0, 0, 0.3) }] }]}
          />
          <Animated.Image
            resizeMode="contain"
            source={LENS}
            style={[styles.layer, { opacity: part(0, 1, 0.22, 0.33), transform: [{ scale: lensPop }] }]}
          />
        </View>
        <Animated.Image
          resizeMode="contain"
          source={WORDMARK}
          style={{
            height: Math.round(wordWidth * WORD_RATIO),
            opacity: part(0, 1, 0.32, 0.5),
            transform: [{ translateY: part(16, 0, 0.32, 0.54) }],
            width: wordWidth,
          }}
        />
        <Animated.View style={[styles.wave, { opacity: part(0, 1, 0.44, 0.6), transform: [{ scaleX: part(0.2, 1, 0.44, 0.64) }] }]}>
          {WAVE.map((barHeight, index) => (
            <Animated.View
              key={index}
              style={[
                styles.bar,
                {
                  height: barHeight,
                  transform: [{
                    // Each bar reads the same loop a little later than its neighbour.
                    scaleY: breath.interpolate({
                      inputRange: BREATH_STEPS,
                      outputRange: BREATH_STEPS.map(step => 0.7 + 0.3 * (0.5 - 0.5 * Math.cos(2 * Math.PI * (step + index / 9)))),
                    }),
                  }],
                },
              ]}
            />
          ))}
        </Animated.View>
        {/* The room for the text is kept before the typeface arrives, so the logo never jumps. */}
        <Animated.View style={[styles.tagline, { opacity: part(0, 1, 0.54, 0.7), transform: [{ translateY: part(8, 0, 0.54, 0.7) }] }]}>
          {textReady ? (
            <AppText align="center" color={colors.ink.secondary} variant="heading">
              {sentencePerLine(ui(deviceHelpLanguage(), 'Aprende idiomas. Habla con confianza.'))}
            </AppText>
          ) : null}
        </Animated.View>
        {compact ? null : (
          <Animated.View
            style={[styles.greeting, { opacity: part(0, 1, GREETING_AT, 0.8), transform: [{ translateY: part(12, 0, GREETING_AT, 0.8) }] }]}
          >
            {textReady ? <GreetingCycle variant="display" /> : null}
          </Animated.View>
        )}
      </View>
      {textReady ? (
        <Animated.View style={[styles.foot, compact ? styles.footCompact : null, { opacity: part(0, 1, 0.84, 1) }]}>
          <AppText align="center" color={colors.ink.muted} variant="caption">{label}</AppText>
        </Animated.View>
      ) : null}
    </View>
  );
}

/** Two soft colour shapes in the corners, shared by the launch and welcome screens. */
export function BrandBackdrop() {
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" pointerEvents="none" style={styles.backdrop}>
      <View style={[styles.shape, styles.shapeWarm]} />
      <View style={[styles.shape, styles.shapeCool]} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { alignItems: 'center', alignSelf: 'stretch', backgroundColor: colors.surface.page, flex: 1, justifyContent: 'center', padding: spacing.xl },
  brand: { alignItems: 'center' },
  layer: { height: '100%', left: 0, position: 'absolute', top: 0, width: '100%' },
  wave: { alignItems: 'center', flexDirection: 'row', gap: 3, height: 30, marginTop: spacing.xs },
  bar: { backgroundColor: colors.brand.wave, borderRadius: 2, width: 3 },
  tagline: { marginTop: spacing.lg, minHeight: 2 * typography.heading.lineHeight },
  // "Hello" in the middle of the screen, in the large size (user review 2026-12-05).
  greeting: { alignSelf: 'stretch', marginTop: spacing.xl, minHeight: typography.display.lineHeight },
  foot: { alignSelf: 'stretch', bottom: spacing.xxl + spacing.lg, left: 0, position: 'absolute', right: 0 },
  footCompact: { bottom: spacing.md },
  backdrop: { bottom: 0, left: 0, overflow: 'hidden', position: 'absolute', right: 0, top: 0 },
  shape: { borderRadius: radii.pill, position: 'absolute' },
  shapeWarm: { backgroundColor: colors.tint.peach, height: 300, opacity: 0.7, right: -120, top: -110, width: 300 },
  shapeCool: { backgroundColor: colors.tint.sky, bottom: -130, height: 340, left: -140, opacity: 0.8, width: 340 },
});
