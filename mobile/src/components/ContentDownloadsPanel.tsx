import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ContentDownloadError } from '../courseContent';
import { deleteLanguage, downloadLanguage, downloadProgress, languageStatus } from '../contentDownloads';
import { formatMegabytes } from '../contentPlan';
import { LANGUAGE_FLAGS, LANGUAGE_NATIVE_NAMES } from '../learnerLanguages';
import { colors, radii, spacing } from '../theme';
import { AppText, Button, Card } from '../ui';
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
    <Card style={styles.panel}>
      <AppText variant="heading">{ui(lang, 'Descargas')}</AppText>
      <AppText color={colors.ink.secondary} variant="label">{ui(lang, 'Las fotos de cada idioma se descargan solo con Wi-Fi. La primera unidad ya viene en la app.')}</AppText>
      {targets.map(target => {
        const { total, stored, ready, running } = languageStatus(target);
        if (!total) return null;
        const busy = running && progress?.target === target ? progress : null;
        return (
          <View key={target} style={styles.row}>
            <View style={styles.flagTile}><AppText variant="title">{LANGUAGE_FLAGS[target]}</AppText></View>
            <View style={styles.copy}>
              <AppText variant="bodyStrong">{LANGUAGE_NATIVE_NAMES[target]}</AppText>
              <AppText color={colors.ink.secondary} variant="caption">{busy
                ? ui(lang, 'Descargando {done} de {total}…', { done: busy.done, total: busy.total })
                : ready ? ui(lang, 'Descargado · {size}', { size: formatMegabytes(total) })
                  : ui(lang, '{stored} de {size} descargados', { stored: formatMegabytes(stored), size: formatMegabytes(total) })}</AppText>
            </View>
            {running ? <ActivityIndicator color={colors.teal[600]} /> : (
              <View style={styles.actions}>
                {!ready ? <Button label={ui(lang, 'Descargar')} onPress={() => download(target, false)} variant="ghost" /> : null}
                {qa ? <Button label={ui(lang, 'Volver a descargar')} onPress={() => download(target, true)} variant="ghost" /> : null}
                {stored > 0 ? (
                  <Button label={ui(lang, 'Borrar')} onPress={() => deleteLanguage(target, studied, qa)} style={styles.remove} variant="destructive" />
                ) : null}
              </View>
            )}
          </View>
        );
      })}
      {message ? <AppText accessibilityLiveRegion="polite" color={colors.status.error} variant="label">{message}</AppText> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  panel: { gap: spacing.sm },
  row: { alignItems: 'center', borderTopColor: colors.line.soft, borderTopWidth: 1, flexDirection: 'row', gap: spacing.md, paddingTop: spacing.md },
  flagTile: {
    alignItems: 'center', backgroundColor: colors.surface.sunken, borderRadius: radii.pill,
    height: 40, justifyContent: 'center', width: 40,
  },
  copy: { flex: 1, gap: 2, minWidth: 0 },
  actions: { alignItems: 'flex-end', gap: spacing.xs },
  remove: { alignSelf: 'flex-end' },
});
