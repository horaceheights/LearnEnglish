import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { ContentDownloadError } from '../courseContent';
import { downloadLanguage, downloadProgress, languageStatus, subscribeContentDownloads } from '../contentDownloads';
import { formatMegabytes } from '../contentPlan';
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
    <View accessibilityLabel={ui(lang, 'Descargas')} style={styles.card}>
      <View style={styles.copy}>
        <Text style={styles.text}>{status.running && progress?.target === target
          ? ui(lang, 'Descargando las fotos de este idioma… {done} de {total}', { done: progress.done, total: progress.total })
          : ui(lang, 'Fotos de este idioma: {stored} de {size}. Se descargan con Wi-Fi.', {
            stored: formatMegabytes(status.stored), size: formatMegabytes(status.total) })}</Text>
        {message ? <Text accessibilityLiveRegion="polite" style={styles.error}>{message}</Text> : null}
      </View>
      {status.running ? <ActivityIndicator color="#16766f" /> : (
        <Pressable accessibilityRole="button" onPress={start} style={styles.action}>
          <Text style={styles.actionText}>{ui(lang, 'Descargar')}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', backgroundColor: '#fff', borderColor: '#e7ded0', borderRadius: 18, borderWidth: 1,
    flexDirection: 'row', gap: 10, marginBottom: 12, padding: 14 },
  copy: { flex: 1, minWidth: 0 },
  text: { color: '#24333a', fontSize: 14, fontWeight: '700', lineHeight: 19 },
  error: { color: '#a34842', fontSize: 13, marginTop: 4 },
  action: { justifyContent: 'center', minHeight: 40, paddingHorizontal: 8 },
  actionText: { color: '#16766f', fontSize: 15, fontWeight: '900' },
});
