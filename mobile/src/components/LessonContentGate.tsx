import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useBackAction } from '../backNavigation';
import { ContentDownloadError, ensureCoursePacks, missingLessonPacks, subscribeCourseContent } from '../courseContent';
import { ui, type UiLanguage } from '../uiText';
import { PlayfulLoading } from './PlayfulLoading';

/** A lesson opens once its photos are on the device (multilingual phase 4, PR 4,
 * user decision 2026-11-29): it waits for its own packs, downloaded on Wi-Fi only,
 * and never streams photos over mobile data. Every course's first unit is bundled. */
export function LessonContentGate({ lessonId, lang, onExit, children }: {
  lessonId: string; lang: UiLanguage; onExit: () => void; children: ReactNode;
}) {
  const [missing, setMissing] = useState(() => missingLessonPacks(lessonId));
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const waiting = missing.length > 0;
  useBackAction(waiting ? onExit : null);

  useEffect(() => subscribeCourseContent(() => setMissing(missingLessonPacks(lessonId))), [lessonId]);
  useEffect(() => {
    if (!waiting) return;
    let active = true;
    const keys = missingLessonPacks(lessonId);
    setError('');
    setProgress({ done: 0, total: keys.length });
    void ensureCoursePacks(keys, 'network', (done, total) => { if (active) setProgress({ done, total }); })
      .then(() => { if (active) setMissing(missingLessonPacks(lessonId)); })
      .catch(failure => {
        if (!active) return;
        setError(failure instanceof ContentDownloadError ? ui(lang, failure.message) : ui(lang, 'Algunas descargas fallaron. Intenta de nuevo.'));
      });
    return () => { active = false; };
    // Re-run only on a retry or a new lesson, not on each progress update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, lessonId]);

  if (!waiting) return children;
  return (
    <View style={styles.page}>
      {error ? (
        <>
          <Text accessibilityLiveRegion="polite" style={styles.message}>{error}</Text>
          <Text style={styles.note}>{ui(lang, 'Las fotos de esta lección se descargan solo con Wi-Fi.')}</Text>
          <Pressable accessibilityRole="button" onPress={() => setAttempt(value => value + 1)} style={styles.retry}>
            <Text style={styles.retryText}>{ui(lang, 'Reintentar')}</Text>
          </Pressable>
        </>
      ) : (
        <PlayfulLoading label={progress && progress.total > 1
          ? ui(lang, 'Descargando las fotos de esta lección… {done} de {total}', progress)
          : ui(lang, 'Descargando las fotos de esta lección…')} />
      )}
      {/* Leaving never needs the download to finish or fail first. */}
      <Pressable accessibilityRole="button" onPress={onExit} style={styles.back}>
        <Text style={styles.backText}>{error ? ui(lang, 'Atrás') : ui(lang, 'Cancelar')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fbf7ef', padding: 24 },
  message: { color: '#24333a', fontSize: 16, fontWeight: '800', textAlign: 'center' },
  note: { color: '#5d6a70', fontSize: 14, marginTop: 8, textAlign: 'center' },
  retry: { backgroundColor: '#c94d24', borderRadius: 14, marginTop: 18, paddingHorizontal: 22, paddingVertical: 14 },
  retryText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  back: { marginTop: 10, padding: 12 },
  backText: { color: '#16766f', fontSize: 15, fontWeight: '800' },
});
