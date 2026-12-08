import { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { neoLink, neoStatus } from '../neoApi';
import { neoMicrophoneAllowed, neoWebViewInstalled } from '../neoWebView';
import { NEO_COPY, neoCanStart, neoCountLine, neoText, neoUnitNumber, neoVisible, type NeoStatus } from '../neoPractice';
import { colors, spacing } from '../theme';
import { AppText, Button, Card, Chip } from '../ui';
import { spanishOrEnglish } from '../uiText';
import { useUiLanguage } from '../uiLanguage';

type Props = { unitId: string; disabled: boolean; onOpen?: () => void };
/** Neo entry: every channel and every account (user, 2026-12-07), whenever the server says Neo is available. */
export function NeoPracticeEntry({ unitId, disabled, onOpen }: Props) {
  const help = useUiLanguage();
  const copy = NEO_COPY[spanishOrEnglish(help)];
  const [status, setStatus] = useState<NeoStatus | null>(null);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState(false);
  const [page, setPage] = useState('');
  const refresh = useCallback(() => {
    if (!disabled) neoStatus(unitId).then(setStatus).catch(() => undefined);
  }, [disabled, unitId]);
  useEffect(() => {
    refresh();
    // The browser tab returns here; the week's count may have changed.
    const listener = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => listener.remove();
  }, [refresh]);
  if (!neoVisible(status)) return null;
  const values = { n: neoUnitNumber(unitId) };
  const open = async () => {
    setOpening(true); setError(false);
    try {
      const url = await neoLink(unitId, help);
      onOpen?.();
      // Inside the app on builds that carry the web view; otherwise the browser tab.
      if (neoWebViewInstalled() && await neoMicrophoneAllowed()) setPage(url);
      else await WebBrowser.openBrowserAsync(url);
    } catch { setError(true); } finally { setOpening(false); refresh(); }
  };
  const close = () => { setPage(''); refresh(); };
  const Screen = page ? (require('./NeoPracticeScreen') as typeof import('./NeoPracticeScreen')).NeoPracticeScreen : null;
  return <Card style={styles.card}>
    <Chip label={copy.chip} tone="success" />
    <AppText accessibilityRole="header" variant="title">{neoText(copy.title, values)}</AppText>
    <AppText color={colors.ink.secondary}>{copy.body}</AppText>
    <Button disabled={disabled || opening || !neoCanStart(status)} icon="call" label={opening ? copy.opening : copy.button} onPress={() => { void open(); }} variant="tonal" />
    <AppText color={colors.ink.muted} variant="caption">{[neoCountLine(status, copy), copy.note].filter(Boolean).join(' ')}</AppText>
    {Screen ? <Screen url={page} title={neoText(copy.title, values)} onClose={close} /> : null}
    {error ? <AppText color={colors.ink.secondary} variant="caption">{copy.error}</AppText> : null}
  </Card>;
}
const styles = StyleSheet.create({ card: { gap: spacing.sm, marginVertical: spacing.md, width: '100%' } });
