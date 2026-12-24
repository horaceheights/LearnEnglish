import { ClerkProvider, useAuth } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { resourceCache } from '@clerk/expo/resource-cache';
import { useHostedAuth } from '@clerk/expo/hosted-auth';
import { getNativeAuthRedirectUrl } from '../nativeAuthRedirect';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';
import { LaunchScreen, useLaunchHold } from './LaunchScreen';
import { WelcomeScreen } from './WelcomeScreen';
import { LegacyProgressImportDialog } from './LegacyProgressImportDialog';
import { getAccountSnapshot, getLessons } from '../api';
import { getAccountSession, setAccountSession, setAccessTokenProvider } from '../accountSession';
import { acceptAccountSnapshot, accountCheckpoints, synchronizeAccount, subscribeAccountSync } from '../accountSync';
import { useConnectivity } from '../hooks/useConnectivity';
import { progressScope } from '../accountSession';
import { importLegacyAccount } from '../legacyAccountImport';
import { lessonResults } from '../localLessonResults';
import { loadLocalProfile } from '../profile';
import type { AccountSnapshot } from '../accountSyncStore';
import { DEFAULT_PROFILE } from '../profile';
import type { LearnerProfile } from '../types';
import { deviceHelpLanguage } from '../learnerLanguages';
import { colors, minTouchTarget, spacing } from '../theme';
import { AppText } from '../ui';
import { ui } from '../uiText';

type Props = { children: (profile: LearnerProfile, signOut: () => Promise<void>) => ReactNode };
const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;

