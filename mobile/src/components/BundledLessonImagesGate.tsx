import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { keepBundledSounds } from '../bundledSounds';
import { captureDiagnosticError } from '../diagnostics';
import { preparePackedLessonImages } from '../packedLessonImages';
import { deviceHelpLanguage } from '../learnerLanguages';
import { ui } from '../uiText';
import { LaunchScreen } from './LaunchScreen';

export function BundledLessonImagesGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    // Never holds the app: a sound that cannot be kept plays as it did before.
    void keepBundledSounds();
    void preparePackedLessonImages().then(() => {
      if (active) setStatus('ready');
    }).catch(error => {
      captureDiagnosticError(error, 'bundled_images_prepare');
      if (active) setStatus('error');
    });
    return () => { active = false; };
  }, [attempt]);

  if (status === 'ready') return children;
  // Part of the cold start: the launch screen stays up while the pictures are prepared.
  const lang = deviceHelpLanguage();
  if (status === 'loading') return <LaunchScreen label={ui(lang, 'Preparando imágenes…')} />;
  return (
    <View style={styles.page}>
      <Text style={styles.message}>{ui(lang, 'No se pudieron preparar las imágenes. Intenta de nuevo.')}</Text>
      <Pressable accessibilityRole="button" onPress={() => {
        setStatus('loading');
        setAttempt(value => value + 1);
      }} style={styles.retry}>
        <Text style={styles.retryText}>{ui(lang, 'Reintentar')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fbf7ef', padding: 24 },
  message: { color: '#24333a', fontSize: 16, textAlign: 'center' },
  retry: { backgroundColor: '#c94d24', borderRadius: 14, marginTop: 18, padding: 14 },
  retryText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
