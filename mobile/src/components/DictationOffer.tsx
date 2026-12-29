import Ionicons from '@expo/vector-icons/Ionicons';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { type ComponentProps, useCallback, useEffect, useRef } from 'react';
import { Animated, ScrollView, StyleSheet, View } from 'react-native';

import { useBackAction } from '../backNavigation';
import { DICTATION_INVITE_AUDIO } from '../dictation/dictationInvite';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { colors, radii, spacing } from '../theme';
import { AppText, Button, Chip, IconButton, useLanguageTheme } from '../ui';
import { ui } from '../uiText';
import { useUiLanguage } from '../uiLanguage';
import { DictationMascot } from './DictationMascot';

type Icon = ComponentProps<typeof Ionicons>['name'];

/**
 * Asked once, right after the last card. The lesson score is already saved.
 * The squirrel says the invitation aloud in the help language (user request
 * 2026-12-04) while the same words and the four steps show on screen.
 */
export function DictationOffer({ onStart, onSkip, onDecline, active, width, height }: {
  onStart: () => void; onSkip: () => void; onDecline: () => void; active: boolean; width: number; height: number;
}) {
  const lang = useUiLanguage();
  const theme = useLanguageTheme();
  const reduceMotion = useReducedMotion();
  const player = useAudioPlayer(DICTATION_INVITE_AUDIO[lang]);
  const status = useAudioPlayerStatus(player);
  const spoken = useRef(false);
  const landscape = width > height;
  const mascot = Math.min(landscape ? height * .42 : width * .4, 160);
  const steps: { icon: Icon; label: string }[] = [
    { icon: 'ear-outline', label: ui(lang, 'Escucha') },
    { icon: 'create-outline', label: ui(lang, 'Escribe') },
    { icon: 'camera-outline', label: ui(lang, 'Toma una foto') },
    { icon: 'star-outline', label: ui(lang, 'Yo califico') },
  ];
  const pops = useRef(steps.map(() => new Animated.Value(0))).current;

  const speak = useCallback(() => {
    try { player.seekTo(0); player.play(); } catch { /* The words stay on screen. */ }
  }, [player]);
  const quiet = useCallback(() => { try { player.pause(); } catch { /* Released on unmount. */ } }, [player]);

  // Speaks once on arrival; leaving the app stops it, and the speaker button repeats it.
  useEffect(() => {
    if (!active) { quiet(); return; }
    if (spoken.current) return;
    spoken.current = true;
    speak();
  }, [active, quiet, speak]);

  useEffect(() => {
    if (reduceMotion) { pops.forEach(value => value.setValue(1)); return; }
    const entrance = Animated.stagger(260, pops.map(value =>
      Animated.spring(value, { toValue: 1, friction: 5, tension: 90, useNativeDriver: true })));
    const timer = setTimeout(() => entrance.start(), 500);
    return () => { clearTimeout(timer); entrance.stop(); };
  }, [pops, reduceMotion]);

  const leave = (action: () => void) => () => { quiet(); action(); };
  useBackAction(leave(onSkip));
  const talking = status.playing && active;

  return <ScrollView contentContainerStyle={[styles.page, landscape ? styles.row : null]} style={styles.scroll}>
    <View style={styles.speaker}>
      <DictationMascot pose={talking ? 'talking' : 'happy'} size={mascot} />
      <IconButton accessibilityLabel={ui(lang, 'Escuchar otra vez')} icon={talking ? 'volume-high' : 'volume-medium-outline'}
        onPress={speak} style={styles.replay} variant="tonal" />
    </View>
    <View style={[styles.copy, landscape ? styles.copyLandscape : null]}>
      <Chip label={ui(lang, 'Reto extra')} style={styles.chip} tone="notice" />
      <AppText accessibilityRole="header" align="center" variant="display">{ui(lang, '¡Vamos al siguiente nivel!')}</AppText>
      <AppText align="center" color={colors.ink.secondary} variant="reading">
        {ui(lang, 'Si tienes libreta y lápiz a la mano, vamos a hacer un dictado.')}
      </AppText>
      <AppText align="center" color={theme.ink} variant="label">
        {ui(lang, 'Escribir te ayuda a recordar mucho mejor las palabras. ¡Te recomiendo hacerlo siempre que puedas!')}
      </AppText>
      <View accessibilityRole="list" style={styles.steps}>
        {steps.map((step, index) => <Animated.View key={step.icon} style={[styles.step, {
          opacity: pops[index], transform: [{ scale: pops[index].interpolate({ inputRange: [0, 1], outputRange: [.6, 1] }) }],
        }]}>
          <View style={[styles.stepIcon, { backgroundColor: theme.tint }]}>
            <Ionicons color={theme.ink} name={step.icon} size={22} />
            <View style={[styles.stepNumber, { backgroundColor: theme.accent }]}>
              <AppText color={colors.ink.inverse} variant="caption">{index + 1}</AppText>
            </View>
          </View>
          <AppText align="center" color={colors.ink.secondary} numberOfLines={2} variant="label">{step.label}</AppText>
        </Animated.View>)}
      </View>
      <View style={styles.actions}>
        <Button icon="create-outline" label={ui(lang, '¡Sí, vamos!')} onPress={leave(onStart)} />
        <Button label={ui(lang, 'Ahora no')} onPress={leave(onSkip)} variant="outline" />
        <Button label={ui(lang, 'No me interesa')} onPress={leave(onDecline)} variant="ghost" />
      </View>
    </View>
  </ScrollView>;
}

const styles = StyleSheet.create({
  scroll: { backgroundColor: colors.surface.page, flex: 1 },
  page: { alignItems: 'center', flexGrow: 1, gap: spacing.md, justifyContent: 'center', padding: spacing.lg },
  row: { flexDirection: 'row', gap: spacing.xl },
  speaker: { alignItems: 'center' },
  replay: { marginTop: -spacing.md },
  copy: { alignSelf: 'stretch', alignItems: 'stretch', gap: spacing.sm, maxWidth: 440, width: '100%' },
  copyLandscape: { alignSelf: 'center', flex: 1 },
  chip: { alignSelf: 'center' },
  steps: { flexDirection: 'row', gap: spacing.xs, justifyContent: 'space-between', marginTop: spacing.sm },
  step: { alignItems: 'center', flex: 1, gap: spacing.xs },
  stepIcon: { alignItems: 'center', borderRadius: radii.pill, height: 48, justifyContent: 'center', width: 48 },
  stepNumber: { alignItems: 'center', borderRadius: radii.pill, height: 18, justifyContent: 'center', position: 'absolute', right: -4, top: -4, width: 18 },
  actions: { gap: spacing.sm, marginTop: spacing.md },
});
