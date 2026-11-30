import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  ContentDownloadError, contentIndex, deleteCoursePacks, ensureCoursePacks, storedPackKeys, subscribeCourseContent,
} from '../courseContent';
import { coursesForTargets, formatMegabytes, packBytes, packsForCourses, packsToDelete, type CourseEntry } from '../contentPlan';
import courseCatalogs from '../generated/course-catalogs.json';
import { LANGUAGE_FLAGS, LANGUAGE_NATIVE_NAMES } from '../learnerLanguages';
import { ui, type TargetLanguage, type UiLanguage } from '../uiText';

const catalogs = courseCatalogs as CourseEntry[];

/** Download size, progress and delete for each language (multilingual phase 4,
 * 2026-11-29). Downloads run on Wi-Fi only. In QA every taught language is
 * listed and can be fetched again from the CDN to test the network path. */
export function ContentDownloadsPanel({ lang, targets, studied, qa = false }: {
  lang: UiLanguage; targets: TargetLanguage[]; studied: TargetLanguage[]; qa?: boolean;
}) {
  const [, refresh] = useState(0);
  const [busy, setBusy] = useState<{ target: TargetLanguage; done: number; total: number } | null>(null);
  const [message, setMessage] = useState('');
  useEffect(() => subscribeCourseContent(() => refresh(value => value + 1)), []);
  const index = contentIndex();

  const download = async (target: TargetLanguage, fresh: boolean) => {
    const keys = packsForCourses(index, coursesForTargets(catalogs, [target]));
    setMessage('');
    setBusy({ target, done: 0, total: keys.length });
    try {
      if (fresh) deleteCoursePacks(keys);
      await ensureCoursePacks(keys, 'network', (done, total) => setBusy({ target, done, total }));
    } catch (error) {
      setMessage(error instanceof ContentDownloadError ? ui(lang, error.message) : ui(lang, 'Algunas descargas fallaron. Intenta de nuevo.'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={styles.panel}>
      <Text style={styles.title}>{ui(lang, 'Descargas')}</Text>
      <Text style={styles.note}>{ui(lang, 'Las fotos de cada idioma se descargan solo con Wi-Fi. La primera unidad ya viene en la app.')}</Text>
      {targets.map(target => {
        const keys = packsForCourses(index, coursesForTargets(catalogs, [target]));
        if (!keys.length) return null;
        const total = packBytes(index, keys);
        const stored = packBytes(index, storedPackKeys(keys));
        const ready = stored >= total;
        const running = busy?.target === target;
        const removable = qa ? keys : packsToDelete(index, catalogs, target, studied);
        return (
          <View key={target} style={styles.row}>
            <Text style={styles.flag}>{LANGUAGE_FLAGS[target]}</Text>
            <View style={styles.copy}>
              <Text style={styles.name}>{LANGUAGE_NATIVE_NAMES[target]}</Text>
              <Text style={styles.status}>{running
                ? ui(lang, 'Descargando {done} de {total}…', { done: busy.done, total: busy.total })
                : ready ? ui(lang, 'Descargado · {size}', { size: formatMegabytes(total) })
                  : ui(lang, '{stored} de {size} descargados', { stored: formatMegabytes(stored), size: formatMegabytes(total) })}</Text>
            </View>
            {running ? <ActivityIndicator color="#16766f" /> : (
              <View style={styles.actions}>
                {!ready ? (
                  <Pressable accessibilityRole="button" disabled={Boolean(busy)} onPress={() => void download(target, false)} style={styles.action}>
                    <Text style={styles.actionText}>{ui(lang, 'Descargar')}</Text>
                  </Pressable>
                ) : null}
                {qa ? (
                  <Pressable accessibilityRole="button" disabled={Boolean(busy)} onPress={() => void download(target, true)} style={styles.action}>
                    <Text style={styles.actionText}>{ui(lang, 'Volver a descargar')}</Text>
                  </Pressable>
                ) : null}
                {stored > 0 && removable.length ? (
                  <Pressable accessibilityRole="button" disabled={Boolean(busy)} onPress={() => deleteCoursePacks(removable)} style={styles.action}>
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
