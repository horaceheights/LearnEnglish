import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ContentDownloadError } from '../courseContent';
import { downloadLanguage, downloadProgress, languageStatus, subscribeContentDownloads } from '../contentDownloads';
import { formatMegabytes } from '../contentPlan';
import { colors, spacing } from '../theme';
import { AppText, Button, Card } from '../ui';
import { ui, type TargetLanguage, type UiLanguage } from '../uiText';

/** Re-renders a screen whenever downloaded content changes. */
export function useContentDownloadsVersion() {
  const [version, setVersion] = useState(0);
  useEffect(() => subscribeContentDownloads(() => setVersion(value => value + 1)), []);
  return version;
}

/** The course home's download progress for the active language (multilingual
 * phase 4, PR 4, 2026-11-29). Hidden once everything is on the device. */
export function CourseDownloadBanner({ target, lang }: { target: TargetLanguage; lang: UiLanguage }) {
  useContentDownloadsVersion();
  const [message, setMessage] = useState('');
  const status = languageStatus(target);
  if (!status.total || status.ready) return null;
  const progress = downloadProgress();
  const start = () => {
    setMessage('');
    downloadLanguage(target).catch(error => setMessage(error instanceof ContentDownloadError
      ? ui(lang, error.message) : ui(lang, 'Algunas descargas fallaron. Intenta de nuevo.')));
  };
  return (
    <Card accessibilityLabel={ui(lang, 'Descargas')} padding="md" style={styles.card}>
      <View style={styles.copy}>
        <AppText variant="label">{status.running && progress?.target === target
          ? ui(lang, 'Descargando las fotos de este idioma… {done} de {total}', { done: progress.done, total: progress.total })
          : ui(lang, 'Fotos de este idioma: {stored} de {size}. Se descargan con Wi-Fi.', {
            stored: formatMegabytes(status.stored), size: formatMegabytes(status.total) })}</AppText>
        {message ? <AppText accessibilityLiveRegion="polite" color={colors.status.error} variant="label">{message}</AppText> : null}
      </View>
      {status.running ? <ActivityIndicator color={colors.teal[600]} /> : (
        <Button label={ui(lang, 'Descargar')} onPress={start} variant="ghost" />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  copy: { flex: 1, gap: spacing.xs, minWidth: 0 },
});
