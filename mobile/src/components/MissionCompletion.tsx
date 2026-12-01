import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, ScrollView, StyleSheet, View } from 'react-native';

import { lessonImageSource } from '../lessonImageSources';
import { colors, radii, spacing } from '../theme';
import type { MissionPresentation } from '../types';
import { AppText, Button } from '../ui';
import { ui } from '../uiText';
import { useUiLanguage } from '../uiLanguage';

type Props = {
  onContinue: () => void;
  presentation: MissionPresentation;
  finalImageUrl: string;
  finalPhrase: string;
};

export function MissionCompletion({ onContinue, presentation, finalImageUrl, finalPhrase }: Props) {
  const lang = useUiLanguage();
  return (
    <ScrollView contentContainerStyle={styles.page} style={styles.scroll}>
      <View style={styles.badge}>
        <Ionicons color={colors.ink.inverse} name="sparkles" size={24} />
      </View>
      <AppText align="center" color={colors.action.ink} variant="eyebrow">{presentation.label}</AppText>
      <AppText accessibilityRole="header" align="center" variant="display">{presentation.completion_title}</AppText>
      {finalImageUrl ? <View style={styles.portraitFrame}>
        <Image
          accessibilityLabel={presentation.completion_title}
          resizeMode="cover"
          source={lessonImageSource(finalImageUrl)}
          style={styles.portrait}
        />
        <View style={styles.stamp}>
          <Ionicons color={colors.ink.inverse} name="checkmark" size={19} />
        </View>
      </View> : null}
      {finalPhrase ? <AppText align="center" color={colors.teal[700]} variant="title">{finalPhrase}</AppText> : null}
      <AppText align="center" color={colors.ink.secondary} style={styles.message}>{presentation.completion_message}</AppText>
      <View accessibilityLabel={ui(lang, 'Objetivos de la misión completados')} style={styles.restoredRow}>
        {presentation.objectives.map((label) => (
          <View key={label} style={styles.restoredChip}>
            <Ionicons color={colors.teal[600]} name="checkmark-circle" size={16} />
            <AppText color={colors.teal[700]} variant="caption">{label}</AppText>
          </View>
        ))}
      </View>
      <Button icon="arrow-forward" label={ui(lang, 'Continuar')} onPress={onContinue} style={styles.action} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { backgroundColor: colors.surface.page, flex: 1 },
  page: {
    alignItems: 'center',
    flexGrow: 1,
    gap: spacing.sm,
    justifyContent: 'center',
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
  },
  badge: {
    alignItems: 'center',
    backgroundColor: colors.status.warning,
    borderRadius: radii.pill,
    height: 48,
    justifyContent: 'center',
    width: 48,
  },
  // The restored picture keeps its wooden frame.
  portraitFrame: {
    aspectRatio: 3 / 2,
    backgroundColor: colors.action[100],
    borderColor: colors.action.ink,
    borderRadius: radii.lg,
    borderWidth: 5,
    marginTop: spacing.sm,
    maxHeight: 390,
    maxWidth: 700,
    overflow: 'hidden',
    position: 'relative',
    width: '100%',
  },
  portrait: { height: '100%', width: '100%' },
  stamp: {
    alignItems: 'center',
    backgroundColor: colors.status.success,
    borderColor: colors.surface.card,
    borderRadius: radii.pill,
    borderWidth: 3,
    bottom: 10,
    height: 42,
    justifyContent: 'center',
    position: 'absolute',
    right: 10,
    width: 42,
  },
  message: { maxWidth: 650 },
  restoredRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  restoredChip: {
    alignItems: 'center',
    backgroundColor: colors.teal[100],
    borderRadius: radii.pill,
    flexDirection: 'row',
    gap: spacing.xs,
    minHeight: 34,
    paddingHorizontal: spacing.md,
  },
  action: { marginTop: spacing.sm },
});
