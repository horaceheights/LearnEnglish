import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { colors, spacing } from '../theme';
import { AppText, Button } from '../ui';
import { ui } from '../uiText';
import { useUiLanguage } from '../uiLanguage';
import { BrandBar } from './BrandHeader';

const FRIENDLY = require('../../assets/mascots/soft3d/listening-06.png');

type Props = {
  lessonLabel: string;
  mission: boolean;
  width: number;
  height: number;
  onRestart: () => void;
  /** Missions have no sections to practise on their own. */
  onSections?: () => void;
  /** Absent when this device has no saved result for the lesson. */
  onResult?: () => void;
  onLessons: () => void;
};

/** Shown when a completed lesson is opened again, before its score (2026-12-24). */
export function LessonRetakePrompt({ lessonLabel, mission, width, height, onRestart, onSections, onResult, onLessons }: Props) {
  const lang = useUiLanguage();
  const landscape = width > height;
  const size = landscape ? Math.min(220, height * .48) : height < 730 ? 130 : 185;
  return <ScrollView style={styles.page} contentContainerStyle={styles.pageContent}>
    <View style={styles.brandRow}>
      <BrandBar logoLabel={ui(lang, 'Neoglot. Volver a las lecciones')} note={lessonLabel} onLogoPress={onLessons} />
    </View>
    <View style={[styles.body, landscape ? styles.landscape : null]}>
      <Image accessible={false} accessibilityIgnoresInvertColors resizeMode="contain" source={FRIENDLY} style={{ height: size, width: size }} />
      <View style={styles.controls}>
        <AppText accessibilityRole="header" align="center" variant="title">
          {mission ? ui(lang, 'Misión completada') : ui(lang, 'Lección completada')}
        </AppText>
        <AppText align="center" color={colors.ink.secondary} variant="reading">
          {mission
            ? ui(lang, 'Ya completaste esta misión. ¿Quieres repetirla?')
            : ui(lang, 'Ya completaste esta lección. ¿Quieres comenzar desde el principio?')}
        </AppText>
        <View style={styles.actions}>
          <Button label={mission ? ui(lang, 'Repetir la misión') : ui(lang, 'Sí, empezar de nuevo')} onPress={onRestart} />
          {onSections ? <Button label={ui(lang, 'No, elegir una sección')} onPress={onSections} variant="tonal" /> : null}
          {onResult ? <Button label={ui(lang, 'Ver mi resultado')} onPress={onResult} variant="tonal" /> : null}
          <Button label={ui(lang, 'Volver a las lecciones')} onPress={onLessons} variant="ghost" />
        </View>
      </View>
    </View>
  </ScrollView>;
}

const styles = StyleSheet.create({
  page: { backgroundColor: colors.surface.page, flex: 1 },
  pageContent: { alignItems: 'center', flexGrow: 1, padding: spacing.lg },
  brandRow: { maxWidth: 900, width: '100%' },
  body: { alignItems: 'center', flexGrow: 1, gap: spacing.md, justifyContent: 'center', maxWidth: 900, paddingVertical: spacing.sm, width: '100%' },
  landscape: { flexDirection: 'row', gap: spacing.xl },
  controls: { alignItems: 'stretch', flexShrink: 1, gap: spacing.sm, maxWidth: 380, width: '100%' },
  actions: { gap: spacing.sm, marginTop: spacing.xs },
});
