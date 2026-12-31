import { Component, type ErrorInfo, type ReactNode, useEffect, useState } from 'react';
import {
  Alert,
  AppState,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Updates from 'expo-updates';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { BackNavigation } from './src/backNavigation';
import { ConnectivityBanner } from './src/components/ConnectivityBanner';
import { AccountGate } from './src/components/AccountGate';
import { BundledLessonImagesGate } from './src/components/BundledLessonImagesGate';
import { LessonContentGate } from './src/components/LessonContentGate';
import { LessonPracticeFrame } from './src/components/LessonPracticeFrame';
import { ReminderOffer } from './src/components/ReminderOffer';
import { LaunchScreen, useLaunchHold } from './src/components/LaunchScreen';
import { rememberLaunchLanguage } from './src/launchSound';
import {
  addDiagnosticBreadcrumb,
  captureDiagnosticError,
  getDiagnosticContext,
  setDiagnosticContext,
  type DiagnosticContext,
} from './src/diagnostics';
import { saveLearnerProfile } from './src/api';
import { practiceDays, synchronizeAccount } from './src/accountSync';
import { progressScope } from './src/accountSession';
import { practiceWeek, type PracticeWeek } from './src/practiceTime';
import { autoDownloadStudied } from './src/contentDownloads';
import {
  activeLearnerLanguage,
  deviceHelpLanguage,
  learnerLanguageFor,
  learnerLanguages,
  needsOnboarding,
  withLearnerLanguage,
} from './src/learnerLanguages';
import { clearLocalProfile, persistProfile, profileFromUser } from './src/profile';
import { CourseScreen } from './src/screens/CourseScreen';
import { EngineQAScreen, saveQaLocation } from './src/screens/EngineQAScreen';
import { LessonScreen } from './src/screens/LessonScreen';
import { LanguageMenuScreen } from './src/screens/LanguageMenuScreen';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { UiLanguageContext, helpLanguageForLesson, targetLanguageForLesson, type UiLanguage } from './src/uiLanguage';
import type { TargetLanguage } from './src/uiText';
import { useConnectivity } from './src/hooks/useConnectivity';
import { usePracticeReminders } from './src/hooks/usePracticeReminders';
import { serverReminders } from './src/reminders/phoneRegistration';
import { syncLocalLessonResults } from './src/localLessonResults';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { WelcomeVideoScreen } from './src/screens/WelcomeVideoScreen';
import { useAppFonts } from './src/theme/fonts';
import type { LearnerProfile } from './src/types';
import { ScreenTransition } from './src/ui/ScreenTransition';
import { LanguageThemeProvider } from './src/ui/LanguageTheme';
import {
  canUseEasUpdates,
  consumeCompletedUpdateMessage,
  saveUpdateReceiptBeforeReload,
} from './src/updates';
import { welcomeLanguage } from './src/welcomeVideo';

type Screen =
  | { name: 'course' }
  | { name: 'lesson'; lessonId: string; initialCardIndex?: number; previouslyCompleted?: boolean; qaMode?: boolean }
  | { name: 'profile' }
  | { name: 'qa' }
  | { name: 'add-language' }
  | { name: 'languages' }
  | { name: 'welcome'; replay: boolean };


class AppErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null; diagnostic: DiagnosticContext }
> {
  state: { error: Error | null; diagnostic: DiagnosticContext } = { diagnostic: {}, error: null };

  static getDerivedStateFromError(error: Error) {
    return { diagnostic: getDiagnosticContext(), error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    captureDiagnosticError(error, 'render_error', {
      component_stack: info.componentStack || 'unavailable',
    });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <SafeAreaView style={styles.crashPage}>
        <View style={styles.crashPanel}>
          <Text style={styles.crashTitle}>Neoglot encontró un error</Text>
          <Text style={styles.crashText}>{this.state.error.message}</Text>
          {this.state.diagnostic.lessonId ? (
            <View style={styles.diagnosticPanel}>
              <Text style={styles.diagnosticTitle}>CONTEXTO DE DIAGNÓSTICO</Text>
              <Text style={styles.diagnosticText}>
                {this.state.diagnostic.lessonId} · tarjeta {(this.state.diagnostic.cardIndex ?? 0) + 1}/
                {this.state.diagnostic.totalCards ?? '?'}
              </Text>
              <Text style={styles.diagnosticText}>
                {this.state.diagnostic.stage || 'Etapa desconocida'} · QA {this.state.diagnostic.qaMode ? 'ON' : 'OFF'}
              </Text>
              <Text numberOfLines={2} style={styles.diagnosticPrompt}>
                {this.state.diagnostic.prompt}
              </Text>
              <Text style={styles.diagnosticText}>
                v{Updates.runtimeVersion || '1.6.0'} · {Updates.updateId?.slice(0, 8) || 'embedded'}
              </Text>
            </View>
          ) : null}
          <Pressable accessibilityRole="button" onPress={() => void Updates.reloadAsync()} style={styles.crashButton}>
            <Text style={styles.crashButtonText}>Reiniciar la app</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }
}

function AppContent({ accountProfile, signOut }: { accountProfile: LearnerProfile; signOut: () => Promise<void> }) {
  const [profile, setProfile] = useState<LearnerProfile>(accountProfile);
  const [screen, setScreen] = useState<Screen>({ name: 'course' });
  const isRestoring = false;
  const launchHeld = useLaunchHold();
  const isOffline = useConnectivity();

  useEffect(() => {
    if (!profile?.userId || isOffline) return;
    const userId = profile.userId;
    const sync = () => { void syncLocalLessonResults(userId).catch(() => undefined); };
    sync();
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') sync(); });
    return () => subscription.remove();
  }, [isOffline, profile?.userId]);

  // A snapshot fetched before a language choice was saved must not undo it.
  useEffect(() => {
    setProfile(current => needsOnboarding(accountProfile) && !needsOnboarding(current)
      ? { ...accountProfile, languages: current.languages, activeTarget: current.activeTarget }
      : accountProfile);
  }, [accountProfile]);
  const [qaHelpLanguage, setQaHelpLanguage] = useState<UiLanguage | null>(null);
  const activeLanguage = activeLearnerLanguage(profile);
  // The next cold start says its welcome in the language studied now.
  useEffect(() => {
    if (activeLanguage) rememberLaunchLanguage(activeLanguage.target);
  }, [activeLanguage?.target]);
  // Multilingual phase 4 (2026-11-29): copy the studied languages' packs from the
  // app into the device store once, offline, before the bundle stops carrying them.
  const studiedKey = learnerLanguages(profile).map(entry => entry.target).join(',');
  useEffect(() => {
    if (!studiedKey) return;
    // Studied languages download on Wi-Fi in the background (phase 4, PR 4, 2026-11-29).
    return autoDownloadStudied(studiedKey.split(',') as TargetLanguage[]);
  }, [studiedKey]);
  // This week's goal for the active language, refreshed whenever the home returns.
  const [week, setWeek] = useState<PracticeWeek | null>(null);
  useEffect(() => {
    if (screen.name !== 'course' || !activeLanguage || !profile.userId) return;
    let cancelled = false;
    const refresh = () => practiceDays.load(progressScope(profile.userId!))
      .then(entries => { if (!cancelled) setWeek(practiceWeek(entries, activeLanguage)); }).catch(() => undefined);
    void refresh();
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    return () => { cancelled = true; subscription.remove(); };
  }, [activeLanguage?.target, activeLanguage?.dailyMinutes, activeLanguage?.daysPerWeek, profile.userId, screen.name]);

  // Practice reminders on this phone (user decision 2026-12-23).
  const practiceReminders = usePracticeReminders(profile.userId, activeLanguage, screen.name === 'course' && !launchHeld);

  // Languages, help language and goal live in the account profile (2026-11-28).
  const saveLanguages = async (nextProfile: LearnerProfile) => {
    const saved = { ...profileFromUser(await saveLearnerProfile(nextProfile)), qaAccess: profile.qaAccess };
    await persistProfile(saved);
    setProfile(saved);
    void synchronizeAccount().catch(() => undefined);
  };

  const leaveAccount = () => {
    practiceReminders.stop();
    void clearLocalProfile();
    void signOut();
    setScreen({ name: 'course' });
  };

  useEffect(() => {
    addDiagnosticBreadcrumb('screen_changed', { screen: screen.name });
    if (screen.name !== 'lesson') {
      setDiagnosticContext({ operation: `screen_${screen.name}` });
    }
  }, [screen]);

  // A cold start that is ready early still shows the whole opening (2026-12-05).
  if (isRestoring || launchHeld) {
    return (
      <LaunchScreen />
    );
  }

  const hasQaAccess = accountProfile.qaAccess === true;

  // Every learner picks a language first; existing learners once (2026-11-28).
  if (!activeLanguage || screen.name === 'add-language') {
    const adding = Boolean(activeLanguage);
    return (
      <ScreenTransition key="onboarding">
      <OnboardingScreen
        initialLanguage={activeLanguage?.help || deviceHelpLanguage()}
        mode={adding ? 'add' : 'first'}
        onCancel={adding ? () => setScreen({ name: 'languages' }) : undefined}
        onSignOut={adding ? undefined : leaveAccount}
        onDone={async (language) => {
          // Neo's welcome plays once, after the first language (user decision 2026-12-30).
          // Set before saving: the home would flash between the last question and Neo.
          const welcome = !adding && welcomeLanguage(language.help);
          if (welcome) setScreen({ name: 'welcome', replay: false });
          await saveLanguages(withLearnerLanguage(profile, language));
          if (!welcome) setScreen({ name: 'course' });
        }}
        profile={profile}
      />
      </ScreenTransition>
    );
  }

  // Each session studies one language (2026-11-29): the flag on the course home
  // leaves it for this menu, where the learner picks a language or adds one.
  if (screen.name === 'languages') {
    return (
      <ScreenTransition key="languages">
      <LanguageMenuScreen
        current={activeLanguage.target}
        lang={activeLanguage.help}
        languages={learnerLanguages(profile)}
        onBack={() => setScreen({ name: 'course' })}
        onAddLanguage={() => setScreen({ name: 'add-language' })}
        onChoose={(target) => {
          setScreen({ name: 'course' });
          if (target === activeLanguage.target) return;
          const switched = { ...profile, activeTarget: target };
          setProfile(switched);
          void saveLanguages(switched).catch(() => undefined);
        }}
      />
      </ScreenTransition>
    );
  }

  const welcome = welcomeLanguage(activeLanguage.help);
  if (screen.name === 'welcome' && welcome) {
    const { replay } = screen;
    return (
      <ScreenTransition key="welcome">
      <WelcomeVideoScreen
        language={welcome}
        learner={activeLanguage}
        onDone={() => setScreen(replay ? { name: 'profile' } : { name: 'course' })}
        replay={replay}
      />
      </ScreenTransition>
    );
  }

  if (screen.name === 'lesson') {
    // A lesson runs in the learner's help language for its target language when
    // the course offers it, else the course's default (2026-11-28); QA may force one.
    const lessonHelp = helpLanguageForLesson(
      screen.lessonId,
      learnerLanguageFor(profile, targetLanguageForLesson(screen.lessonId))?.help,
      screen.qaMode ? qaHelpLanguage : null,
    );
    // Daily goal per language (2026-11-28): learner lessons count toward the lesson's
    // target language; QA checks do not.
    const lessonTarget = screen.qaMode ? null : targetLanguageForLesson(screen.lessonId);
    return (
      <ScreenTransition key={`lesson-${screen.lessonId}`}>
      <UiLanguageContext.Provider value={lessonHelp}>
      <LanguageThemeProvider target={targetLanguageForLesson(screen.lessonId)}>
      <LessonPracticeFrame dailyMinutes={lessonTarget ? learnerLanguageFor(profile, lessonTarget)?.dailyMinutes : undefined}
        lang={lessonHelp} onGoalReached={practiceReminders.goalReached} target={lessonTarget} userId={profile.userId}>
      <LessonContentGate key={`gate-${screen.lessonId}`} lang={lessonHelp} lessonId={screen.lessonId}
        onExit={() => setScreen(screen.qaMode ? { name: 'qa' } : { name: 'course' })}>
      <LessonScreen
        key={screen.lessonId}
        initialCardIndex={screen.initialCardIndex}
        lessonId={screen.lessonId}
        onExit={() => setScreen(screen.qaMode ? { name: 'qa' } : { name: 'course' })}
        onHome={() => setScreen({ name: 'course' })}
        onNext={(lessonId) => setScreen({ name: 'lesson', lessonId })}
        onQaLesson={(lessonId) => {
          // The QA hub reopens on the lesson the tester skipped to.
          void saveQaLocation({ cardIndex: 0, lessonId }).catch(() => undefined);
          setScreen({ initialCardIndex: 0, lessonId, name: 'lesson', qaMode: true });
        }}
        previouslyCompleted={screen.previouslyCompleted}
        profile={profile}
        qaMode={screen.qaMode}
      />
      </LessonContentGate>
      </LessonPracticeFrame>
      </LanguageThemeProvider>
      </UiLanguageContext.Provider>
      </ScreenTransition>
    );
  }

  if (screen.name === 'profile') {
    return (
      <ScreenTransition key="profile">
      <ProfileScreen
        lang={activeLanguage.help}
        onSaveLanguages={saveLanguages}
        reminders={practiceReminders.reminders}
        onWatchWelcome={welcome ? () => setScreen({ name: 'welcome', replay: true }) : undefined}
        onCancel={() => setScreen({ name: 'course' })}
        onSaved={(nextProfile) => {
          setProfile(nextProfile);
        }}
        onDeleted={() => {
          practiceReminders.stop(true);
          void clearLocalProfile();
          void signOut();
          setScreen({ name: 'course' });
        }}
        profile={profile}
      />
      </ScreenTransition>
    );
  }

  if (screen.name === 'qa' && hasQaAccess) {
    return (
      <ScreenTransition key="qa">
      <EngineQAScreen
        helpLanguage={qaHelpLanguage}
        onHelpLanguageChange={setQaHelpLanguage}
        onExit={() => setScreen({ name: 'course' })}
        onOpenCard={(lessonId, initialCardIndex) =>
          setScreen({ initialCardIndex, lessonId, name: 'lesson', qaMode: true })}
      />
      </ScreenTransition>
    );
  }

  return (
    <ScreenTransition key="course">
    <CourseScreen
      activeTarget={activeLanguage.target}
      helpLanguage={activeLanguage.help}
      practiceWeek={week}
      onOpenLanguageMenu={() => setScreen({ name: 'languages' })}
      onHome={() => setScreen({ name: 'course' })}
      onSignOut={leaveAccount}
      onOpenLesson={(lessonId, previouslyCompleted) => setScreen({ lessonId, name: 'lesson', previouslyCompleted })}
      onOpenQA={hasQaAccess ? () => setScreen({ name: 'qa' }) : undefined}
      onViewProfile={() => setScreen({ name: 'profile' })}
      profile={profile}
    />
    {practiceReminders.offered && practiceReminders.reminders ? (
      <LanguageThemeProvider target={activeLanguage.target}>
        <ReminderOffer initial={practiceReminders.reminders.settings} lang={activeLanguage.help}
          onChoose={practiceReminders.reminders.change} />
      </LanguageThemeProvider>
    ) : null}
    </ScreenTransition>
  );
}

function StartupUpdateGate({ children }: { children: ReactNode }) {
  const [isCheckingForUpdate, setIsCheckingForUpdate] = useState(canUseEasUpdates);

  useEffect(() => {
    if (!canUseEasUpdates) return;

    let isMounted = true;

    const applyAvailableUpdate = async () => {
      let completedUpdateMessage: string | null = null;
      try {
        completedUpdateMessage = await consumeCompletedUpdateMessage();
        addDiagnosticBreadcrumb('startup_update_check');
        const update = await Updates.checkForUpdateAsync();
        if (!update.isAvailable) return;

        addDiagnosticBreadcrumb('startup_update_download');
        const fetchedUpdate = await Updates.fetchUpdateAsync();
        if (!fetchedUpdate.isNew) return;
        await saveUpdateReceiptBeforeReload(fetchedUpdate.manifest.id);
        addDiagnosticBreadcrumb('startup_update_reload');
        await Updates.reloadAsync();
      } catch (error) {
        captureDiagnosticError(error, 'startup_update');
      } finally {
        if (isMounted) {
          setIsCheckingForUpdate(false);
          if (completedUpdateMessage) {
            Alert.alert('Actualización completada', completedUpdateMessage);
          }
        }
      }
    };

    void applyAvailableUpdate();
    return () => {
      isMounted = false;
    };
  }, []);

  if (isCheckingForUpdate) {
    return (
      <LaunchScreen />
    );
  }

  return children;
}

export default function App() {
  // Design-system typeface (2026-11-30): screens render once its faces are
  // registered, so no text flashes in the system font. A failed load still opens the app.
  const fontsReady = useAppFonts();
  // A phone that signed out offline still has to stop its server reminders (2026-12-30).
  useEffect(() => {
    void serverReminders.retryRemoval();
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') void serverReminders.retryRemoval(); });
    return () => subscription.remove();
  }, []);
  return (
    <SafeAreaProvider>
      <BackNavigation style={styles.appFrame}>
        <ConnectivityBanner />
        {fontsReady ? (
          <AppErrorBoundary>
            <StartupUpdateGate>
              <BundledLessonImagesGate>
                <AccountGate>{(profile, signOut) => <AppContent key={profile.userId} accountProfile={profile} signOut={signOut} />}</AccountGate>
              </BundledLessonImagesGate>
            </StartupUpdateGate>
          </AppErrorBoundary>
        ) : (
          <LaunchScreen textReady={false} />
        )}
      </BackNavigation>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  appFrame: { backgroundColor: '#fbf7ef', flex: 1 },
  crashPage: { backgroundColor: '#fbf7ef', flex: 1, justifyContent: 'center', padding: 24 },
  crashPanel: { backgroundColor: '#fff', borderColor: '#e7ded0', borderRadius: 22, borderWidth: 1, padding: 22 },
  crashTitle: { color: '#24333a', fontSize: 22, fontWeight: '900', textAlign: 'center' },
  crashText: { color: '#a34842', fontSize: 13, lineHeight: 19, marginTop: 12, textAlign: 'center' },
  diagnosticPanel: { backgroundColor: '#f4eff8', borderRadius: 13, marginTop: 14, padding: 11 },
  diagnosticTitle: { color: '#76559e', fontSize: 8, fontWeight: '900', letterSpacing: 0.8 },
  diagnosticText: { color: '#4d4353', fontSize: 11, fontWeight: '800', marginTop: 3 },
  diagnosticPrompt: { color: '#6e626f', fontSize: 10, lineHeight: 14, marginTop: 4 },
  crashButton: { alignItems: 'center', backgroundColor: '#c94d24', borderRadius: 14, marginTop: 18, padding: 14 },
  crashButtonText: { color: '#fff', fontSize: 15, fontWeight: '900' },
});
