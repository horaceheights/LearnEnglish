import { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet } from 'react-native';
import * as Updates from 'expo-updates';
import * as WebBrowser from 'expo-web-browser';
import { neoLink, neoStatus } from '../neoApi';
import { NEO_COPY, neoCanStart, neoText, neoUnitNumber, neoVisible, type NeoStatus } from '../neoPractice';
import { colors, spacing } from '../theme';
import { AppText, Button, Card, Chip } from '../ui';
import { spanishOrEnglish } from '../uiText';
import { useUiLanguage } from '../uiLanguage';

type Props = { unitId: string; disabled: boolean; onOpen?: () => void };
/** Neo pilot entry: Preview only, and only for an account the server allows. Opens the Neo page in a browser tab. */
export function NeoPracticeEntry({ unitId, disabled, onOpen }: Props) {
  const copy = NEO_COPY[spanishOrEnglish(useUiLanguage())];
  const [status, setStatus] = useState<NeoStatus | null>(null);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState(false);
  const preview = Updates.channel === 'preview';
  const refresh = useCallback(() => {
    if (preview && !disabled) neoStatus(unitId).then(setStatus).catch(() => undefined);
  }, [preview, disabled, unitId]);
  useEffect(() => {
    if (!preview) return undefined;
    refresh();
    // The browser tab returns here; the week's count may have changed.
    const listener = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => listener.remove();
  }, [preview, refresh]);
  if (!preview || !neoVisible(status)) return null;
  const values = { n: neoUnitNumber(unitId), remaining: status!.remaining, limit: status!.limit };
  const open = async () => {
    setOpening(true); setError(false);
    try {
      const url = await neoLink(unitId);
      onOpen?.();
      await WebBrowser.openBrowserAsync(url);
    } catch { setError(true); } finally { setOpening(false); refresh(); }
  };
  return <Card style={styles.card}>
    <Chip label={copy.chip} tone="success" />
    <AppText accessibilityRole="header" variant="title">{neoText(copy.title, values)}</AppText>
    <AppText color={colors.ink.secondary}>{copy.body}</AppText>
    <Button disabled={disabled || opening || !neoCanStart(status)} label={opening ? copy.opening : copy.button} onPress={() => { void open(); }} variant="tonal" />
    <AppText color={colors.ink.muted} variant="caption">{neoText(neoCanStart(status) ? copy.left : copy.none, values)} {copy.note}</AppText>
    {error ? <AppText color={colors.ink.secondary} variant="caption">{copy.error}</AppText> : null}
  </Card>;
}
const styles = StyleSheet.create({ card: { gap: spacing.sm, marginVertical: spacing.md, width: '100%' } });
