import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import courseCatalogs from '../generated/course-catalogs.json';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { LANGUAGE_FLAGS, LANGUAGE_NATIVE_NAMES, languageOffers, type CourseIndexEntry } from '../learnerLanguages';
import { colors, elevation, minTouchTarget, radii, spacing } from '../theme';
import { AppText, Button } from '../ui';
import { ui, type UiLanguage } from '../uiText';
import { GreetingCycle } from './GreetingCycle';
import { BrandBackdrop, sentencePerLine } from './LaunchScreen';

const LOGO = require('../../assets/neoglot-logo-trimmed.png');
const MASCOT = require('../../assets/mascots/soft3d/waving.png');

// The languages this build can really teach, so the flags never promise more.
const TAUGHT = languageOffers(courseCatalogs as CourseIndexEntry[]).filter(offer => offer.help.length > 0).map(offer => offer.target);

type Props = {
  lang: UiLanguage;
  error: string;
  /** Signed in, but the account did not load: the screen offers retry and sign out instead. */
  restoreFailed: boolean;
  onPrimary: () => void;
  onSecondary: () => void;
  onLogoPress: () => void;
};

/**
 * What a person sees before they have an account: who Neoglot is, what it
 * teaches and one clear way in. The account logic stays in `AccountGate`.
 */
export function WelcomeScreen({ lang, error, restoreFailed, onPrimary, onSecondary, onLogoPress }: Props) {
  const reduceMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const float = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    float.stopAnimation();
    float.setValue(0);
    if (reduceMotion) return undefined;
    const loop = Animated.loop(
      Animated.timing(float, { duration: 3200, easing: Easing.inOut(Easing.ease), toValue: 1, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [float, reduceMotion]);

  // Shorter phones get a smaller squirrel so the buttons stay on the first screen.
  const hero = height < 700 ? 168 : 216;

  return (
    <View style={styles.page}>
      <BrandBackdrop />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl, paddingTop: insets.top + spacing.lg }]}
        showsVerticalScrollIndicator={false}
      >
        <Pressable accessibilityLabel={ui(lang, 'Ir a Inicio')} accessibilityRole="button" onPress={onLogoPress} style={styles.logoButton}>
          <Image accessible={false} accessibilityIgnoresInvertColors resizeMode="cover" source={LOGO} style={styles.logo} />
        </Pressable>

        <View accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.hero, { height: hero, width: hero + 56 }]}>
          <View style={[styles.halo, { height: hero * 0.86, width: hero * 0.86 }]} />
          <Animated.Image
            resizeMode="contain"
            source={MASCOT}
            style={{
              height: hero,
              transform: [{ translateY: float.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -7, 0] }) }],
              width: hero,
            }}
          />
          <View style={styles.bubble}>
            <GreetingCycle variant="heading" />
            <View style={styles.bubbleTail} />
          </View>
        </View>

        <View style={styles.copy}>
          <AppText accessibilityRole="header" align="center" variant="display">
            {sentencePerLine(ui(lang, restoreFailed ? 'Tu aprendizaje, contigo' : 'Aprende idiomas. Habla con confianza.'))}
          </AppText>
          <AppText align="center" color={colors.ink.secondary}>
            {ui(lang, restoreFailed
              ? 'Tu cuenta guarda tu aprendizaje para continuar en cualquier dispositivo.'
              : 'Lecciones cortas con fotos y audio. Hablas desde el primer día.')}
          </AppText>
        </View>

        {restoreFailed ? null : (
          <View accessibilityLabel={TAUGHT.map(target => LANGUAGE_NATIVE_NAMES[target]).join(', ')} accessible style={styles.flags}>
            {TAUGHT.map(target => (
              <View key={target} style={styles.flag}>
                <AppText variant="title">{LANGUAGE_FLAGS[target]}</AppText>
              </View>
            ))}
          </View>
        )}

        {error ? <AppText accessibilityRole="alert" align="center" color={colors.status.error} variant="label">{error}</AppText> : null}

        <View style={styles.actions}>
          <Button label={ui(lang, restoreFailed ? 'Reintentar' : 'Empezar')} onPress={onPrimary} />
          <Button label={ui(lang, restoreFailed ? 'Cerrar sesión' : 'Ya tengo una cuenta')} onPress={onSecondary} variant="ghost" />
        </View>

        {restoreFailed ? null : (
          <AppText align="center" color={colors.ink.muted} variant="caption">
            {ui(lang, 'Las voces de práctica pueden ser generadas con IA.')}
          </AppText>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: colors.surface.page, flex: 1 },
  content: { alignItems: 'center', flexGrow: 1, gap: spacing.lg, justifyContent: 'center', paddingHorizontal: spacing.xl },
  logoButton: { justifyContent: 'center', minHeight: minTouchTarget },
  // The bar logo's size (160x40 of visible artwork), as on every other screen.
  logo: { height: 40, width: 160 },
  hero: { alignItems: 'center', justifyContent: 'flex-end' },
  halo: { backgroundColor: colors.tint.peach, borderRadius: radii.pill, bottom: 0, position: 'absolute' },
  bubble: {
    ...elevation.card,
    backgroundColor: colors.surface.card,
    borderRadius: radii.md,
    minWidth: 104,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    position: 'absolute',
    right: 0,
    top: spacing.sm,
  },
  bubbleTail: {
    backgroundColor: colors.surface.card,
    bottom: -5,
    height: 12,
    left: spacing.lg,
    position: 'absolute',
    transform: [{ rotate: '45deg' }],
    width: 12,
  },
  copy: { alignSelf: 'stretch', gap: spacing.sm },
  flags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  flag: {
    ...elevation.card,
    alignItems: 'center',
    backgroundColor: colors.surface.card,
    borderRadius: radii.pill,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  actions: { alignSelf: 'stretch', gap: spacing.xs },
});
