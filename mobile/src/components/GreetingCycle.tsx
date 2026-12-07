import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { useReducedMotion } from '../hooks/useReducedMotion';
import { colors, typography, type TypographyVariant } from '../theme';

/** "Hello" in each language the app teaches, in the order of `TARGET_ORDER`. */
export const GREETINGS = ['Hello', 'Hola', 'Hallo', 'Bonjour', 'Ciao', 'Olá'] as const;

const COUNT = GREETINGS.length;
// Short enough that the launch screen shows one word turn into the next.
const WORD_MS = 1200;
// The share of a word's turn spent fading into the next one.
const FADE = 0.16;
let cycleStartedAt: number | null = null;
// The launch voice says the first words, so their turns take its pace.
let spokenTurns = 0;
let spokenTurnMs = WORD_MS;

/**
 * Sets the moment the first word's turn begins, unless the greetings already
 * run. The launch screen uses it so "Hello" is the word that fades in; until
 * that moment the first word simply waits. With `spoken`, that many words turn
 * at the voice's pace (the last of them then stays its usual time) and the
 * cycle carries on as always.
 */
export function startGreetingsAt(time: number, spoken?: { words: number; wordMs: number }) {
  if (cycleStartedAt !== null) return;
  cycleStartedAt = time;
  if (spoken) {
    spokenTurns = spoken.words - 1;
    spokenTurnMs = spoken.wordMs;
  }
}

/**
 * One greeting at a time, each fading into the next. Every word is already on
 * screen and a single looping value sets their opacity, so the loop keeps
 * running smoothly while the app is busy starting. It is decoration: screen
 * readers skip it, and reduced motion shows the first word only.
 */
export function GreetingCycle({ variant = 'title' }: { variant?: TypographyVariant }) {
  const reduceMotion = useReducedMotion();
  const turn = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    turn.stopAnimation();
    if (reduceMotion) {
      turn.setValue(0);
      return undefined;
    }
    // Screens that follow each other (the cold-start gates, then the welcome
    // screen) share one clock, so the word carries on instead of starting over.
    if (cycleStartedAt === null) cycleStartedAt = Date.now();
    const elapsed = Date.now() - cycleStartedAt;
    const run = (toValue: number, duration: number) => Animated.timing(turn, { duration, easing: Easing.linear, toValue, useNativeDriver: true });
    // Before its start the cycle stands on the first word; the spoken turns are quick, the rest take their usual time.
    const quickMs = spokenTurns * spokenTurnMs;
    const position = elapsed < quickMs ? elapsed / spokenTurnMs : (spokenTurns + (elapsed - quickMs) / WORD_MS) % COUNT;
    turn.setValue(position);
    let loop: Animated.CompositeAnimation | null = null;
    const rest = elapsed < quickMs
      ? Animated.sequence([run(spokenTurns, quickMs - elapsed), run(COUNT, (COUNT - spokenTurns) * WORD_MS)])
      : run(COUNT, (COUNT - position) * WORD_MS);
    rest.start(({ finished }) => {
      if (!finished) return;
      turn.setValue(0);
      loop = Animated.loop(run(COUNT, WORD_MS * COUNT));
      loop.start();
    });
    return () => {
      rest.stop();
      loop?.stop();
    };
  }, [turn, reduceMotion]);

  return (
    <View
      accessibilityElementsHidden
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[styles.box, { height: typography[variant].lineHeight }]}
    >
      {GREETINGS.map((word, index) => (
        <Animated.Text
          key={word}
          numberOfLines={1}
          style={[
            typography[variant],
            styles.word,
            {
              color: index % 2 === 0 ? colors.action[600] : colors.brand.blue,
              opacity: index === 0
                ? turn.interpolate({ inputRange: [0, 1 - FADE, 1, COUNT - FADE, COUNT], outputRange: [1, 1, 0, 0, 1] })
                : turn.interpolate({
                  extrapolate: 'clamp',
                  inputRange: [index - FADE, index, index + 1 - FADE, index + 1],
                  outputRange: [0, 1, 1, 0],
                }),
            },
          ]}
        >
          {word}
        </Animated.Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'stretch' },
  word: { left: 0, position: 'absolute', right: 0, textAlign: 'center', top: 0 },
});
