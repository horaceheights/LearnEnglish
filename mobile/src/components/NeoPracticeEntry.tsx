import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { getLessonProgress } from '../api';
import { localResultProgress, mergeCourseProgress } from '../lessonResult';
import { lessonResults } from '../localLessonResults';
import { neoLink, neoStatus } from '../neoApi';
import { neoMicrophoneAllowed, neoWebViewInstalled } from '../neoWebView';
import { NEO_COPY, neoCanStart, neoCountLine, neoLockedLine, neoText, neoUnitNumber, neoUnitProgress, neoVisible, type NeoStatus } from '../neoPractice';
import { colors, radii, spacing } from '../theme';
import { AppText, Button, Card, Chip, ProgressBar } from '../ui';
import { spanishOrEnglish } from '../uiText';
import { useUiLanguage } from '../uiLanguage';

type UnitProgress = ReturnType<typeof neoUnitProgress>;
type Props = { unitId: string; disabled: boolean; unitProgress: UnitProgress; onOpen?: () => void };
/**
 * Neo entry: every channel and every account (user, 2026-12-07), whenever the server says Neo is available.
 * Until the unit is finished the card stays visible but locked, and a gold panel above the
 * button says why and how much is left (user, 2026-12-29).
 */
export function NeoPracticeEntry({ unitId, disabled, unitProgress, onOpen }: Props) {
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
  const locked = unitProgress.finished ? '' : neoText(copy.locked, values);
  const lockedLine = locked && neoLockedLine(unitProgress, copy);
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
    {locked ? <View style={styles.locked}>
      <View style={styles.lockedTop}>
        <Ionicons color={colors.action.ink} name="lock-closed" size={20} />
        <AppText color={colors.action.ink} style={styles.lockedTitle} variant="heading">{locked}</AppText>
      </View>
      <ProgressBar accessibilityLabel={lockedLine} color={colors.status.warning} height={10} style={styles.lockedTrack}
        value={unitProgress.done / Math.max(1, unitProgress.total)} />
      <AppText variant="bodyStrong">{lockedLine}</AppText>
    </View> : null}
    <Button accessibilityHint={locked ? `${locked}. ${lockedLine}` : undefined} disabled={disabled || opening || Boolean(locked) || !neoCanStart(status)} icon={locked ? 'lock-closed' : 'call'} label={opening ? copy.opening : copy.button} onPress={() => { void open(); }} variant="tonal" />
    {locked ? null : <AppText color={colors.ink.muted} variant="caption">{[neoCountLine(status, copy), copy.note].filter(Boolean).join(' ')}</AppText>}
    {Screen ? <Screen url={page} title={neoText(copy.title, values)} onClose={close} /> : null}
    {error ? <AppText color={colors.ink.secondary} variant="caption">{copy.error}</AppText> : null}
  </Card>;
}

type AfterLessonProps = Omit<Props, 'unitProgress'> & { userId: string; lessonId: string; lessonIds: string[]; unlocked: boolean };
/** After the unit's last lesson: Neo appears only when that lesson finished the unit; Engine QA skips the check. */
export function NeoAfterUnit({ userId, lessonId, lessonIds, unlocked, ...entry }: AfterLessonProps) {
  const [unitProgress, setUnitProgress] = useState<UnitProgress | null>(null);
  const unit = lessonIds.join('|');
  useEffect(() => {
    if (unlocked) return;
    let current = true;
    void Promise.all([getLessonProgress(userId).catch(() => []), lessonResults.list(userId)]).then(([remote, local]) => {
      // The lesson just passed counts even before its result is saved.
      const progress = { ...mergeCourseProgress(remote, localResultProgress(local)), [lessonId]: { passed: true } };
      if (current) setUnitProgress(neoUnitProgress(unit.split('|'), progress));
    }).catch(() => undefined);
    return () => { current = false; };
  }, [lessonId, unit, unlocked, userId]);
  const shown = unlocked ? { done: lessonIds.length, total: lessonIds.length, finished: true } : unitProgress;
  return shown?.finished ? <NeoPracticeEntry {...entry} unitProgress={shown} /> : null;
}
const styles = StyleSheet.create({
  card: { gap: spacing.sm, marginVertical: spacing.md, width: '100%' },
  locked: { backgroundColor: colors.tint.gold, borderColor: colors.status.warning, borderRadius: radii.md, borderWidth: 2, gap: spacing.sm, padding: spacing.md },
  lockedTop: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm },
  lockedTitle: { flex: 1, minWidth: 0 },
  lockedTrack: { backgroundColor: colors.surface.card },
});