function Gate({ children }: Props) {
  const { isLoaded, isSignedIn, userId, getToken, signOut } = useAuth();
  const { startHostedAuth } = useHostedAuth();
  const [snapshot, setSnapshot] = useState<AccountSnapshot | null>(null);
  const [error, setError] = useState('');
  // Opening Clerk's sign-in and loading the account overlap: Clerk activates the session
  // before startHostedAuth returns. Each keeps its own state, so the end of one never
  // presents the other, still running, as a failed load.
  const [busy, setBusy] = useState(false);
  const [restoreFailed, setRestoreFailed] = useState(false);
  const launchHeld = useLaunchHold();
  const [legacyProfile, setLegacyProfile] = useState<LearnerProfile | null>(null);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const importPending = useRef<object | null>(null);
  const identity = useRef(userId); identity.current = userId;
  const tokenProvider = useRef(getToken); tokenProvider.current = getToken;
  const isOffline = useConnectivity();
  // Before a help language is chosen, account screens follow the device (2026-11-28).
  const lang = deviceHelpLanguage();
  const restore = useCallback(async () => {
    if (!isSignedIn || !userId) return;
    setRestoreFailed(false); setError('');
    try {
      setAccessTokenProvider(() => tokenProvider.current());
      const next = await getAccountSnapshot();
      if (identity.current !== userId) return;
      await acceptAccountSnapshot(next);
      if (identity.current !== userId) return;
      await AsyncStorage.setItem(`spanglish-account-v1:${userId}`, JSON.stringify(next));
      if (identity.current !== userId) return;
      setSnapshot(next);
      const legacy = await loadLocalProfile();
      if (identity.current !== userId) return;
      if (legacy && legacy.userId !== next.user.id) {
        const marker = JSON.parse(await AsyncStorage.getItem(`spanglish-legacy-account-import-v1:${legacy.userId || legacy.displayName.trim().toLowerCase()}`) || 'null');
        if (identity.current !== userId) return;
        if (!marker?.complete) setLegacyProfile(legacy);
      }
    } catch (cause) {
      if (identity.current !== userId) return;
      // Cached data is accessible only for Clerk's restored identity, never by name.
      try {
        const raw = await AsyncStorage.getItem(`spanglish-account-v1:${userId}`);
        if (identity.current !== userId) return;
        if (raw && !(cause as { status?: number }).status) {
          const cached = JSON.parse(raw) as AccountSnapshot;
          await acceptAccountSnapshot(cached);
          if (identity.current !== userId) return;
          setSnapshot(cached);
        }
      } catch { /* Unusable saved data: the retry screen below still opens. */ }
      if (identity.current !== userId) return;
      setError(cause instanceof Error ? cause.message : ui(lang, 'No pudimos cargar tu cuenta.'));
      setRestoreFailed(true);
    }
  }, [isSignedIn, userId]);
  useEffect(() => {
    setSnapshot(null); setLegacyProfile(null); setAccountSession(null); setRestoreFailed(false);
    setImportError(''); setImporting(false); importPending.current = null;
    if (!isSignedIn) { setAccessTokenProvider(null); return; }
    void restore();
    return () => { setAccessTokenProvider(null); setAccountSession(null); };
  }, [isSignedIn, restore]);
  useEffect(() => {
    if (!snapshot) return;
    const stop = subscribeAccountSync((next, cause) => {
      if (cause) setError(ui(lang, 'Tu progreso queda guardado aquí. {reason}', { reason: cause.message }));
      else if (next) {
        if (next.profileVersion < (getAccountSession()?.profileVersion || 0)) return;
        setError(''); setSnapshot(next);
        void AsyncStorage.setItem(`spanglish-account-v1:${userId}`, JSON.stringify(next));
      }
    });
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void synchronizeAccount().catch(cause => setError(cause.message));
    });
    const interval = setInterval(() => { if (AppState.currentState === 'active') void synchronizeAccount().catch(() => undefined); }, 30000);
    if (!isOffline) void synchronizeAccount().catch(() => undefined);
    return () => { subscription.remove(); stop(); clearInterval(interval); };
  }, [!!snapshot, userId, isOffline]);
  const leave = async () => { await signOut(); setSnapshot(null); setAccountSession(null); };
  const importPreviousProgress = () => {
    if (!legacyProfile || !snapshot || importPending.current) return;
    const operation = {};
    importPending.current = operation; setImporting(true); setImportError('');
    const previous = legacyProfile;
    const accountId = snapshot.user.id;
    const scope = progressScope(accountId);
    const checkIdentity = () => {
      if (importPending.current !== operation || identity.current !== userId || progressScope(accountId) !== scope) throw new Error(ui(lang, 'La cuenta cambió. Inténtalo otra vez.'));
    };
    void getLessons().then(lessons => {
      checkIdentity();
      return importLegacyAccount(AsyncStorage, previous, accountId, lessons,
        result => { checkIdentity(); return lessonResults.save(result); },
        (lessonId, run) => { checkIdentity(); return accountCheckpoints.save(scope, lessonId, run); });
    }).then(() => {
      if (importPending.current !== operation || identity.current !== userId) return;
      setLegacyProfile(null);
      return synchronizeAccount().catch(cause => {
        if (importPending.current === operation && identity.current === userId) setError(ui(lang, 'Tu progreso queda guardado aquí. {reason}', { reason: cause.message }));
      });
    }).catch(cause => {
      if (importPending.current === operation && identity.current === userId) setImportError(cause instanceof Error ? cause.message : ui(lang, 'No pudimos importar tu progreso. Inténtalo otra vez.'));
    }).finally(() => {
      if (importPending.current !== operation) return;
      importPending.current = null; setImporting(false);
    });
  };
  // The launch screen carries on here, so the cold start is one continuous scene (2026-12-05).
  // Signed in without an account yet means it is loading, until its load really fails.
  if (!isLoaded || (!snapshot && (isSignedIn ? !restoreFailed : busy))) return <LaunchScreen label={ui(lang, 'Preparando tu cuenta…')} />;
  if (isSignedIn && snapshot) return <View style={styles.signedIn}>
    {error ? <Pressable accessibilityRole="button" onPress={() => void restore()} style={styles.notice}><AppText color={colors.status.error} variant="label">{ui(lang, '{error} Toca para reintentar.', { error })}</AppText></Pressable> : null}
    <LegacyProgressImportDialog lang={lang} visible={!!legacyProfile} previousName={legacyProfile?.displayName || ''}
      accountName={snapshot.user.display_name === 'Student' ? '' : snapshot.user.display_name} importing={importing} error={importError}
      onImport={importPreviousProgress} onSkip={() => { if (!importPending.current) { setLegacyProfile(null); setImportError(''); } }} />
    {children({ ...DEFAULT_PROFILE, ...snapshot.user.profile, userId: snapshot.user.id,
      displayName: snapshot.user.display_name, qaAccess: snapshot.qaAccess }, leave)}
  </View>;
  const open = async (mode: 'sign-in' | 'sign-up') => {
    setBusy(true); setError('');
    try { await startHostedAuth({ mode, redirectUrl: getNativeAuthRedirectUrl() }); }
    catch { setError(ui(lang, 'No pudimos abrir el acceso a tu cuenta. Inténtalo otra vez.')); }
    finally { setBusy(false); }
  };
  // The welcome screen waits for the opening to play through, like the course home.
  if (launchHeld) return <LaunchScreen />;
  // Signed out, a person meets the welcome screen: "Empezar" creates an account and
  // "Ya tengo una cuenta" signs in. Signed in with an account that did not load, the
  // same screen offers retry and sign out.
  return <WelcomeScreen error={error} lang={lang} restoreFailed={!!isSignedIn} onLogoPress={() => setError('')}
    onPrimary={() => isSignedIn ? void restore() : void open('sign-up')}
    onSecondary={() => isSignedIn ? void leave() : void open('sign-in')} />;
}

export function AccountGate(props: Props) {
  if (!publishableKey) return <View style={styles.page}><AppText align="center">{ui(deviceHelpLanguage(), 'El acceso a cuentas todavía no está disponible. Inténtalo más tarde.')}</AppText></View>;
  return <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache} __experimental_resourceCache={resourceCache}><Gate {...props} /></ClerkProvider>;
}

const styles = StyleSheet.create({
  signedIn: { flex: 1 },
  notice: { justifyContent: 'center', minHeight: minTouchTarget, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  page: { backgroundColor: colors.surface.page, flex: 1, gap: spacing.xl, justifyContent: 'center', padding: spacing.xl },
});
