import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { ContentDownloadError } from '../courseContent';
import { deleteLanguage, downloadLanguage, downloadProgress, languageStatus } from '../contentDownloads';
import { formatMegabytes } from '../contentPlan';
import { LANGUAGE_FLAGS, LANGUAGE_NATIVE_NAMES } from '../learnerLanguages';
import { ui, type TargetLanguage, type UiLanguage } from '../uiText';
import { useContentDownloadsVersion } from './CourseDownloadBanner';

/** Download size, progress and delete for each language (multilingual phase 4,
 * 2026-11-29). Downloads run on Wi-Fi only. In QA every taught language is
 * listed and can be fetched again from the CDN to test the network path. */
export function ContentDownloadsPanel({ lang, targets, studied, qa = false }: {
  lang: UiLanguage; targets: TargetLanguage[]; studied: TargetLanguage[]; qa?: boolean;
}) {
  useContentDownloadsVersion();
  const [message, setMessage] = useState('');
  const progress = downloadProgress();

  const download = (target: TargetLanguage, fresh: boolean) => {
    setMessage('');
    downloadLanguage(target, fresh).catch(error => setMessage(error instanceof ContentDownloadError
      ? ui(lang, error.message) : ui(lang, 'Algunas descargas fallaron. Intenta de nuevo.')));
  };

  return (
    <View style={styles.panel}>
      <Text style={styles.title}>{ui(lang, 'Descargas')}</Text>
      <Text style={styles.note}>{ui(lang, 'Las fotos de cada idioma se descargan solo con Wi-Fi. La primera unidad ya viene en la app.')}</Text>
      {targets.map(target => {
        const { total, stored, ready, running } = languageStatus(target);
        if (!total) return null;
        const busy = running && progress?.target === target ? progress : null;
        return (
          <View key={target} style={styles.row}>
            <Text style={styles.flag}>{LANGUAGE_FLAGS[target]}</Text>
            <View style={styles.copy}>
              <Text style={styles.name}>{LANGUAGE_NATIVE_NAMES[target]}</Text>
              <Text style={styles.status}>{busy
                ? ui(lang, 'Descargando {done} de {total}…', { done: busy.done, total: busy.total })
                : ready ? ui(lang, 'Descargado · {size}', { size: formatMegabytes(total) })
                  : ui(lang, '{stored} de {size} descargados', { stored: formatMegabytes(stored), size: formatMegabytes(total) })}</Text>
            </View>
            {running ? <ActivityIndicator color="#16766f" /> : (
              <View style={styles.actions}>
                {!ready ? (
                  <Pressable accessibilityRole="button" onPress={() => download(target, false)} style={styles.action}>
                    <Text style={styles.actionText}>{ui(lang, 'Descargar')}</Text>
                  </Pressable>
                ) : null}
                {qa ? (
                  <Pressable accessibilityRole="button" onPress={() => download(target, true)} style={styles.action}>
                    <Text style={styles.actionText}>{ui(lang, 'Volver a descargar')}</Text>
                  </Pressable>
                ) : null}
                {stored > 0 ? (
                  <Pressable accessibilityRole="button" onPress={() => deleteLanguage(target, studied, qa)} style={styles.action}>
                    <Text style={styles.deleteText}>{ui(lang, 'Borrar')}</Text>
                  </Pressable>
                ) : null}
              </View>
            )}
          </View>
        );
      })}
      {message ? <Text accessibilityLiveRegion="polite" style={styles.error}>{message}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: '#fff', borderColor: '#e7ded0', borderRadius: 18, borderWidth: 1, gap: 6, marginTop: 16, padding: 14 },
  title: { color: '#24333a', fontSize: 17, fontWeight: '900' },
  note: { color: '#5d6a70', fontSize: 13, lineHeight: 18 },
  row: { alignItems: 'center', borderTopColor: '#efe8dc', borderTopWidth: 1, flexDirection: 'row', gap: 10, paddingVertical: 10 },
  flag: { fontSize: 26 },
  copy: { flex: 1, minWidth: 0 },
  name: { color: '#24333a', fontSize: 15, fontWeight: '900' },
  status: { color: '#5d6a70', fontSize: 12, fontWeight: '700', marginTop: 2 },
  actions: { alignItems: 'flex-end', gap: 4 },
  action: { justifyContent: 'center', minHeight: 36, paddingHorizontal: 6 },
  actionText: { color: '#16766f', fontSize: 14, fontWeight: '900' },
  deleteText: { color: '#a34842', fontSize: 14, fontWeight: '900' },
  error: { color: '#a34842', fontSize: 13, marginTop: 4 },
});
