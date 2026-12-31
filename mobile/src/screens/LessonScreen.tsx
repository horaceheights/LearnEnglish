import { useBackAction } from '../backNavigation';
import { LevelBadge } from '../components/LevelBadge';
import { lessonLocationLabel, levelLessonLabel, levelTag } from '../lessonLocation';
import { vocabularyParts } from '../lessonVocabulary';
import { awaitingConstructionRetry } from '../constructionTeaching';
import { SentenceConstruction } from '../components/SentenceConstruction';
import { isWordConstruction, sentenceIsCorrect } from '../sentenceConstruction';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Alert,
  AppState,
  BackHandler,
  Easing,
  Image,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  createAudioPlaylist,
  createAudioPlayer,
  preload,
  setAudioModeAsync,
  type AudioSource,
  useAudioPlayer,
  useAudioPlayerStatus,
} from 'expo-audio';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as Updates from 'expo-updates';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  getLesson,
  logCardAttempt,
  startLessonSession,
} from '../api';
import { LessonCardView, textAnswerStackNeedsScroll } from '../components/LessonCardView';
import { LessonResultScreen, LessonGoodbye } from '../components/LessonResultScreen';
import { LessonRetakePrompt } from '../components/LessonRetakePrompt';
import { courseLessonName, newLessonRunId, nextCourseLesson, previousCourseLesson, recoverLessonCard, remainingReviewCards, resultSummary, shouldOfferRetake, type LessonResult } from '../lessonResult';
import { lessonResults, syncLocalLessonResults } from '../localLessonResults';
import canonicalCourse from '../generated/a1-course.json';
import { courseLessonSequence } from '../previewLessons';
import { MissionCompletion } from '../components/MissionCompletion';
import { createDialoguePlaylistController, type DialoguePlaylistStatus } from '../lessonDialoguePlaylist';
import { MissionGameSurface } from '../components/MissionGameSurface';
import { MissionJourney } from '../components/MissionJourney';
import { MissionKickoff } from '../components/MissionKickoff';
import { PlayfulLoading } from '../components/PlayfulLoading';
import { SentenceHelpOverlay } from '../components/SentenceHelpOverlay';
import { LessonTutorSheet } from '../components/LessonTutorSheet';
import { FloatingTutorButton } from '../components/FloatingTutorButton';
import { useLessonTutor } from '../hooks/useLessonTutor';
import { tutorSubmittedAnswer, tutorCardContext, type TutorMissionFocus } from '../lessonTutor';
import { askTutor } from '../tutorApi';
import { HELP_STORAGE_PREFIX, useContextualHelp } from '../hooks/useContextualHelp';
import { completionRetryHelp, isFirstSectionHelpIntroduction, lessonHelpText } from '../lessonHelp';
import { LessonLandscapeRail } from '../components/LessonLandscapeRail';
import { isPhoneLandscape, landscapePromptIsWide } from '../lessonViewportLayout';
import { StageJourney } from '../components/StageJourney';
import { lessonOptionImageSource } from '../lessonImageSources';
import {
  courseAudioAssetVoice,
  hasVisualAudioPlaceholder,
} from '../config';
import {
  findCourseAudioAsset,
  findCourseAudioTurnSequence,
  type CourseAudioTurnPlayback,
} from '../courseAudioSources';
import {
  addDiagnosticBreadcrumb,
  captureDiagnosticError,
  setDiagnosticContext,
  setDiagnosticOperation,
} from '../diagnostics';
import {
  completionEquivalenceFocusWords,
  lessonHeaderPromptText,
  listeningChoiceInstruction,
  lessonStageLabel,
  pronunciationInstruction,
  usesCompactListenInstruction,
  usesCompactRecognizeInstruction,
  usesCompactSpeakInstruction,
} from '../lessonInstructions';
import { isSilentWrittenRecognize, isWrittenRecognize, recognizeAnswerReplayText } from '../lessonPromptPresentation';
import {
  createLessonResumePersistence,
  parseSavedLessonRun,
  type SavedLessonRun,
} from '../lessonResume';
import { accountCheckpoints, loadAccountCheckpoint, scheduleAccountSync } from '../accountSync';
import { getAccountSession, progressScope } from '../accountSession';
import { DictationOffer } from '../components/DictationOffer';
import { DictationSession } from '../components/DictationSession';
import { dictationCameraAvailable } from '../dictation/dictationCamera';
import { pickDictationItems, type DictationItem } from '../dictation/dictationItems';
import { FULL_INVITATIONS } from '../dictation/dictationPreference';
import { dictationPreference } from '../dictation/dictationStore';
import { lessonStageColorForCard } from '../lessonStageTheme';
import { LANGUAGE_FLAGS } from '../learnerLanguages';
import { useLanguageTheme } from '../ui/LanguageTheme';
import { sectionBriefingForBoundary, type SectionBriefing } from '../lessonSectionBriefing';
import { LessonSectionBriefing } from '../components/LessonSectionBriefing';
import { answerReaction, lessonClosing } from '../answerReactions';
import { coachRequest, COACH_UNIT_END, hasLessonEnding, hasLiveCoach } from '../lessonCoach';
import { useLessonCoach } from '../hooks/useLessonCoach';
import type { SectionHostVoice } from '../sectionHost';
import { MissionChapterBreak } from '../components/MissionChapterBreak';
import { missionChapterBreakForAdvance, type MissionChapterBreak as MissionChapterBreakContent } from '../missionChapterBreak';
import {
  cacheCourseAudioAsset,
  cacheLessonAudio,
  lessonAudioAssetSource,
} from '../lessonAudioCache';
import { isMissionLesson, missionChapterProgress } from '../missionExperience';
import { missionFinale, missionVoiceProgress } from '../missionPresentation';
import { missionSuccessSoundEvent, useMissionSoundEffects } from '../missionSoundEffects';
import { useLessonPageTurn } from '../hooks/useLessonPageTurn';
import { LessonPageCurl } from '../components/LessonPageCurl';
import { missionCueOrder } from '../missionTargetInteraction';
import { learnProhibitSign, missionProhibitSign, PROHIBIT_LEAD_MS } from '../prohibitSign';
import { createDecisionPlaybackGate } from '../missionConversationDecision';
import { MissionLandscapeHeader } from '../components/MissionLandscapeHeader';
import {
  prepareCardChoice,
  registerCardAttempt,
  registerCardCompletion,
  shouldWaitForGrammarAnimation,
} from '../lessonProgress';
import { preloadPronunciationAudioWithRetry } from '../pronunciationAudioGate';
import { useConnectivity } from '../hooks/useConnectivity';
import { useLessonAudioReadiness } from '../hooks/useLessonAudioReadiness';
import { AudioConnectionNotice } from '../components/AudioConnectionNotice';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { spanishTranslationFor } from '../sentenceTranslations';
import { replyImageAfterPrompt } from '../lessonTurnImages';
import { cardClockCues, visibleClockCues } from '../teachingClock';
import { clipSpeaker, lineSpeaker } from '../speakerBubble';
import { learnTranslationText, useLearnTranslationPreview } from '../hooks/useLearnTranslationPreview';
import { useManualSentenceTranslation } from '../hooks/useManualSentenceTranslation';
import { optionTranslationButtonLabel, optionTranslationsAvailable } from '../optionTranslations';
import { lessonHasWordTaps, wordTapParts } from '../wordTaps';
import { SentenceTranslateIcon, WordBubble, WordTapContext, useWordTapController, wordTapProps } from '../components/WordTaps';
import { ui } from '../uiText';
import { targetLanguageForLesson, uiLanguageForLesson, useUiLanguage } from '../uiLanguage';
import { localizeLesson } from '../helpLanguage';
import { withLearnWordHints } from '../learnWordHints';
import type { LearnerProfile, Lesson, LessonCard } from '../types';

const SUCCESS_CHIME = require('../../assets/sfx/person-found-v2.mp3');
const TRY_AGAIN_CUE = require('../../assets/sfx/try-again-v3.mp3');
const HEADER_BRAND_LOGO = require('../../assets/neoglot-logo-trimmed.png');
const SUCCESS_CHIME_VOLUME = 0.4;
const TRY_AGAIN_CUE_VOLUME = 0.35;
void Promise.all([preload(SUCCESS_CHIME), preload(TRY_AGAIN_CUE)]).catch((preloadError) => {
  captureDiagnosticError(preloadError, 'feedback_audio_preload', {}, 'warning');
});
const LESSON_RESUME_STORAGE_PREFIX = 'spanglish-lesson-resume-v1';
const COURSE_AUDIO_FALLBACK_MS = 12000;
const OFFLINE_ADVANCE_DELAY_MS = 900;
// How long an automatic single-option card rests after its audio before moving
// on. The visible countdown must animate over exactly this window.
const AUTOMATIC_CARD_DWELL_MS = 3000;

function isRemoteAudioSource(source: AudioSource): source is string {
  return typeof source === 'string' && /^https?:\/\//i.test(source);
}

function correctSelectionAudioText(card: LessonCard, optionId?: string | null): string {
  const authoredAnswer = card.answer_audio_text?.trim();
  if (authoredAnswer) return authoredAnswer;

  // Recognize and Listen prompts already play before the learner chooses.
  // Repeating the selected label adds no new information; question/answer and
  // contrast cards opt in above with authored answer audio.
  if (card.stage === 'Recognize' || card.stage === 'Listen') return '';

  const selectedOption = card.options.find((option) => (
    option.id === (optionId || card.correct_option_id)
  ));
  return selectedOption?.label?.trim()
    || card.audio_text?.trim()
    || card.prompt?.trim()
    || '';
}

function orderedCorrectOptionIds(card: LessonCard): string[] {
  return card.correct_option_ids?.length
    ? card.correct_option_ids
    : [card.correct_option_id];
}

function optionLabelsForIds(card: LessonCard, optionIds: string[]): string[] {
  return optionIds.flatMap((optionId) => {
    const label = card.options.find((option) => option.id === optionId)?.label?.trim();
    return label ? [label] : [];
  });
}

function fillCompletionPrompt(prompt: string, labels: string[]): string {
  let labelIndex = 0;
  return prompt.replace(/_{2,}/g, (blank) => labels[labelIndex++] || blank);
}

type Props = {
  lessonId: string;
  profile: LearnerProfile;
  onExit: () => void;
  onHome: () => void;
  onNext?: (lessonId: string) => void;
  /** Engine QA only: opens another lesson of the same course at its first card. */
  onQaLesson?: (lessonId: string) => void;
  initialCardIndex?: number;
  previouslyCompleted?: boolean;
  qaMode?: boolean;
};

type CompletedLessonMode = 'standard' | 'prompt' | 'sections' | 'review' | 'review-complete' | 'errors';

function BackArrowIcon() {
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={styles.backArrowIcon}>
      <View style={styles.backArrowShaft} />
      <View style={styles.backArrowHead} />
    </View>
  );
}

function LessonBrandMark({
  compact = false,
  centeredWidth,
  onPress,
}: {
  compact?: boolean;
  centeredWidth?: number;
  onPress: () => void;
}) {
  const lang = useUiLanguage();
  return (
    <Pressable
      accessibilityLabel={ui(lang, 'Salir de la lección e ir a Inicio')}
      accessibilityRole="button"
      onPress={onPress}
      style={[
        styles.logoPill,
        compact ? styles.logoPillCompact : null,
        centeredWidth
          ? { left: '50%', marginLeft: -(centeredWidth / 2), position: 'absolute', width: centeredWidth }
          : null,
      ]}
    >
      <Image
        accessible={false}
        accessibilityIgnoresInvertColors
        resizeMode="contain"
        source={HEADER_BRAND_LOGO}
        style={[styles.brandLogoImage, centeredWidth ? styles.brandLogoCentered : null]}
      />
    </Pressable>
  );
}

export function LessonScreen({
  lessonId,
  profile,
  onExit,
  onHome,
  onNext,
  onQaLesson,
  initialCardIndex = 0,
  previouslyCompleted = false,
  qaMode = false,
}: Props) {
  // A course taught to English speakers runs this screen in English (2026-11-19).
  const lang = useUiLanguage();
  // Language theme (2026-12-02): the header panel wears the tint, ring and flag of
  // the language taught; the section name keeps its stage colour.
  const languageTheme = useLanguageTheme();
  const lessonTargetLanguage = targetLanguageForLesson(lessonId);
  const languageFlag = lessonTargetLanguage ? LANGUAGE_FLAGS[lessonTargetLanguage] : null;
  // Keep one observed player for every ordinary lesson clip. Creating a new
  // native player per prompt/answer retains dozens of players by Completa and
  // can exhaust playback resources before the lesson screen is closed.
  const [audioPlayer] = useState(() => createAudioPlayer(null, {
    keepAudioSessionActive: true,
  }));
  const audioPlayerRef = useRef(audioPlayer);
  const audioPlayerStatus = useAudioPlayerStatus(audioPlayer);
  const [audioPlaylist] = useState(() => createAudioPlaylist({
    loop: 'none',
    sources: [],
  }));
  const audioPlaylistRef = useRef(audioPlaylist);
  const [audioPlaylistStatus, setAudioPlaylistStatus] = useState<DialoguePlaylistStatus>(
    () => ({ ...audioPlaylist.currentStatus, error: null }),
  );
  const audioPlaylistControllerRef = useRef<ReturnType<typeof createDialoguePlaylistController> | null>(null);
  const successChimePlayer = useAudioPlayer(SUCCESS_CHIME, {
    downloadFirst: true,
    keepAudioSessionActive: true,
  });
  const tryAgainCuePlayer = useAudioPlayer(TRY_AGAIN_CUE, {
    downloadFirst: true,
    keepAudioSessionActive: true,
  });
  // Mission clues use one stable player for the entire screen. Replacing the
  // general lesson player for every short clue made the status hook unsubscribe
  // during the exact moment Android reported playback, producing false silence
  // warnings even when the immutable MP3 was healthy.
  const missionCuePlayer = useAudioPlayer(null, {
    downloadFirst: true,
    keepAudioSessionActive: true,
  });
  const missionCuePlayerStatus = useAudioPlayerStatus(missionCuePlayer);
  const { fontScale, height: viewportHeight, width: viewportWidth } = useWindowDimensions();
  const isOffline = useConnectivity();
  const reduceMotion = useReducedMotion();
  const isPortrait = viewportHeight >= viewportWidth;
  const [lessonBodyWidth, setLessonBodyWidth] = useState(0);
  const [tutorPromptInset, setTutorPromptInset] = useState(0);
  const [tutorMissionInset, setTutorMissionInset] = useState(0);
  const useCompactPhoneLayout = isPhoneLandscape(viewportWidth, viewportHeight);
  const portraitBrandWidth = Math.min(220, Math.max(150, viewportWidth - 150));
  const useCompactPortraitBrand = isPortrait && portraitBrandWidth < 190;
  // Every lesson uses the learner-tested 1.1 flow. QA may add diagnostics and
  // controls, but it must not change navigation or review behavior.
  const manualCardNavigation = true;
  const answerAudioTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const answerAdvanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const answerAudioAwaitingRef = useRef(false);
  const answerAudioStartedRef = useRef(false);
  const answerAudioWasPlayingRef = useRef(false);
  const grammarAudioTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const grammarAnswerAwaitingRef = useRef(false);
  const grammarAnswerWasPlayingRef = useRef(false);
  const grammarCompletionHandledRef = useRef(false);
  const singleCardAdvanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const singleCardFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const singleCardAudioAwaitingRef = useRef(false);
  const singleCardAudioWasPlayingRef = useRef(false);
  const promptAutoplayFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const promptAutoplayAwaitingRef = useRef(false);
  const promptAutoplayWasPlayingRef = useRef(false);
  const missionCueFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const missionCueAwaitingRef = useRef(false);
  const missionCueWasPlayingRef = useRef(false);
  const missionCueRequestRef = useRef(0);
  // The rule buzzer rings before a Don't line; the voice waits for this timer (prohibitSign.ts).
  const prohibitLeadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [learnProhibitBlinkKey, setLearnProhibitBlinkKey] = useState(0);
  const [missionProhibitBlink, setMissionProhibitBlink] = useState<{ cueIndex: number; key: number } | null>(null);
  const decisionPlaybackRef = useRef<{
    gate: ReturnType<typeof createDecisionPlaybackGate>;
    timer: ReturnType<typeof setTimeout>;
    armed: boolean;
    progress: string;
  } | null>(null);
  const missionIntroFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const missionIntroAwaitingRef = useRef(false);
  const missionIntroWasPlayingRef = useRef(false);
  const audioPlaybackRequestRef = useRef(0);
  const stopTappedWordRef = useRef(() => {});
  const resumeAfterWordRef = useRef<(() => void) | null>(null);
  const audioPlaybackStartedRequestRef = useRef<number | null>(null);
  const audioPlayerActiveRef = useRef(true);
  const cardAudioReadyRef = useRef(true);
  const audioPreloadRef = useRef<Map<AudioSource, Promise<boolean>>>(new Map());
  const imagePreloadRef = useRef<Map<string, Promise<void>>>(new Map());
  const finishedSessionRef = useRef(false);
  const sessionStartInFlightRef = useRef(false);
  const resumeHydratedRef = useRef(false);
  const latestLessonResumeRef = useRef<SavedLessonRun | null>(null);
  const cardTransitioningRef = useRef(false);
  const appWasInterruptedRef = useRef(false);
  const attemptedCardsRef = useRef<Set<number>>(new Set());
  const completedCardsRef = useRef<Set<number>>(new Set());
  const earnedCardsRef = useRef<Set<number>>(new Set());
  const ungradedCardsRef = useRef<Set<number>>(new Set());
  const firstPicksRef = useRef<Map<number, string[]>>(new Map());
  // False for a run saved before the app kept which answers were right.
  const answersKnownRef = useRef(true);
  const { message: coachMessage, prepare: prepareCoach, reset: resetCoach } = useLessonCoach();
  const [sectionReaction, setSectionReaction] = useState<SectionHostVoice | null>(null);
  const lessonResultRef = useRef<LessonResult | null>(null);
  const [lessonResult, setLessonResult] = useState<LessonResult | null>(null);
  const [reviewQueue, setReviewQueue] = useState<number[]>([]);
  const [resultSaving, setResultSaving] = useState(false);
  const [resultError, setResultError] = useState('');
  const [showGoodbye, setShowGoodbye] = useState(false);
  const [celebrateResult, setCelebrateResult] = useState(false);
  const followingLesson = nextCourseLesson(courseLessonSequence, lessonId);
  const qaPreviousLesson = qaMode && onQaLesson ? previousCourseLesson(courseLessonSequence, lessonId) : null;
  const qaNextLesson = qaMode && onQaLesson ? followingLesson : null;
  const nextLessonId = followingLesson?.id ?? null;
  const startedSessionRef = useRef('');
  const correctChoiceHandledRef = useRef(false);
  const cardTranslateX = useRef(new Animated.Value(0)).current;
  const newVocabularyEmphasis = useRef(new Animated.Value(0)).current;
  const pronunciationPassHandledRef = useRef(false);
  const offlinePronunciationPromptedRef = useRef(false);
  const offlineCompletionNotifiedRef = useRef(false);
  const translationHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const promptTapTargetRef = useRef<View | null>(null);
  const translationOpacity = useRef(new Animated.Value(0)).current;
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [sessionId, setSessionId] = useState('');
  const [cardIndex, setCardIndex] = useState(0);
  const [furthestCardIndex, setFurthestCardIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [attemptedCards, setAttemptedCards] = useState<Set<number>>(() => new Set());
  const [wrongCards, setWrongCards] = useState<Set<number>>(() => new Set());
  const [completedCards, setCompletedCards] = useState<Set<number>>(() => new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [result, setResult] = useState<'correct' | 'wrong' | null>(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isForegroundActive, setIsAppActive] = useState(AppState.currentState === 'active');
  const [tutorMission, setTutorMission] = useState<TutorMissionFocus | null>(null);
  const missionCuePosition = useRef({ card: -1, index: 0 });
  // The AI tutor explains in the learner's help language in every course (user decision 2026-12-14).
  const tutorContext = useMemo(() => lesson?.cards[cardIndex]
    ? tutorCardContext(lesson, lesson.cards[cardIndex], result, selectedIds.length ? selectedIds : selectedId ? [selectedId] : [], tutorMission, lang) : null,
  [lang, lesson, cardIndex, result, selectedIds, selectedId, tutorMission]);
  const tutor = useLessonTutor(`${profile.userId || 'guest'}:${lessonId}`, tutorContext, askTutor);
  // Use the engine's existing interruption/replay lifecycle for the tutor too.
  const isAppActive = isForegroundActive && !tutor.visible;
  const [isComplete, setIsComplete] = useState(false);
  const isCompleteRef = useRef(false);
  isCompleteRef.current = isComplete;
  const [sectionBriefing, setSectionBriefing] = useState<SectionBriefing | null>(null);
  const sectionBriefingRef = useRef<SectionBriefing | null>(null);
  const openingBriefingShownRef = useRef(false);
  const automaticCountdown = useRef(new Animated.Value(0)).current;
  const [missionCompletionAcknowledged, setMissionCompletionAcknowledged] = useState(false);
  // Optional dictation after the last card (approved 2026-12-03). The result is
  // already saved when it is offered, so skipping or leaving never changes it.
  const [dictation, setDictation] = useState<{ phase: 'offer' | 'session'; items: DictationItem[]; brief: boolean } | null>(null);
  const [dictationDeclined, setDictationDeclined] = useState(true);
  const dictationShown = useRef(0);
  const [missionKickoffComplete, setMissionKickoffComplete] = useState(false);
  const [missionKickoffAudioReady, setMissionKickoffAudioReady] = useState(false);
  const [missionInteractionReady, setMissionInteractionReady] = useState(false);
  const [missionCueUnavailable, setMissionCueUnavailable] = useState(false);
  const [missionChapterBreak, setMissionChapterBreak] = useState<MissionChapterBreakContent | null>(null);
  const missionChapterBreakFromRef = useRef<number | null>(null);
  const [showMissionLandscapeMenu, setShowMissionLandscapeMenu] = useState(false);
  const [grammarCompleted, setGrammarCompleted] = useState(false);
  const [constructionReplyError, setConstructionReplyError] = useState(false);
  const [constructionReplyReady, setConstructionReplyReady] = useState(false);
  const constructionReplyRun = useRef(0);
  const constructionReplyGate = useRef<ReturnType<typeof createDecisionPlaybackGate> | null>(null);
  const [qaAutoAdvance, setQaAutoAdvance] = useState(true);
  const [cardRunId, setCardRunId] = useState(0);
  const [showSentenceTranslation, setShowSentenceTranslation] = useState(false);
  const [loadedTeachingImageKey, setLoadedTeachingImageKey] = useState('');
  const [promptAutoplayFinished, setPromptAutoplayFinished] = useState(false);
  const [activeAudioSequence, setActiveAudioSequence] = useState<CourseAudioTurnPlayback[] | null>(null);
  const [activeTurnImageUrl, setActiveTurnImageUrl] = useState<string | null>(null);
  // Whose voice the single-clip player is playing, so only that person's bubble plays its sound waves.
  const [activeClipSpeaker, setActiveClipSpeaker] = useState<string | null>(null);
  const [replyImageAttempt, setReplyImageAttempt] = useState(0);
  const [loadedPromptImageKey, setLoadedPromptImageKey] = useState<string | null>(null);
  const [pronunciationAudioReadyKey, setPronunciationAudioReadyKey] = useState<string | null>(null);
  const [pronunciationReplayAvailable, setPronunciationReplayAvailable] = useState(false);
  const [pronunciationReplayRequestId, setPronunciationReplayRequestId] = useState(0);
  const [offlinePronunciationAccepted, setOfflinePronunciationAccepted] = useState(false);
  const [completedLessonMode, setCompletedLessonMode] = useState<CompletedLessonMode>(
    previouslyCompleted && !qaMode ? 'prompt' : 'standard',
  );
  const [reviewStageBounds, setReviewStageBounds] = useState<{ end: number; start: number } | null>(null);
  const lessonProgressScope = progressScope(profile.userId || profile.displayName.trim().toLowerCase());
  const lessonResumeStorageKey = `${LESSON_RESUME_STORAGE_PREFIX}:${lessonProgressScope}:${lessonId}`;
  const lessonResumePersistence = useMemo(
    () => createLessonResumePersistence(AsyncStorage, lessonResumeStorageKey),
    [lessonResumeStorageKey],
  );
  const saveLessonResume = useCallback((savedRun: SavedLessonRun) => {
    latestLessonResumeRef.current = savedRun;
    return lessonResumePersistence.save(savedRun).then(async () => {
      if (!qaMode && profile.userId) {
        await accountCheckpoints.save(lessonProgressScope, lessonId, savedRun);
        scheduleAccountSync();
      }
    }).catch((saveError) => {
      captureDiagnosticError(saveError, 'save_lesson_resume', { lesson_id: lessonId }, 'warning');
    });
  }, [lessonId, lessonResumePersistence, lessonProgressScope, profile.userId, qaMode]);
  const flushLessonResume = useCallback(() => {
    const latestRun = latestLessonResumeRef.current;
    const persistence = latestRun
      ? saveLessonResume(latestRun)
      : lessonResumePersistence.flush();
    return persistence.catch((saveError) => {
      captureDiagnosticError(saveError, 'flush_lesson_resume', { lesson_id: lessonId }, 'warning');
    });
  }, [lessonId, lessonResumePersistence, saveLessonResume]);
  const clearLessonResume = useCallback(() => {
    latestLessonResumeRef.current = null;
    return lessonResumePersistence.clear().then(async () => {
      if (!qaMode && profile.userId) { await accountCheckpoints.save(lessonProgressScope, lessonId, null); scheduleAccountSync(); }
    }).catch((saveError) => {
      captureDiagnosticError(saveError, 'clear_lesson_resume', { lesson_id: lessonId }, 'warning');
    });
  }, [lessonId, lessonResumePersistence, lessonProgressScope, profile.userId, qaMode]);
  const missionExperience = isMissionLesson(lesson);
  const { playMissionSound, stopMissionSound } = useMissionSoundEffects({
    enabled: true,
    isAppActive,
    reducedStimulation: reduceMotion,
  });
  const { busy: pageTurnBusy, isPageTurning, startPageTurn, pageRef, onPageLayout, snapshot, turn, revealPage } = useLessonPageTurn({
    active: isAppActive,
    reduceMotion,
    viewportWidth,
    viewportHeight,
    onStart: () => {
      audioPlaybackRequestRef.current += 1;
      audioPlayerRef.current.pause();
      audioPlaylistRef.current.pause();
      missionCuePlayer.pause();
      playMissionSound('page-turn');
    },
    onFinish: stopMissionSound,
  });
  // Reopening a completed lesson asks before anything plays, missions included (2026-12-24).
  const isRetakePrompt = completedLessonMode === 'prompt';
  const isCompletedSectionPicker = isRetakePrompt
    || (!missionExperience && completedLessonMode === 'sections');
  const showCompletedJourney = !['standard', 'errors'].includes(completedLessonMode);

  const persistResult = useCallback(async (next: LessonResult) => {
    lessonResultRef.current = next;
    setLessonResult(next);
    setResultSaving(true);
    setResultError('');
    try {
      if (!qaMode) await lessonResults.save(next);
      if (!qaMode && profile.userId) void syncLocalLessonResults(profile.userId).catch(() => undefined);
      return true;
    } catch (saveError) {
      captureDiagnosticError(saveError, 'save_lesson_result');
      setResultError(ui(lang, 'No pudimos guardar tu progreso. Intenta guardarlo de nuevo.'));
      return false;
    } finally { setResultSaving(false); }
  }, [profile.userId, qaMode]);

  const completeScoredCard = useCallback((awardInitialPoint: boolean, evaluated = true, accepted = true) => {
    const completion = registerCardCompletion(completedCardsRef.current, cardIndex, awardInitialPoint);
    if (!completion.newlyCompleted) return;
    completedCardsRef.current = completion.completedCards;
    if (completedLessonMode === 'errors' && lessonResultRef.current) {
      if (evaluated && accepted) void persistResult(recoverLessonCard(lessonResultRef.current, cardIndex));
    } else if (completedLessonMode === 'standard') {
      if (!evaluated) ungradedCardsRef.current.add(cardIndex);
      else if (completion.scoreDelta) {
        earnedCardsRef.current.add(cardIndex);
        setScore((current) => current + completion.scoreDelta);
      }
    }
    setCompletedCards(completion.completedCards);
  }, [cardIndex, completedLessonMode, persistResult]);

  useEffect(() => {
    if (!isComplete) return;
    audioPlaybackRequestRef.current += 1;
    audioPlayerRef.current.pause();
    audioPlaylistRef.current.pause();
    missionCuePlayer.pause();
    stopMissionSound();
  }, [isComplete, missionCuePlayer, stopMissionSound]);

  const confirmLessonExit = useCallback((destination: 'home' | 'previous') => {
    const returningHome = destination === 'home' || !qaMode;
    Alert.alert(
      ui(lang, '¿Salir de la lección?'),
      returningHome
        ? ui(lang, '¿Quieres salir de la lección y volver a Inicio?')
        : ui(lang, '¿Quieres salir de la lección y volver al panel de QA?'),
      [
        { style: 'cancel', text: ui(lang, 'Seguir aprendiendo') },
        {
          style: 'destructive',
          text: returningHome ? ui(lang, 'Salir a Inicio') : ui(lang, 'Salir de la lección'),
          onPress: destination === 'home' ? onHome : onExit,
        },
      ],
    );
  }, [onExit, onHome, qaMode]);

  useEffect(() => {
    // Lessons adapt to both orientations. DEFAULT follows the device sensor,
    // while the card renderer provides a dedicated portrait layout.
    void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.DEFAULT);
    return () => {
      void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.DEFAULT);
    };
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') void flushLessonResume();
      setIsAppActive(nextState === 'active');
    });
    return () => subscription.remove();
  }, [flushLessonResume]);

  useEffect(() => () => {
    void flushLessonResume();
  }, [flushLessonResume]);

  useEffect(() => {
    offlineCompletionNotifiedRef.current = false;
    offlinePronunciationPromptedRef.current = false;
    setDictation(null);
    setOfflinePronunciationAccepted(false);
  }, [lessonId]);

  const ensureAudioPreloaded = useCallback((source: AudioSource) => {
    if (isOffline && isRemoteAudioSource(source)) {
      addDiagnosticBreadcrumb('audio_preload_skipped_offline_cache_miss');
      return Promise.resolve(false);
    }
    const existing = audioPreloadRef.current.get(source);
    if (existing) return existing;

    const startedAt = Date.now();
    const pending = preload(source)
      .then(() => {
        addDiagnosticBreadcrumb('audio_preloaded', {
          duration_ms: Date.now() - startedAt,
        });
        return true;
      })
      .catch((preloadError) => {
        audioPreloadRef.current.delete(source);
        captureDiagnosticError(
          preloadError,
          'course_audio_preload',
          { duration_ms: Date.now() - startedAt },
          'warning',
        );
        return false;
      });
    audioPreloadRef.current.set(source, pending);
    return pending;
  }, [isOffline]);

  const preloadCardAudio = useCallback((card?: LessonCard) => {
    if (!card) return Promise.resolve(true);
    const isPronunciationCard = card.stage === 'Pronunciation Practice' || card.stage === 'Speak';
    const modelText = card.audio_text?.trim() || card.prompt?.trim() || '';
    const modelTurns = findCourseAudioTurnSequence(card, 'prompt');
    if (
      isPronunciationCard
      && !modelTurns
      && !findCourseAudioAsset(card, 'prompt', 'pronunciation_slow', 'split-ing', modelText)
    ) {
      addDiagnosticBreadcrumb('pronunciation_audio_asset_missing');
      return Promise.resolve(false);
    }
    if (card.audio_assets.length === 0) return Promise.resolve(false);
    return Promise.all(card.audio_assets.map(async (asset) => {
      if (!isOffline) await cacheCourseAudioAsset(asset);
      return ensureAudioPreloaded(lessonAudioAssetSource(asset));
    })).then((results) => results.every(Boolean));
  }, [ensureAudioPreloaded, isOffline]);

  const ensureImagePreloaded = useCallback((path: string) => {
    if (!path) return Promise.resolve();
    let url: string | undefined;
    try {
      url = Image.resolveAssetSource(lessonOptionImageSource(path))?.uri;
    } catch (error) {
      captureDiagnosticError(error, 'lesson_image_preload', { path }, 'warning');
      return Promise.resolve();
    }
    if (!url || (isOffline && /^https?:/.test(url))) return Promise.resolve();
    const existing = imagePreloadRef.current.get(url);
    if (existing) return existing;

    const startedAt = Date.now();
    const pending = Image.prefetch(url)
      .then((loaded) => {
        if (!loaded) throw new Error('React Native did not cache the lesson image.');
        addDiagnosticBreadcrumb('lesson_image_preloaded', {
          duration_ms: Date.now() - startedAt,
        });
      })
      .catch((preloadError) => {
        imagePreloadRef.current.delete(url);
        captureDiagnosticError(
          preloadError,
          'lesson_image_preload',
          { duration_ms: Date.now() - startedAt, url },
          'warning',
        );
      });
    imagePreloadRef.current.set(url, pending);
    return pending;
  }, [isOffline]);

  const preloadCardImages = useCallback((card?: LessonCard) => {
    if (!card) return Promise.resolve();
    const paths = new Set([
      card.prompt_image_url,
      ...card.options.map((option) => option.image_url),
      ...(card.audio_turns ?? []).map((turn) => turn.image_url),
      ...(card.answer_audio_turns ?? []).map((turn) => turn.image_url),
      ...(card.success_audio_turns ?? []).map((turn) => turn.image_url),
    ]);
    return Promise.all([...paths].filter(Boolean).map(ensureImagePreloaded)).then(() => undefined);
  }, [ensureImagePreloaded]);

  const playAudioSequence = useCallback((
    sequence: CourseAudioTurnPlayback[],
    mode = 'prompt',
    variant = 'conversation-turns',
    observer?: { onStarted: () => void; onFailure: () => void },
  ) => {
    if (!sequence.length || !isAppActive || !cardAudioReadyRef.current || AppState.currentState !== 'active' || pageTurnBusy.current) {
      observer?.onFailure(); return;
    }
    stopMissionSound();
    const sources = sequence.map(({ asset }) => lessonAudioAssetSource(asset));
    if (isOffline && sources.some(isRemoteAudioSource)) {
      addDiagnosticBreadcrumb('audio_sequence_skipped_offline_cache_miss', { mode, variant });
      observer?.onFailure();
      return;
    }
    const requestId = ++audioPlaybackRequestRef.current;
    // Images preload independently in preloadCardImages. A slow picture must
    // never block the English listening cue or its speaker replay.
    void Promise.all(sources.map(ensureAudioPreloaded)).then(async (results) => {
      if (
        !results.every(Boolean)
        || !audioPlayerActiveRef.current
        || audioPlaybackRequestRef.current !== requestId
      ) { observer?.onFailure(); return; }
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });
      if (
        !audioPlayerActiveRef.current
        || audioPlaybackRequestRef.current !== requestId
      ) { observer?.onFailure(); return; }

      // Healthy playlists stay observed across cards. A failed Android player
      // is replaced and observed before playing, because clear/add cannot prepare it.
      const controller = audioPlaylistControllerRef.current;
      if (!controller) { observer?.onFailure(); return; }
      audioPlayerRef.current.pause();
      const playlist = controller.replaceTracks(sources);
      audioPlaylistRef.current = playlist;
      setActiveAudioSequence(sequence);
      setActiveTurnImageUrl(sequence[0].turn.image_url);
      stopTappedWordRef.current();
      addDiagnosticBreadcrumb('audio_sequence_started', {
        mode,
        turn_count: sequence.length,
        variant,
      });
      observer?.onStarted();
      playlist.play();
    }).catch((playbackError) => {
      if (
        !audioPlayerActiveRef.current
        || audioPlaybackRequestRef.current !== requestId
      ) { observer?.onFailure(); return; }
      captureDiagnosticError(
        playbackError,
        'course_audio_sequence_playback',
        { mode, variant },
        'warning',
      );
      observer?.onFailure();
    });
  }, [ensureAudioPreloaded, isAppActive, isOffline, pageTurnBusy, stopMissionSound]);

  const playAudioSource = useCallback((source: AudioSource, mode = 'prompt', variant = 'default') => {
    if (!cardAudioReadyRef.current) return;
    if (pageTurnBusy.current) return;
    stopMissionSound();
    if (!isAppActive || AppState.currentState !== 'active') {
      addDiagnosticBreadcrumb('audio_playback_skipped_background', { mode, variant });
      return;
    }
    if (isOffline && isRemoteAudioSource(source)) {
      addDiagnosticBreadcrumb('audio_playback_skipped_offline_cache_miss', { mode, variant });
      return;
    }
    try {
      audioPlaylistRef.current.pause();
    } catch {
      // A previous sequence may already have completed.
    }
    setActiveAudioSequence(null);
    setActiveTurnImageUrl(null);
    setActiveClipSpeaker(null);
    const requestId = ++audioPlaybackRequestRef.current;
    void ensureAudioPreloaded(source)
      .then(async () => {
        if (
          !audioPlayerActiveRef.current ||
          audioPlaybackRequestRef.current !== requestId
        ) return;
        await setAudioModeAsync({
          allowsRecording: false,
          playsInSilentMode: true,
        });
        if (
          !audioPlayerActiveRef.current ||
          audioPlaybackRequestRef.current !== requestId
        ) return;
        const player = audioPlayerRef.current;
        stopTappedWordRef.current();
        player.pause();
        player.replace(source);
        audioPlaybackStartedRequestRef.current = requestId;
        addDiagnosticBreadcrumb('audio_started', { mode, variant });
        player.play();
      })
      .catch((playbackError) => {
        // A preload that finishes after a transition is an expected
        // cancellation, not an application error.
        if (
          !audioPlayerActiveRef.current ||
          audioPlaybackRequestRef.current !== requestId
        ) return;
        captureDiagnosticError(
          playbackError,
          'course_audio_playback',
          { mode, variant },
          'warning',
        );
      });
  }, [ensureAudioPreloaded, isAppActive, isOffline, pageTurnBusy, stopMissionSound]);

  const playAudio = useCallback((text: string, mode = 'prompt', variant = 'default') => {
    if (!text.trim() || hasVisualAudioPlaceholder(text)) return;
    const card = lesson?.cards[cardIndex];
    if (!card) return;
    const purpose = variant === 'answer' ? 'answer' : 'prompt';
    const asset = findCourseAudioAsset(card, purpose, mode, variant, text);
    if (!asset) {
      addDiagnosticBreadcrumb('course_audio_asset_missing', { mode, variant });
      return;
    }
    playAudioSource(lessonAudioAssetSource(asset), mode, variant);
    setActiveClipSpeaker(clipSpeaker(card, asset.speaker_role, text));
  }, [cardIndex, lesson, playAudioSource]);

  const playSuccessChime = useCallback(async () => {
    try {
      // Decorative feedback follows the device's silent-mode preference. The
      // answer voice that follows establishes its own course-speech audio mode.
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: false,
      });
      successChimePlayer.volume = SUCCESS_CHIME_VOLUME;
      await successChimePlayer.seekTo(0);
      successChimePlayer.play();
    } catch (playbackError) {
      // Feedback audio should never interrupt the lesson flow.
      captureDiagnosticError(
        playbackError,
        'success_chime_playback',
        {},
        'warning',
      );
    }
  }, [successChimePlayer]);

  const playTryAgainCue = useCallback(async () => {
    try {
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: false,
      });
      tryAgainCuePlayer.volume = TRY_AGAIN_CUE_VOLUME;
      await tryAgainCuePlayer.seekTo(0);
      tryAgainCuePlayer.play();
    } catch {
      // Feedback audio should never interrupt the lesson flow.
    }
  }, [tryAgainCuePlayer]);

  const playConstructionAnswer = useCallback((card: LessonCard, text: string) => {
    const model = findCourseAudioTurnSequence(card, 'answer');
    const reply = findCourseAudioTurnSequence(card, 'success');
    const requiredReply = Boolean(card.success_audio_turns?.length);
    const run = ++constructionReplyRun.current;
    constructionReplyGate.current?.fail();
    constructionReplyGate.current = null;
    setConstructionReplyError(false);
    setConstructionReplyReady(false);
    const fail = () => {
      if (constructionReplyRun.current !== run || !requiredReply) return;
      constructionReplyRun.current++;
      constructionReplyGate.current?.fail();
      constructionReplyGate.current = null;
      grammarAnswerAwaitingRef.current = false;
      grammarAnswerWasPlayingRef.current = false;
      if (grammarAudioTimerRef.current) clearTimeout(grammarAudioTimerRef.current);
      grammarAudioTimerRef.current = null;
      setConstructionReplyError(true);
    };
    if (requiredReply) {
      grammarAnswerAwaitingRef.current = true;
      grammarAnswerWasPlayingRef.current = false;
      if (grammarAudioTimerRef.current) clearTimeout(grammarAudioTimerRef.current);
      grammarAudioTimerRef.current = setTimeout(fail, COURSE_AUDIO_FALLBACK_MS);
    }
    if (requiredReply && (!model || !reply)) { fail(); return; }
    if (model) {
      const sequence = [...model, ...(reply || [])];
      if (requiredReply) {
        const gate = createDecisionPlaybackGate(sequence.length);
        constructionReplyGate.current = gate;
        gate.promise.then(played => {
          if (constructionReplyRun.current !== run) return;
          constructionReplyGate.current = null;
          if (played) setConstructionReplyReady(true);
          else fail();
        });
        playAudioSequence(sequence, 'prompt', 'construction-answer',
          { onStarted: gate.arm, onFailure: gate.fail });
      } else playAudioSequence(sequence, 'prompt', 'construction-answer');
    } else if (!card.success_audio_turns?.length) {
      playAudio(text, 'prompt', 'answer');
    } else {
      addDiagnosticBreadcrumb('course_audio_turn_sequence_invalid', { purpose: 'construction-answer' });
    }
  }, [playAudio, playAudioSequence]);

  const playAnswerAfterChime = useCallback((text: string) => {
    if (answerAudioTimerRef.current) clearTimeout(answerAudioTimerRef.current);
    answerAudioTimerRef.current = setTimeout(() => {
      answerAudioTimerRef.current = null;
      answerAudioStartedRef.current = true;
      answerAudioWasPlayingRef.current = false;
      const card = lesson?.cards[cardIndex];
      if (card?.answer_audio_turns?.length) {
        const sequence = findCourseAudioTurnSequence(card, 'answer');
        if (sequence) {
          playAudioSequence(sequence, 'prompt', 'answer-turns');
        } else {
          addDiagnosticBreadcrumb('course_audio_turn_sequence_invalid', { purpose: 'answer' });
        }
        return;
      }
      playAudio(text, 'prompt', 'answer');
    }, 520);
  }, [cardIndex, lesson, playAudio, playAudioSequence]);

  useEffect(() => {
    const controller = createDialoguePlaylistController(
      audioPlaylistRef.current,
      () => createAudioPlaylist({ loop: 'none', sources: [] }),
      setAudioPlaylistStatus,
    );
    audioPlaylistControllerRef.current = controller;
    return () => controller.stopObserving();
  }, []);

  useEffect(() => {
    audioPlayerActiveRef.current = true;
    return () => {
      audioPlayerActiveRef.current = false;
      audioPlaybackRequestRef.current += 1;
      if (answerAudioTimerRef.current) clearTimeout(answerAudioTimerRef.current);
      if (answerAdvanceTimerRef.current) clearTimeout(answerAdvanceTimerRef.current);
      if (grammarAudioTimerRef.current) clearTimeout(grammarAudioTimerRef.current);
      if (translationHideTimerRef.current) clearTimeout(translationHideTimerRef.current);
      if (promptAutoplayFallbackTimerRef.current) clearTimeout(promptAutoplayFallbackTimerRef.current);
      translationOpacity.stopAnimation();
      try {
        audioPlayerRef.current.pause();
        audioPlaylistRef.current.pause();
        missionCuePlayer.pause();
      } catch {
        // The native player may already be unavailable while React is tearing down.
      }
      try {
        audioPlayerRef.current.release();
      } catch {
        // Release is idempotent from the screen's point of view.
      }
      try {
        audioPlaylistControllerRef.current?.release();
      } catch {
        // Release is idempotent from the screen's point of view.
      }
    };
  }, [missionCuePlayer, translationOpacity]);

  const load = async () => {
    setDiagnosticContext({ lessonId, operation: 'lesson_load', qaMode });
    setIsLoading(true);
    setError('');
    resumeHydratedRef.current = false;
    latestLessonResumeRef.current = null;
    finishedSessionRef.current = false;
    setCompletedLessonMode(previouslyCompleted && !qaMode ? 'prompt' : 'standard');
    setMissionCompletionAcknowledged(false);
    setMissionKickoffComplete(false);
    setMissionChapterBreak(null);
    missionChapterBreakFromRef.current = null;
    setReviewStageBounds(null);
    try {
      // Help text follows the learner's help language (2026-11-28); a lesson read in
      // its course's default help language is unchanged.
      const nextLesson = withLearnWordHints(
        localizeLesson(await getLesson(lessonId), lang, uiLanguageForLesson(lessonId)), targetLanguageForLesson(lessonId), lang);
      if (!qaMode && profile.userId) await loadAccountCheckpoint(profile.userId, lessonId, lessonResumeStorageKey);
      const savedRun = qaMode
        ? null
        : parseSavedLessonRun(
          await AsyncStorage.getItem(lessonResumeStorageKey).catch(() => null),
          nextLesson.cards.length,
          nextLesson.content_revision,
        );
      const storedResult = qaMode ? null : await lessonResults.latest(profile.userId || profile.displayName, lessonId, nextLesson.cards.length, nextLesson.content_revision, savedRun?.sessionId || undefined);
      const pendingReview = storedResult ? remainingReviewCards(storedResult) : [];
      const restoringReview = Boolean(savedRun?.reviewQueue?.length && savedRun.resultId === storedResult?.id && !savedRun.completionPending && pendingReview.length);
      lessonResultRef.current = storedResult;
      setLessonResult(storedResult);
      setCelebrateResult(false);
      setReviewQueue(restoringReview ? pendingReview : []);
      const offerRetake = !qaMode && !restoringReview
        && shouldOfferRetake(storedResult, Boolean(savedRun), previouslyCompleted);
      setCompletedLessonMode(restoringReview ? 'errors' : offerRetake ? 'prompt' : 'standard');
      const nextCardIndex = restoringReview ? (pendingReview.includes(savedRun!.cardIndex) ? savedRun!.cardIndex : pendingReview[0]) : savedRun?.cardIndex ?? Math.min(
          Math.max(initialCardIndex, 0),
          Math.max(nextLesson.cards.length - 1, 0),
        );
      // Keep the loading state visible until the first phrase is ready. This
      // avoids showing a silent card while its audio buffers for the first time.
      await Promise.race([
        Promise.all([
          preloadCardAudio(nextLesson.cards[nextCardIndex]),
          preloadCardImages(nextLesson.cards[nextCardIndex]),
        ]),
        new Promise<void>((resolve) => setTimeout(resolve, 3500)),
      ]);
      setLesson(nextLesson);
      setCardIndex(nextCardIndex);
      setMissionKickoffComplete(nextCardIndex > 0 || Boolean(savedRun?.completionPending));
      setFurthestCardIndex(
        offerRetake ? nextLesson.cards.length - 1 : savedRun?.furthestCardIndex ?? (previouslyCompleted ? nextLesson.cards.length - 1 : nextCardIndex),
      );
      setScore(savedRun?.score ?? 0);
      earnedCardsRef.current = new Set(savedRun?.earnedCards ?? []);
      ungradedCardsRef.current = new Set(savedRun?.ungradedCards ?? []);
      firstPicksRef.current = new Map(savedRun?.firstPicks ?? []);
      answersKnownRef.current = (savedRun?.earnedCards?.length ?? 0) === (savedRun?.score ?? 0);
      resetCoach();
      attemptedCardsRef.current = new Set(savedRun?.attemptedCards ?? []);
      completedCardsRef.current = new Set(savedRun?.completedCards ?? []);
      setAttemptedCards(new Set(attemptedCardsRef.current));
      setWrongCards(new Set(savedRun?.wrongCards ?? []));
      setCompletedCards(new Set(completedCardsRef.current));
      setSessionId(storedResult?.id || savedRun?.sessionId || newLessonRunId());
      setIsComplete(restoringReview || offerRetake ? false : Boolean(storedResult || savedRun?.completionPending));
      setMissionCompletionAcknowledged(Boolean(storedResult));
      // A restored run resumes exactly where it stopped; only a genuine start of
      // the lesson opens with the briefing.
      openingBriefingShownRef.current = Boolean(savedRun) || nextCardIndex > 0 || Boolean(previouslyCompleted);
      resumeHydratedRef.current = true;
    } catch (loadError) {
      captureDiagnosticError(loadError, 'lesson_load', { lesson_id: lessonId });
      setError(loadError instanceof Error ? loadError.message : ui(lang, 'No pudimos cargar esta lección. Inténtalo otra vez.'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { void load(); }, [initialCardIndex, lang, lessonId, lessonResumeStorageKey, previouslyCompleted, qaMode]);

  // Open a fresh standard run with the same briefing surface the section
  // boundaries use, so the first card is never the first thing the learner sees.
  useEffect(() => {
    if (
      isLoading
      || !lesson
      || qaMode
      || missionExperience
      || isComplete
      || completedLessonMode !== 'standard'
      || cardIndex !== 0
      || openingBriefingShownRef.current
    ) return;
    const opening = sectionBriefingForBoundary(lesson, null, lang);
    if (!opening) return;
    openingBriefingShownRef.current = true;
    setSectionReaction(null);
    setSectionBriefing(opening);
  }, [cardIndex, completedLessonMode, isComplete, isLoading, lesson, missionExperience, qaMode]);

  useEffect(() => {
    if (qaMode || !['standard', 'errors'].includes(completedLessonMode) || !lesson || !resumeHydratedRef.current) return;
    const savedRun: SavedLessonRun = {
      attemptedCards: [...attemptedCards],
      cardCount: lesson.cards.length,
      cardIndex,
      completedCards: [...completedCards],
      completionPending: isComplete,
      furthestCardIndex,
      score,
      sessionId,
      wrongCards: [...wrongCards],
      earnedCards: [...earnedCardsRef.current],
      ungradedCards: [...ungradedCardsRef.current],
      firstPicks: [...firstPicksRef.current],
      ...(completedLessonMode === 'errors' ? { reviewQueue, resultId: lessonResult?.id } : {}),
      ...(lesson.content_revision === undefined ? {} : { contentRevision: lesson.content_revision }),
    };
    void saveLessonResume(savedRun);
  }, [
    attemptedCards,
    cardIndex,
    completedCards,
    completedLessonMode,
    furthestCardIndex,
    isComplete,
    lesson,
    qaMode,
    saveLessonResume,
    score,
    sessionId,
    wrongCards,
    reviewQueue,
    lessonResult,
  ]);

  useEffect(() => {
    if (
      qaMode
      || completedLessonMode !== 'standard'
      || !lesson
      || !profile.userId
      || !resumeHydratedRef.current
      || !sessionId
      || startedSessionRef.current === sessionId
      || isOffline
      || sessionStartInFlightRef.current
    ) return;

    sessionStartInFlightRef.current = true;
    setDiagnosticOperation('start_lesson_session');
    void startLessonSession(profile.userId, lesson.id, lesson.cards.length, sessionId)
      .then((session) => { startedSessionRef.current = session.id; })
      .catch((sessionError) => captureDiagnosticError(
        sessionError,
        'start_lesson_session',
        { lesson_id: lesson.id },
        'warning',
      ))
      .finally(() => {
        sessionStartInFlightRef.current = false;
      });
  }, [
    completedLessonMode,
    isComplete,
    isOffline,
    lesson,
    profile.userId,
    qaMode,
    sessionId,
  ]);

  const currentCard = lesson?.cards[cardIndex];
  const replyImage = replyImageAfterPrompt(currentCard);
  const promptImageLoadKey = `${lessonId}:${cardIndex}:${cardRunId}:${replyImageAttempt}:${activeTurnImageUrl || currentCard?.prompt_image_url || ''}`;
  const promptImageLoadKeyRef = useRef(promptImageLoadKey);
  promptImageLoadKeyRef.current = promptImageLoadKey;
  const replyScenePending = Boolean(replyImage
    && (activeTurnImageUrl !== replyImage || loadedPromptImageKey !== promptImageLoadKey));
  const onPromptImageReady = useCallback(() => {
    if (promptImageLoadKeyRef.current === promptImageLoadKey) setLoadedPromptImageKey(promptImageLoadKey);
  }, [promptImageLoadKey]);
  const missionOrder = useMemo(
    () => missionCueOrder(currentCard?.mission_game),
    [currentCard?.mission_game, cardRunId],
  );
  // The intro recording reads the default-language briefing; a learner reading a
  // translated briefing gets the silent intro instead of a mismatched voice.
  const missionIntroRecording = lesson?.cards[0]
    ? findCourseAudioAsset(lesson.cards[0], 'mission-intro')
    : null;
  const missionIntroAsset = missionIntroRecording && missionIntroRecording.text === lesson?.mission?.briefing?.trim()
    ? missionIntroRecording
    : null;
  const missionCueAsset = currentCard
    ? findCourseAudioAsset(currentCard, 'mission-cue')
    : null;
  const showMissionKickoff = Boolean(
    lesson?.experience_type === 'mission'
    && cardIndex === 0
    && completedCards.size === 0
    && !isRetakePrompt
    && !missionKickoffComplete,
  );
  const cardAudio = useLessonAudioReadiness(
    `${lessonId}:${cardIndex}:${cardRunId}`,
    currentCard?.audio_assets,
    isAppActive && !isComplete && !isCompletedSectionPicker,
    isOffline,
  );
  cardAudioReadyRef.current = cardAudio.ready;
  const playMissionIntro = useCallback(() => {
    if (!cardAudioReadyRef.current) return;
    if (missionIntroFallbackTimerRef.current) clearTimeout(missionIntroFallbackTimerRef.current);
    setMissionKickoffAudioReady(false);
    if (!missionIntroAsset) {
      missionIntroAwaitingRef.current = false;
      setMissionKickoffAudioReady(true);
      return;
    }
    missionIntroAwaitingRef.current = true;
    missionIntroWasPlayingRef.current = false;
    missionIntroFallbackTimerRef.current = setTimeout(() => {
      missionIntroFallbackTimerRef.current = null;
      missionIntroAwaitingRef.current = false;
      setMissionKickoffAudioReady(true);
    }, COURSE_AUDIO_FALLBACK_MS);
    playAudioSource(lessonAudioAssetSource(missionIntroAsset), 'mission', 'intro');
  }, [missionIntroAsset, playAudioSource]);

  // Starting the mission while the briefing is still speaking has to silence it.
  // The briefing runs on the shared course player, so stopping the mission sound
  // effects leaves it talking, and it then runs over the first clue.
  const stopMissionIntro = useCallback(() => {
    if (missionIntroFallbackTimerRef.current) clearTimeout(missionIntroFallbackTimerRef.current);
    missionIntroFallbackTimerRef.current = null;
    missionIntroAwaitingRef.current = false;
    missionIntroWasPlayingRef.current = false;
    // Retire any request still resolving. Tapping during the preload would
    // otherwise let the briefing start after the mission had already moved on.
    audioPlaybackRequestRef.current += 1;
    try {
      audioPlayerRef.current.pause();
      audioPlaylistRef.current.pause();
    } catch {
      // A clip that already ended needs no stopping.
    }
  }, []);
  const missionChapters = useMemo(
    () => missionChapterProgress(lesson, cardIndex, completedCards, furthestCardIndex),
    [cardIndex, completedCards, furthestCardIndex, lesson],
  );
  // Rebuilt on every call, so this has to be memoised: playMissionCueAt depends
  // on it, the cue effect depends on that callback, and the effect restarts the
  // clue each time the identity moves. Restarting swaps the audio player before
  // a one-second clue can be heard and rearms the fallback that would otherwise
  // hand the scene back, so an unstable reference here leaves the card silent
  // and untouchable.
  const promptTurnSequence = useMemo(
    () => (currentCard ? findCourseAudioTurnSequence(currentCard, 'prompt') : null),
    [currentCard],
  );
  const answerTurnSequence = useMemo(
    () => (currentCard ? findCourseAudioTurnSequence(currentCard, 'answer') : null),
    [currentCard],
  );
  const pronunciationTurnSequence = currentCard?.stage === 'Pronunciation Practice'
    || currentCard?.stage === 'Speak'
      ? promptTurnSequence
      : null;
  const lessonLocation = lesson ? lessonLocationLabel(lesson) : '';
  const missionLocation = lesson ? levelLessonLabel(lesson) : '';
  const activeStageColor = lessonStageColorForCard(lesson?.cards ?? [], cardIndex);
  const isTheyTranslationCard = lesson?.id === 'lesson-3-two-people'
    && currentCard?.stage === 'Recognize'
    && currentCard.prompt.trim() === 'They'
    && currentCard.correct_option_id === 'pair';
  const isPronunciation = currentCard?.stage === 'Pronunciation Practice' || currentCard?.stage === 'Speak';
  const pronunciationModelText = currentCard?.audio_text?.trim() || currentCard?.prompt?.trim() || '';
  const pronunciationModelAsset = isPronunciation && currentCard
    ? findCourseAudioAsset(
      currentCard,
      'prompt',
      'pronunciation_slow',
      'split-ing',
      pronunciationModelText,
    )
    : null;
  const pronunciationAudioIdentity = pronunciationTurnSequence?.map(({ asset }) => asset.id).join(',')
    || pronunciationModelAsset?.id
    || 'missing';
  const audioProvider = 'persistent-asset' as const;
  const audioVoice = courseAudioAssetVoice(
    pronunciationModelAsset?.id ?? `missing-pronunciation-${lessonId}-${cardIndex}`,
  );
  const pronunciationAudioGateKey = isPronunciation && currentCard
    ? `${lessonId}:${cardIndex}:${cardRunId}:${pronunciationAudioIdentity}`
    : null;
  const isPronunciationAudioReady = !pronunciationAudioGateKey
    || (isOffline && offlinePronunciationAccepted)
    || pronunciationAudioReadyKey === pronunciationAudioGateKey;
  const isSentenceCard = isWordConstruction(currentCard);
  const isGrammar = currentCard?.stage === 'Grammar' || currentCard?.stage === 'New Grammar' || currentCard?.stage === 'Use';
  const isMissionTileCard = currentCard?.interaction_type === 'mission-word-parts'
    || currentCard?.interaction_type === 'mission-sentence'
    || currentCard?.interaction_type === 'mission-finale';
  const isMissionGameCard = Boolean(currentCard?.mission_game);
  const isMissionVoiceGate = currentCard?.mission_game?.kind === 'voice-gate';
  const isMissionDecision = currentCard?.mission_game?.kind === 'conversation-decision';
  const decisionPausedRef = useRef(false);
  const usesMissionGameSurface = Boolean(
    currentCard?.mission_game
    && currentCard.mission_game.kind !== 'voice-gate',
  );
  const usesMissionPhoneLandscape = isMissionGameCard && isPhoneLandscape(viewportWidth, viewportHeight);
  const usesLessonPhoneLandscape = useCompactPhoneLayout && !isMissionGameCard;
  const missionVoiceGateProgress = missionVoiceProgress(lesson, cardIndex);
  // `Use` is a grammar-animation stage in standard lessons, but a dedicated
  // mission surface has no LessonCardView animation callback to wait for.
  // Keeping those lifecycles separate prevents a correct mission check from
  // becoming a permanent green state.
  const waitsForGrammarAnimation = shouldWaitForGrammarAnimation(
    currentCard?.stage ?? '',
    usesMissionGameSurface || isSentenceCard,
  );
  const useCompactListenInstruction = usesCompactListenInstruction(
    currentCard?.stage ?? '',
    currentCard?.prompt ?? '',
  );
  const useCompactRecognizeInstruction = usesCompactRecognizeInstruction(
    currentCard?.stage ?? '',
    currentCard?.prompt ?? '',
  );
  const useCompactSpeakInstruction = usesCompactSpeakInstruction(currentCard?.stage ?? '');
  const useCompactHeaderInstruction = useCompactListenInstruction
    || useCompactRecognizeInstruction
    || useCompactSpeakInstruction;
  const promptInteractionMode = useCompactHeaderInstruction
    ? 'visual-instruction' as const
    : lessonHasWordTaps(lessonId, lang) ? 'words-on-tap' as const
    : 'translation-on-tap' as const;
  const correctAnswerAudio = currentCard
    ? correctSelectionAudioText(currentCard, selectedId)
    : '';
  // Pronunciation results remain visible for three seconds inside the practice
  // component, then advance automatically without a swipe-review step.
  const pauseForPronunciationReview = false;
  const canSwipeForward = pauseForPronunciationReview && attemptedCards.has(cardIndex);
  const automaticAdvanceDelay = manualCardNavigation ? 2000 : 0;
  const isAutomaticSingleCard =
    !isCompletedSectionPicker && manualCardNavigation && !isPronunciation && currentCard?.options.length === 1;
  const authoredPromptHasVisualBlank = hasVisualAudioPlaceholder(currentCard?.prompt ?? '');
  const promptAudio = authoredPromptHasVisualBlank && !currentCard?.audio_text?.trim()
    ? currentCard?.prompt ?? ''
    : currentCard?.audio_text ?? currentCard?.prompt ?? '';
  const contrastAnswerAudio = currentCard?.answer_audio_text?.trim() ?? '';
  const correctContrastPrompt =
    result === 'correct'
    && currentCard?.stage === 'Recognize'
    && !isWrittenRecognize(currentCard)
    && Boolean(contrastAnswerAudio)
    && contrastAnswerAudio !== promptAudio.trim()
    && /\b(?:is|are) not\b/i.test(promptAudio)
      ? contrastAnswerAudio
      : '';
  const activeVisualTurn = activeAudioSequence?.[audioPlaylistStatus.currentIndex]?.turn;
  const visiblePromptAudio = currentCard?.stage === 'Learn' && activeVisualTurn?.spanish_translation
    ? activeVisualTurn.text : correctContrastPrompt || promptAudio;
  const writtenRecognize = isWrittenRecognize(currentCard);
  const visiblePromptText = writtenRecognize ? currentCard?.prompt || '' : visiblePromptAudio || currentCard?.prompt || '';
  const silentWrittenRecognize = isSilentWrittenRecognize(currentCard);
  const isUseStage = currentCard?.stage === 'Use';
  const promptHasVisualBlank = !isSentenceCard && !isUseStage && (authoredPromptHasVisualBlank
    || hasVisualAudioPlaceholder(promptAudio));
  const completionPromptAsset = promptHasVisualBlank && currentCard
    ? findCourseAudioAsset(currentCard, 'prompt', 'prompt', 'completion-prompt')
    : null;
  const completionPromptSource = completionPromptAsset
    ? lessonAudioAssetSource(completionPromptAsset)
    : null;
  const courseAudioPlaybackStatus = activeAudioSequence
    ? audioPlaylistStatus
    : audioPlayerStatus;

  useEffect(() => {
    const gate = constructionReplyGate.current;
    if (!gate) return;
    gate.observe(audioPlaylistStatus);
    if (audioPlaylistStatus.playing) {
      if (grammarAudioTimerRef.current) clearTimeout(grammarAudioTimerRef.current);
      grammarAudioTimerRef.current = setTimeout(gate.fail, COURSE_AUDIO_FALLBACK_MS);
    }
  }, [audioPlaylistStatus]);

  useEffect(() => {
    if (!activeAudioSequence?.length) return;
    const turn = activeAudioSequence[audioPlaylistStatus.currentIndex];
    if (turn) setActiveTurnImageUrl(turn.turn.image_url);
  }, [activeAudioSequence, audioPlaylistStatus.currentIndex]);
  const visualClockCues = currentCard ? visibleClockCues(currentCard, cardClockCues(currentCard, activeVisualTurn), result === 'correct') : [];
  // The speaker bubble (2026-11-12) marks who is talking in the card's photo (speakerBubble.ts).
  const visualSpeakerRole = currentCard ? lineSpeaker(currentCard, activeVisualTurn) : null;
  const visualSpeakerTalking = Boolean(visualSpeakerRole) && (activeAudioSequence
    ? audioPlaylistStatus.playing
    : audioPlayerStatus.playing && activeClipSpeaker === visualSpeakerRole);
  const sentenceTranslation = activeVisualTurn?.spanish_translation || currentCard?.spanish_translation || spanishTranslationFor(
    isGrammar ? (isUseStage ? promptAudio : currentCard?.prompt ?? '') : visiblePromptText,
  );
  const visibleSentenceTranslation = isTheyTranslationCard
    ? 'Ellos / Ellas'
    : sentenceTranslation;
  const correctRecognizeReplayText = recognizeAnswerReplayText(currentCard, result === 'correct');
  // A reply choice plays the line it answers ("Here you are."), so the speaker
  // replays that line until the correct reply is chosen, then the reply itself.
  const phraseReplayText = correctRecognizeReplayText || (useCompactRecognizeInstruction
    ? promptAudio.trim()
    : visiblePromptAudio.trim());
  const phraseReplayAvailable = isPronunciation
    ? pronunciationReplayAvailable
    : Boolean(phraseReplayText);
  const updateCode = Updates.updateId?.slice(0, 8) || 'embedded';
  const hasNewVocabularyInPrompt = currentCard?.stage === 'Learn'
    && vocabularyParts(currentCard.prompt, lesson?.vocabulary || []).some(part => part.highlighted);

  useEffect(() => {
    if (!cardAudio.ready) {
      setPronunciationAudioReadyKey(null);
      return;
    }
    if (!pronunciationAudioGateKey || !currentCard || isOffline) {
      setPronunciationAudioReadyKey(isOffline ? null : pronunciationAudioGateKey);
      return undefined;
    }

    let active = true;
    setPronunciationAudioReadyKey(null);
    const fallbackTimer = setTimeout(() => {
      if (!active) return;
      addDiagnosticBreadcrumb('pronunciation_audio_gate_timeout', {
        card_number: cardIndex + 1,
      });
      setPronunciationAudioReadyKey(pronunciationAudioGateKey);
    }, COURSE_AUDIO_FALLBACK_MS);

    void preloadPronunciationAudioWithRetry(
      () => preloadCardAudio(currentCard),
      2,
    ).then((preloadResult) => {
      if (!active) return;
      clearTimeout(fallbackTimer);
      addDiagnosticBreadcrumb('pronunciation_audio_gate_ready', {
        attempts: preloadResult.attempts,
        card_number: cardIndex + 1,
        loaded: preloadResult.loaded,
      });
      setPronunciationAudioReadyKey(pronunciationAudioGateKey);
    });

    return () => {
      active = false;
      clearTimeout(fallbackTimer);
    };
  }, [cardAudio.ready, cardIndex, currentCard, isOffline, preloadCardAudio, pronunciationAudioGateKey]);

  useEffect(() => {
    if (!isOffline) {
      offlinePronunciationPromptedRef.current = false;
      setOfflinePronunciationAccepted(false);
      return;
    }
    if (
      !isPronunciation
      || !cardAudio.ready
      || isComplete
      || isCompletedSectionPicker
      || offlinePronunciationPromptedRef.current
    ) return;

    offlinePronunciationPromptedRef.current = true;
    setOfflinePronunciationAccepted(false);
    addDiagnosticBreadcrumb('pronunciation_offline_warning_shown', {
      card_number: cardIndex + 1,
    });
    Alert.alert(
      ui(lang, 'Advertencia'),
      ui(lang, 'Tu conexión se perdió. Continuaremos sin calificación de pronunciación; solo podrás escuchar tu respuesta.'),
      [
        { onPress: onExit, style: 'destructive', text: ui(lang, 'Salir') },
        {
          onPress: () => {
            addDiagnosticBreadcrumb('pronunciation_offline_practice_accepted', {
              card_number: cardIndex + 1,
            });
            setOfflinePronunciationAccepted(true);
          },
          text: ui(lang, 'Continuar'),
        },
      ],
      { cancelable: false },
    );
  }, [cardAudio.ready, cardIndex, isComplete, isCompletedSectionPicker, isOffline, isPronunciation, onExit]);

  useEffect(() => {
    newVocabularyEmphasis.stopAnimation();
    newVocabularyEmphasis.setValue(0);
    if (!hasNewVocabularyInPrompt || reduceMotion) return undefined;

    const animation = Animated.timing(newVocabularyEmphasis, {
      duration: 900,
      easing: Easing.inOut(Easing.cubic),
      toValue: 1,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [cardIndex, cardRunId, hasNewVocabularyInPrompt, newVocabularyEmphasis, reduceMotion]);

  const replayPrompt = useCallback(() => {
    if (!visiblePromptAudio.trim()) return;
    if (replyImageAfterPrompt(currentCard)) {
      setActiveTurnImageUrl(null);
      setReplyImageAttempt((attempt) => attempt + 1);
      setPromptAutoplayFinished(false);
      if (promptAutoplayFallbackTimerRef.current) clearTimeout(promptAutoplayFallbackTimerRef.current);
      promptAutoplayFallbackTimerRef.current = null;
      promptAutoplayAwaitingRef.current = true;
      promptAutoplayWasPlayingRef.current = false;
    }
    if (currentCard?.audio_turns?.length) {
      if (promptTurnSequence) {
        playAudioSequence(
          promptTurnSequence,
          isPronunciation ? 'pronunciation_slow' : 'prompt',
          isPronunciation ? 'split-ing-turns' : 'prompt-turns',
        );
      } else {
        addDiagnosticBreadcrumb('course_audio_turn_sequence_invalid', { purpose: 'prompt' });
      }
      return;
    }
    if (promptHasVisualBlank) {
      if (completionPromptSource) {
        playAudioSource(completionPromptSource, 'prompt', 'completion-prompt');
      }
      return;
    }
    if (isPronunciation) {
      playAudio(visiblePromptAudio, 'pronunciation_slow', 'split-ing');
      return;
    }
    playAudio(
      visiblePromptAudio,
      'prompt',
      visiblePromptAudio.trim().toLowerCase() === 'what is it?' ? 'question' : 'prompt',
    );
  }, [completionPromptSource, currentCard, isPronunciation, playAudio, playAudioSequence, playAudioSource, promptHasVisualBlank, promptTurnSequence, visiblePromptAudio]);

  // A Learn photo of someone breaking a rule rings the rule buzzer and blinks its prohibit sign
  // before the line; the voice starts once the buzzer has rung out, never over it.
  const withRuleBuzz = useCallback((speak: () => void) => {
    if (prohibitLeadTimerRef.current) clearTimeout(prohibitLeadTimerRef.current);
    prohibitLeadTimerRef.current = null;
    if (!learnProhibitSign(currentCard)) { speak(); return; }
    setLearnProhibitBlinkKey(key => key + 1);
    if (reduceMotion || !isAppActive) { speak(); return; }
    playMissionSound('rule-buzz');
    prohibitLeadTimerRef.current = setTimeout(() => {
      prohibitLeadTimerRef.current = null;
      speak();
    }, PROHIBIT_LEAD_MS);
  }, [currentCard, isAppActive, playMissionSound, reduceMotion]);

  const playDecisionSequence = useCallback((purpose: 'prompt' | 'answer'): Promise<boolean> => {
    const previous = decisionPlaybackRef.current;
    if (previous) { clearTimeout(previous.timer); previous.gate.fail(); }
    decisionPlaybackRef.current = null;
    const sequence = purpose === 'prompt' ? promptTurnSequence : answerTurnSequence;
    if (decisionPausedRef.current) return Promise.resolve(false);
    if (purpose === 'answer' && !sequence?.length && !currentCard?.answer_audio_text && !currentCard?.answer_audio_turns?.length) {
      // A fact-report decision may end with the success cue, without inventing a spoken reply.
      return new Promise(resolve => setTimeout(() => resolve(!decisionPausedRef.current), 520));
    }
    if (!sequence?.length) return Promise.resolve(false);
    const gate = createDecisionPlaybackGate(sequence.length);
    const owner = { gate, timer: setTimeout(() => gate.fail(), COURSE_AUDIO_FALLBACK_MS), armed: false, progress: '' };
    decisionPlaybackRef.current = owner;
    missionCuePlayer.pause();
    const start = () => {
      if (decisionPlaybackRef.current !== owner || decisionPausedRef.current) { gate.fail(); return; }
      playAudioSequence(sequence, purpose, 'conversation-decision', {
        onStarted: () => { if (decisionPlaybackRef.current === owner) { owner.armed = true; gate.arm(); } },
        onFailure: () => gate.fail(),
      });
    };
    // Let the immediate success cue finish before the response takes audio focus.
    if (purpose === 'answer') setTimeout(start, 520);
    else start();
    return gate.promise.then(played => {
      clearTimeout(owner.timer);
      if (decisionPlaybackRef.current !== owner) return false;
      decisionPlaybackRef.current = null;
      if (!played) {
        audioPlaybackRequestRef.current += 1;
        audioPlaylistRef.current.pause();
      }
      return played;
    });
  }, [answerTurnSequence, currentCard, missionCuePlayer, playAudioSequence, promptTurnSequence]);

  useEffect(() => {
    const owner = decisionPlaybackRef.current;
    if (!owner?.armed) return;
    const progress = `${audioPlaylistStatus.currentIndex}:${audioPlaylistStatus.currentTime}`;
    if (audioPlaylistStatus.playing && progress !== owner.progress) {
      owner.progress = progress;
      clearTimeout(owner.timer);
      owner.timer = setTimeout(() => owner.gate.fail(), COURSE_AUDIO_FALLBACK_MS);
    }
    owner.gate.observe(audioPlaylistStatus);
  }, [audioPlaylistStatus]);

  useEffect(() => () => {
    const owner = decisionPlaybackRef.current;
    decisionPlaybackRef.current = null;
    if (owner) { clearTimeout(owner.timer); owner.gate.fail(); }
  }, [cardIndex]);

  const playMissionCueAt = useCallback((cueIndex: number) => {
    if (isMissionDecision) {
      setMissionInteractionReady(false);
      setMissionCueUnavailable(false);
      const requestId = ++missionCueRequestRef.current;
      void playDecisionSequence('prompt').then(played => {
        if (missionCueRequestRef.current !== requestId) return;
        setMissionInteractionReady(played);
        setMissionCueUnavailable(!played);
      });
      return;
    }
    missionCuePosition.current = { card: cardIndex, index: cueIndex };
    if (missionCueFallbackTimerRef.current) clearTimeout(missionCueFallbackTimerRef.current);
    // Assessed English speech owns the audio session. Decorative transition
    // sounds must never mask or race the clue the learner needs to answer.
    stopMissionSound();
    missionCuePlayer.pause();
    setMissionInteractionReady(false);
    setMissionCueUnavailable(false);
    missionCueAwaitingRef.current = true;
    missionCueWasPlayingRef.current = false;
    const requestId = ++missionCueRequestRef.current;
    missionCueFallbackTimerRef.current = setTimeout(() => {
      if (missionCueRequestRef.current !== requestId) return;
      missionCueFallbackTimerRef.current = null;
      missionCueAwaitingRef.current = false;
      missionCueWasPlayingRef.current = false;
      setMissionCueUnavailable(true);
      // Audio never reported back. Offer the replay button, but hand the scene
      // to the learner anyway: a silent clue must cost a replay, not the lesson.
      setMissionInteractionReady(true);
    }, COURSE_AUDIO_FALLBACK_MS);

    const cueTurn = promptTurnSequence?.[missionOrder[cueIndex] ?? cueIndex];
    const cueAsset = cueTurn?.asset ?? missionCueAsset;
    if (!cueAsset) {
      replayPrompt();
      return;
    }
    // A rule's clue shows its prohibit sign and rings the buzzer first; the voice waits until the
    // buzzer has rung out, so the two never overlap.
    const ruleCue = currentCard?.mission_game?.cues[missionOrder[cueIndex] ?? cueIndex];
    const ruleSign = missionProhibitSign(currentCard, ruleCue);
    const ruleBuzzStartedAt = Date.now();
    const ruleBuzzLead = ruleSign && !reduceMotion && isAppActive ? PROHIBIT_LEAD_MS : 0;
    if (ruleSign) {
      setMissionProhibitBlink({ cueIndex, key: ruleBuzzStartedAt });
      if (ruleBuzzLead) playMissionSound('rule-buzz');
    }

    void (async () => {
      // Prefer the app-owned local copy. Awaiting this specific asset prevents
      // the mission from racing the lesson-wide background cache on first load.
      const cachedSource = isOffline ? null : await cacheCourseAudioAsset(cueAsset);
      const source = cachedSource ?? lessonAudioAssetSource(cueAsset);
      const preloaded = await ensureAudioPreloaded(source);
      if (
        !preloaded
        || !audioPlayerActiveRef.current
        || missionCueRequestRef.current !== requestId
      ) {
        if (missionCueRequestRef.current === requestId) {
          throw new Error('The mission clue audio could not be prepared.');
        }
        return;
      }

      const buzzRemaining = ruleBuzzLead - (Date.now() - ruleBuzzStartedAt);
      if (buzzRemaining > 0) await new Promise(resolve => setTimeout(resolve, buzzRemaining));
      if (
        !audioPlayerActiveRef.current
        || missionCueRequestRef.current !== requestId
      ) return;
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });
      if (
        !audioPlayerActiveRef.current
        || missionCueRequestRef.current !== requestId
      ) return;

      missionCuePlayer.pause();
      missionCuePlayer.replace(source);
      addDiagnosticBreadcrumb('mission_cue_started', {
        cue_index: cueIndex + 1,
        source: cachedSource ? 'cache' : 'remote',
      });
      missionCuePlayer.play();
    })().catch((playbackError) => {
      if (missionCueRequestRef.current !== requestId) return;
      captureDiagnosticError(
        playbackError,
        'mission_cue_playback',
        { cue_index: cueIndex + 1 },
        'warning',
      );
      if (missionCueFallbackTimerRef.current) clearTimeout(missionCueFallbackTimerRef.current);
      missionCueFallbackTimerRef.current = null;
      missionCueAwaitingRef.current = false;
      missionCueWasPlayingRef.current = false;
      setMissionCueUnavailable(true);
      setMissionInteractionReady(true);
    });
  }, [cardIndex, currentCard, ensureAudioPreloaded, isAppActive, isOffline, isMissionDecision, missionCueAsset, missionCuePlayer, missionOrder, playDecisionSequence, playMissionSound, promptTurnSequence, reduceMotion, replayPrompt, stopMissionSound]);

  useEffect(() => {
    if (!showMissionKickoff || !isAppActive || !cardAudio.ready) return undefined;
    playMissionSound('mission-start');
    const timer = setTimeout(playMissionIntro, 420);
    return () => clearTimeout(timer);
  }, [cardAudio.ready, isAppActive, playMissionIntro, playMissionSound, showMissionKickoff]);

  // An act closes when the next beat belongs to the next chapter. Deriving it
  // from the step the learner just took keeps resumes and section jumps quiet.
  useEffect(() => {
    const previousIndex = missionChapterBreakFromRef.current;
    missionChapterBreakFromRef.current = cardIndex;
    if (previousIndex === null) return;
    const closing = missionChapterBreakForAdvance(lesson, previousIndex, cardIndex);
    if (closing) setMissionChapterBreak(closing);
  }, [cardIndex, lesson]);
  // No voice may start under the act card: the learner is reading it and the bar
  // promises the next act begins when it fills. The break is set by the effect
  // above, one render after the step, so that render also counts as held, or the
  // next beat's voice would slip in before the card appears.
  const missionChapterBreakFrom = missionChapterBreakFromRef.current;
  const missionChapterBreakHoldsAudio = Boolean(missionChapterBreak)
    || (missionChapterBreakFrom !== null && missionChapterBreakFrom !== cardIndex
      && Boolean(missionChapterBreakForAdvance(lesson, missionChapterBreakFrom, cardIndex)));

  const introduceHelp = completedLessonMode === 'standard' && !qaMode
    && isFirstSectionHelpIntroduction(lesson, cardIndex);
  const help = useContextualHelp({
    cardKey: `${lessonId}:${cardIndex}:${cardRunId}`,
    introKey: introduceHelp ? lessonId : undefined,
    storageKey: `${HELP_STORAGE_PREFIX}:${profile.userId || profile.displayName.trim().toLowerCase()}`,
    storage: AsyncStorage,
    ready: Boolean(currentCard) && isAppActive && cardAudio.ready && !isPageTurning
      && !sectionBriefing && !missionChapterBreak && !isCompletedSectionPicker && !isComplete
      && !showMissionLandscapeMenu && !showSentenceTranslation && !isPronunciation
      && (introduceHelp || !isAutomaticSingleCard)
      && !courseAudioPlaybackStatus.playing && !missionCuePlayerStatus.playing
      && (introduceHelp || currentCard!.options.length > 1)
      && result === null && !attemptedCards.has(cardIndex)
      && (isMissionGameCard ? missionInteractionReady : !promptAudio.trim() || promptAutoplayFinished),
  });
  const showHelp = help.visible;
  const decisionHelpPaused = isMissionDecision && (showHelp || tutor.visible);
  decisionPausedRef.current = !isAppActive || showHelp || tutor.visible || isPageTurning;
  useEffect(() => {
    if (!decisionPausedRef.current) return;
    decisionPlaybackRef.current?.gate.fail();
  }, [isAppActive, showHelp, tutor.visible, isPageTurning]);

  useEffect(() => {
    if (
      !missionExperience
      || !currentCard?.mission_game
      || !usesMissionGameSurface
      || isPageTurning
      || showMissionKickoff
      || isRetakePrompt
      // A clue that starts under the act card is a clue nobody hears.
      || missionChapterBreakHoldsAudio
      || result !== null
      || !isAppActive
      || decisionHelpPaused
      || !cardAudio.ready
    ) return undefined;
    const timer = setTimeout(() => playMissionCueAt(missionCuePosition.current.card === cardIndex ? missionCuePosition.current.index : 0), 180);
    return () => clearTimeout(timer);
  }, [cardAudio.ready, cardIndex, currentCard?.mission_game, isAppActive, isPageTurning, missionChapterBreakHoldsAudio, missionExperience, playMissionCueAt, result, showMissionKickoff, isRetakePrompt, usesMissionGameSurface, decisionHelpPaused]);

  // Tap a word to hear it alone with its Spanish above it (user decision 2026-12-29). The card's own voice
  // stops for the word and then says its line again, so every flow that waits for that voice still ends.
  const hideSentenceTranslation = useCallback(() => {
    if (translationHideTimerRef.current) clearTimeout(translationHideTimerRef.current);
    translationHideTimerRef.current = null;
    translationOpacity.stopAnimation();
    setShowSentenceTranslation(false);
  }, [translationOpacity]);
  const pauseForTappedWord = () => {
    help.interact();
    hideSentenceTranslation();
    if (courseAudioPlaybackStatus.playing) {
      const requestId = audioPlaybackRequestRef.current;
      const sequence = Boolean(activeAudioSequence);
      resumeAfterWordRef.current = () => {
        if (audioPlaybackRequestRef.current !== requestId || !audioPlayerActiveRef.current) return;
        if (sequence) audioPlaylistRef.current.play();
        else void audioPlayerRef.current.seekTo(0).then(() => {
          if (audioPlaybackRequestRef.current === requestId && audioPlayerActiveRef.current) audioPlayerRef.current.play();
        }).catch(() => undefined);
      };
    }
    audioPlayerRef.current.pause();
    audioPlaylistRef.current.pause();
  };
  const resumeAfterTappedWord = () => {
    const resume = resumeAfterWordRef.current;
    resumeAfterWordRef.current = null;
    if (!helpVisibleRef.current) resume?.();
  };
  const wordTaps = useWordTapController(lessonHasWordTaps(lessonId, lang), `${lessonId}:${cardIndex}:${cardRunId}:${isAppActive}`,
    pauseForTappedWord, resumeAfterTappedWord);
  stopTappedWordRef.current = () => { resumeAfterWordRef.current = null; wordTaps.stopSound(); };
  const helpVisibleRef = useRef(showHelp);
  helpVisibleRef.current = showHelp || tutor.visible;
  const openTutor = () => {
    if (!tutorContext || pageTurnBusy.current) return;
    help.dismiss();
    stopTappedWordRef.current(); wordTaps.clear();
    audioPlaybackRequestRef.current += 1;
    audioPlayerRef.current.pause(); audioPlaylistRef.current.pause(); stopMissionSound();
    tutor.open();
  };
  const helpAdvancePendingRef = useRef<string | null>(null);
  const helpCardKey = `${lessonId}:${cardIndex}:${cardRunId}`;
  const learnTranslation = useLearnTranslationPreview(currentCard, helpCardKey,
    loadedTeachingImageKey === helpCardKey && isAppActive && cardAudio.ready
      && !isPageTurning && !sectionBriefing && !showHelp && !isComplete && !isCompletedSectionPicker,
    courseAudioPlaybackStatus.playing);
  // Written-choice Recognize and Listen cards: Traducir shows every choice's Spanish
  // for the shared three-second window, only when tapped (2026-11-18). Mission
  // conversation decisions carry their own button in MissionConversationDecision.
  const showOptionTranslateButton = !isMissionGameCard && !isSentenceCard
    && optionTranslationsAvailable(currentCard);
  const optionTranslation = useManualSentenceTranslation(helpCardKey);

  const openSentenceTranslation = useCallback(() => {
    if (translationHideTimerRef.current) clearTimeout(translationHideTimerRef.current);
    wordTaps.clear();
    translationOpacity.stopAnimation();
    translationOpacity.setValue(0);
    setShowSentenceTranslation(true);
    Animated.timing(translationOpacity, {
      duration: 160,
      toValue: 1,
      useNativeDriver: true,
    }).start();
    translationHideTimerRef.current = setTimeout(() => {
      translationHideTimerRef.current = null;
      Animated.timing(translationOpacity, {
        duration: 240,
        toValue: 0,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setShowSentenceTranslation(false);
      });
    }, 2760);
  }, [translationOpacity, wordTaps.clear]);

  const handlePromptPress = useCallback(() => {
    if (useCompactHeaderInstruction || !visiblePromptText.trim()) return;
    help.interact();
    openSentenceTranslation();
  }, [help.interact, openSentenceTranslation, useCompactHeaderInstruction, visiblePromptText]);

  // Never selects or grades a choice. A card with an English question above the
  // photo also shows that question's Spanish, as a tap on the question would.
  const handleOptionTranslatePress = useCallback(() => {
    if (!showOptionTranslateButton) return;
    help.interact();
    optionTranslation.open();
    // A Listen prompt is the heard cue, so it is never translated.
    if (currentCard?.stage === 'Recognize' && !useCompactHeaderInstruction && visiblePromptText.trim()) openSentenceTranslation();
  }, [currentCard?.stage, help.interact, openSentenceTranslation, optionTranslation.open, showOptionTranslateButton,
    useCompactHeaderInstruction, visiblePromptText]);

  const handleReplayButtonPress = useCallback(() => {
    if (!phraseReplayAvailable) return;
    help.interact();
    if (isPronunciation) {
      setPronunciationReplayRequestId((current) => current + 1);
      return;
    }
    if (correctRecognizeReplayText) {
      if (currentCard?.answer_audio_turns?.length) {
        const sequence = findCourseAudioTurnSequence(currentCard, 'answer');
        if (sequence) playAudioSequence(sequence, 'prompt', 'answer-turns');
        else addDiagnosticBreadcrumb('course_audio_turn_sequence_invalid', { purpose: 'answer' });
        return;
      }
      playAudio(correctRecognizeReplayText, 'prompt', 'answer');
      return;
    }
    withRuleBuzz(replayPrompt);
  }, [correctRecognizeReplayText, currentCard, help.interact, isPronunciation, phraseReplayAvailable, playAudio, playAudioSequence, replayPrompt, withRuleBuzz]);

  useEffect(() => {
    if (translationHideTimerRef.current) clearTimeout(translationHideTimerRef.current);
    translationHideTimerRef.current = null;
    translationOpacity.stopAnimation();
    translationOpacity.setValue(0);
    setShowSentenceTranslation(false);
    setPronunciationReplayAvailable(false);
  }, [cardIndex, translationOpacity]);

  useEffect(() => {
    setFurthestCardIndex((current) => Math.max(current, cardIndex));
  }, [cardIndex]);

  useEffect(() => {
    if (!lesson) return;
    // Prepare the active card (important for QA jumps) plus the next two cards.
    for (let index = cardIndex; index <= Math.min(cardIndex + 2, lesson.cards.length - 1); index += 1) {
      void preloadCardAudio(lesson.cards[index]);
      void preloadCardImages(lesson.cards[index]);
    }
  }, [cardIndex, lesson, preloadCardAudio, preloadCardImages]);

  useEffect(() => {
    if (!lesson || isOffline) return undefined;
    let active = true;
    void cacheLessonAudio(lesson).then((cacheResult) => {
      if (!active) return;
      addDiagnosticBreadcrumb('lesson_audio_cache_finished', {
        cached: cacheResult.cached,
        failed: cacheResult.failed,
        total: cacheResult.total,
      });
    });
    return () => {
      active = false;
    };
  }, [isOffline, lesson]);

  useEffect(() => {
    audioPlaybackRequestRef.current += 1;
    audioPlayerRef.current.pause();
    audioPlaylistRef.current.pause();
    setActiveAudioSequence(null);
    setActiveTurnImageUrl(null);
    singleCardAudioAwaitingRef.current = false;
    singleCardAudioWasPlayingRef.current = false;
    if (singleCardAdvanceTimerRef.current) clearTimeout(singleCardAdvanceTimerRef.current);
    if (singleCardFallbackTimerRef.current) clearTimeout(singleCardFallbackTimerRef.current);
    if (promptAutoplayFallbackTimerRef.current) clearTimeout(promptAutoplayFallbackTimerRef.current);
    if (missionCueFallbackTimerRef.current) clearTimeout(missionCueFallbackTimerRef.current);
    singleCardAdvanceTimerRef.current = null;
    singleCardFallbackTimerRef.current = null;
    promptAutoplayFallbackTimerRef.current = null;
    missionCueFallbackTimerRef.current = null;
    promptAutoplayAwaitingRef.current = false;
    promptAutoplayWasPlayingRef.current = false;
    missionCueAwaitingRef.current = false;
    missionCueWasPlayingRef.current = false;
    missionCueRequestRef.current += 1;
    if (prohibitLeadTimerRef.current) clearTimeout(prohibitLeadTimerRef.current);
    prohibitLeadTimerRef.current = null;
    setMissionProhibitBlink(null);
    setMissionInteractionReady(false);
    setMissionCueUnavailable(false);
    setPromptAutoplayFinished(false);
  }, [cardIndex]);

  useEffect(() => {
    setDiagnosticContext({
      cardIndex,
      lessonId,
      prompt: currentCard?.prompt,
      qaMode,
      operation: 'card_active',
      stage: currentCard?.stage,
      totalCards: lesson?.cards.length,
    });
  }, [cardIndex, currentCard?.prompt, currentCard?.stage, lesson?.cards.length, lessonId, qaMode]);

  useEffect(() => {
    if (
      !isAppActive
      || isCompletedSectionPicker
      || isPageTurning
      || missionChapterBreakHoldsAudio
      || sectionBriefing
      || !currentCard
      || isPronunciation
      || !cardAudio.ready
      || result !== null
      || (missionExperience && Boolean(currentCard.mission_game))
    ) return undefined;
    if ((!promptAudio.trim() || promptHasVisualBlank) && !completionPromptSource && !promptTurnSequence) {
      promptAutoplayAwaitingRef.current = false;
      promptAutoplayWasPlayingRef.current = false;
      setPromptAutoplayFinished(true);
      return undefined;
    }
    promptAutoplayAwaitingRef.current = true;
    promptAutoplayWasPlayingRef.current = false;
    if (replyImageAfterPrompt(currentCard)) {
      setActiveTurnImageUrl(null);
      setReplyImageAttempt((attempt) => attempt + 1);
    }
    promptAutoplayFallbackTimerRef.current = setTimeout(() => {
      promptAutoplayFallbackTimerRef.current = null;
      // Recovery can offer replay, but a timeout neither proves the line finished
      // nor prevents a slow, healthy reply prompt from finishing later.
      if (!replyImageAfterPrompt(currentCard)) promptAutoplayAwaitingRef.current = false;
      setPromptAutoplayFinished(true);
    }, COURSE_AUDIO_FALLBACK_MS);
    const timer = setTimeout(() => withRuleBuzz(() => {
      singleCardAudioAwaitingRef.current = isAutomaticSingleCard;
      singleCardAudioWasPlayingRef.current = false;
      if (currentCard.audio_turns?.length) {
        if (promptTurnSequence) {
          playAudioSequence(promptTurnSequence, 'prompt', 'prompt-turns');
        } else {
          addDiagnosticBreadcrumb('course_audio_turn_sequence_invalid', { purpose: 'prompt' });
        }
      } else if (completionPromptSource) {
        playAudioSource(completionPromptSource, 'prompt', 'completion-prompt');
      } else {
        playAudio(
          promptAudio,
          'prompt',
          promptAudio.trim().toLowerCase() === 'what is it?' ? 'question' : 'prompt',
        );
      }
    }), 120);
    return () => {
      clearTimeout(timer);
      if (prohibitLeadTimerRef.current) clearTimeout(prohibitLeadTimerRef.current);
      prohibitLeadTimerRef.current = null;
      if (promptAutoplayFallbackTimerRef.current) clearTimeout(promptAutoplayFallbackTimerRef.current);
      promptAutoplayFallbackTimerRef.current = null;
      promptAutoplayAwaitingRef.current = false;
    };
  }, [cardAudio.ready, cardIndex, completionPromptSource, currentCard, isAppActive, isAutomaticSingleCard, isCompletedSectionPicker, isPageTurning, isPronunciation, missionChapterBreakHoldsAudio, missionExperience, playAudio, playAudioSequence, playAudioSource, promptAudio, promptHasVisualBlank, promptTurnSequence, result, sectionBriefing, withRuleBuzz]);

  useEffect(() => {
    if (!promptAutoplayAwaitingRef.current) return;
    const replyImage = replyImageAfterPrompt(currentCard);
    if (replyImage && audioPlaybackStartedRequestRef.current !== audioPlaybackRequestRef.current) return;
    if (courseAudioPlaybackStatus.playing) promptAutoplayWasPlayingRef.current = true;
    if (
      !courseAudioPlaybackStatus.error &&
      (!courseAudioPlaybackStatus.didJustFinish || !promptAutoplayWasPlayingRef.current)
    ) return;

    promptAutoplayAwaitingRef.current = false;
    promptAutoplayWasPlayingRef.current = false;
    if (promptAutoplayFallbackTimerRef.current) {
      clearTimeout(promptAutoplayFallbackTimerRef.current);
      promptAutoplayFallbackTimerRef.current = null;
    }
    setPromptAutoplayFinished(true);
    if (!courseAudioPlaybackStatus.error) {
      if (replyImage) setActiveTurnImageUrl(replyImage);
    }
  }, [currentCard, courseAudioPlaybackStatus.didJustFinish, courseAudioPlaybackStatus.error, courseAudioPlaybackStatus.playing]);

  useEffect(() => {
    if (missionIntroAwaitingRef.current) {
      if (courseAudioPlaybackStatus.playing) missionIntroWasPlayingRef.current = true;
      if (
        courseAudioPlaybackStatus.error
        || (courseAudioPlaybackStatus.didJustFinish && missionIntroWasPlayingRef.current)
      ) {
        missionIntroAwaitingRef.current = false;
        missionIntroWasPlayingRef.current = false;
        if (missionIntroFallbackTimerRef.current) clearTimeout(missionIntroFallbackTimerRef.current);
        missionIntroFallbackTimerRef.current = null;
        setMissionKickoffAudioReady(true);
      }
    }

    if (!missionCueAwaitingRef.current) return;
    if (missionCuePlayerStatus.playing) {
      missionCueWasPlayingRef.current = true;
      setMissionCueUnavailable(false);
    }
    if (
      !missionCuePlayerStatus.error
      && (!missionCuePlayerStatus.didJustFinish || !missionCueWasPlayingRef.current)
    ) return;

    missionCueAwaitingRef.current = false;
    missionCueWasPlayingRef.current = false;
    if (missionCueFallbackTimerRef.current) clearTimeout(missionCueFallbackTimerRef.current);
    missionCueFallbackTimerRef.current = null;
    // Either way the scene becomes tappable. A clue that failed to sound leaves
    // the replay prompt up, but it can never strand the learner on a dead card.
    setMissionCueUnavailable(Boolean(missionCuePlayerStatus.error));
    setMissionInteractionReady(true);
  }, [
    courseAudioPlaybackStatus.didJustFinish,
    courseAudioPlaybackStatus.error,
    courseAudioPlaybackStatus.playing,
    missionCuePlayerStatus.didJustFinish,
    missionCuePlayerStatus.error,
    missionCuePlayerStatus.playing,
  ]);

  useEffect(() => {
    sectionBriefingRef.current = sectionBriefing;
  }, [sectionBriefing]);

  // The `Automático` pill drains over the same window the advance timer uses, so
  // the learner can see that the card will move on by itself.
  const startAutomaticCountdown = useCallback(() => {
    automaticCountdown.stopAnimation();
    if (reduceMotion) {
      automaticCountdown.setValue(1);
      return;
    }
    automaticCountdown.setValue(0);
    Animated.timing(automaticCountdown, {
      duration: AUTOMATIC_CARD_DWELL_MS,
      easing: Easing.linear,
      toValue: 1,
      useNativeDriver: true,
    }).start();
  }, [automaticCountdown, reduceMotion]);

  useEffect(() => {
    automaticCountdown.stopAnimation();
    automaticCountdown.setValue(0);
  }, [automaticCountdown, cardIndex, cardRunId]);

  const commitAdvance = useCallback(() => {
    startPageTurn(1, () => {
      setCardIndex((current) => current + 1);
      pronunciationPassHandledRef.current = false;
      setGrammarCompleted(false);
      setSelectedId(null);
      setSelectedIds([]);
      setResult(null);
    });
  }, [startPageTurn]);

  useEffect(() => {
    let current = true;
    void dictationPreference.declined(profile.userId || '').then(declined => { if (current) setDictationDeclined(declined); });
    void dictationPreference.shown(profile.userId || '').then(count => { if (current) dictationShown.current = count; });
    return () => { current = false; };
  }, [profile.userId]);

  // Offered only when a full run reaches its last card: not after replaying a
  // section, reviewing mistakes, signed out, or on a build without a camera.
  // QA shows it even after `No me interesa` so it can always be tested (2026-12-04).
  const offerDictation = useCallback(() => {
    if (!lesson || (dictationDeclined && !qaMode) || completedLessonMode !== 'standard') return;
    if (!getAccountSession() || !dictationCameraAvailable()) return;
    const items = pickDictationItems(lesson);
    // A repeated end-of-lesson advance never restarts a dictation already offered or running.
    const brief = dictationShown.current >= FULL_INVITATIONS;
    if (items.length) setDictation(current => current ?? { phase: 'offer', items, brief });
  }, [completedLessonMode, dictationDeclined, lesson, qaMode]);

  const dictationOffered = dictation?.phase === 'offer';
  useEffect(() => {
    if (!dictationOffered) return;
    dictationShown.current += 1;
    void dictationPreference.setShown(profile.userId || '', dictationShown.current);
  }, [dictationOffered, profile.userId]);

  const advance = useCallback(() => {
    if (!lesson || !cardAudioReadyRef.current) return;
    // A tapped word keeps its card on screen until its Spanish has been read.
    if (helpVisibleRef.current || wordTaps.holdingRef.current) {
      helpAdvancePendingRef.current = helpCardKey;
      return;
    }
    if (pageTurnBusy.current) return;
    if (AppState.currentState !== 'active') {
      appWasInterruptedRef.current = true;
      addDiagnosticBreadcrumb('card_advance_blocked_background', {
        card_number: cardIndex + 1,
      });
      return;
    }
    addDiagnosticBreadcrumb('card_advanced', {
      from_card: cardIndex + 1,
      to_card: Math.min(cardIndex + 2, lesson.cards.length),
    });
    constructionReplyRun.current++;
    constructionReplyGate.current?.fail();
    constructionReplyGate.current = null;
    setConstructionReplyError(false);
    setConstructionReplyReady(false);
    answerAudioAwaitingRef.current = false;
    answerAudioStartedRef.current = false;
    answerAudioWasPlayingRef.current = false;
    if (answerAudioTimerRef.current) {
      clearTimeout(answerAudioTimerRef.current);
      answerAudioTimerRef.current = null;
    }
    if (answerAdvanceTimerRef.current) {
      clearTimeout(answerAdvanceTimerRef.current);
      answerAdvanceTimerRef.current = null;
    }
    grammarAnswerAwaitingRef.current = false;
    grammarAnswerWasPlayingRef.current = false;
    grammarCompletionHandledRef.current = false;
    correctChoiceHandledRef.current = false;
    if (grammarAudioTimerRef.current) {
      clearTimeout(grammarAudioTimerRef.current);
      grammarAudioTimerRef.current = null;
    }
    singleCardAudioAwaitingRef.current = false;
    singleCardAudioWasPlayingRef.current = false;
    if (singleCardAdvanceTimerRef.current) {
      clearTimeout(singleCardAdvanceTimerRef.current);
      singleCardAdvanceTimerRef.current = null;
    }
    if (singleCardFallbackTimerRef.current) {
      clearTimeout(singleCardFallbackTimerRef.current);
      singleCardFallbackTimerRef.current = null;
    }
    if (
      completedLessonMode === 'review' &&
      reviewStageBounds &&
      cardIndex >= reviewStageBounds.end
    ) {
      audioPlaybackRequestRef.current += 1;
      audioPlayerRef.current.pause();
      audioPlaylistRef.current.pause();
      setActiveAudioSequence(null);
      setActiveTurnImageUrl(null);
      setCompletedLessonMode('review-complete');
      setReviewStageBounds(null);
      setGrammarCompleted(false);
      setSelectedId(null);
      setSelectedIds([]);
      setResult(null);
      return;
    }
    if (completedLessonMode === 'errors') {
      const nextIndex = reviewQueue[reviewQueue.indexOf(cardIndex) + 1];
      if (nextIndex === undefined) {
        setCelebrateResult(true);
        setIsComplete(true);
      } else {
        startPageTurn(1, () => {
          setCardIndex(nextIndex);
          pronunciationPassHandledRef.current = false;
          setGrammarCompleted(false);
          setSelectedId(null);
          setSelectedIds([]);
          setResult(null);
        });
      }
      return;
    }
    if (cardIndex >= lesson.cards.length - 1) {
      setCelebrateResult(true);
      setIsComplete(true);
      offerDictation();
      return;
    }
    // A section change shows a briefing instead of turning the page: the change
    // of surface is itself the transition, so no curl or arrival cue runs while a
    // briefing is entered or left. Derived from the authored stage boundaries;
    // replay, review, and QA jumps stay unchanged.
    const briefing = completedLessonMode === 'standard' && !qaMode && !missionExperience
      ? sectionBriefingForBoundary(lesson, cardIndex, lang)
      : null;
    if (briefing) {
      addDiagnosticBreadcrumb('lesson_section_briefing_shown', {
        done_stage: briefing.doneStage ?? '',
        next_stage: briefing.nextStage,
      });
      audioPlaybackRequestRef.current += 1;
      audioPlayerRef.current.pause();
      audioPlaylistRef.current.pause();
      setActiveAudioSequence(null);
      setActiveTurnImageUrl(null);
      setSectionReaction(answerReaction(lesson, briefing.doneStage, briefing.nextStage, lang, {
        known: answersKnownRef.current, earned: earnedCardsRef.current, ungraded: ungradedCardsRef.current,
        firstPicks: firstPicksRef.current,
      }));
      setSectionBriefing(briefing);
      return;
    }
    commitAdvance();
  }, [
    offerDictation,
    cardIndex,
    commitAdvance,
    completedLessonMode,
    lesson,
    missionExperience,
    helpCardKey,
    pageTurnBusy,
    qaMode,
    reviewStageBounds,
    reviewQueue,
    startPageTurn,
  ]);

  useEffect(() => {
    if (showHelp || tutor.visible || wordTaps.holding || !helpAdvancePendingRef.current) return;
    const pending = helpAdvancePendingRef.current;
    helpAdvancePendingRef.current = null;
    if (pending === helpCardKey) advance();
  }, [advance, helpCardKey, showHelp, tutor.visible, wordTaps.holding]);

  const completeAutomaticSingleCard = useCallback((awardScore = true) => {
    if (!cardAudioReadyRef.current) return;
    if (AppState.currentState !== 'active') {
      appWasInterruptedRef.current = true;
      return;
    }
    if (sectionBriefingRef.current) return;
    if (!isAutomaticSingleCard || singleCardAdvanceTimerRef.current) return;
    singleCardAudioAwaitingRef.current = false;
    singleCardAudioWasPlayingRef.current = false;
    if (singleCardFallbackTimerRef.current) {
      clearTimeout(singleCardFallbackTimerRef.current);
      singleCardFallbackTimerRef.current = null;
    }
    completeScoredCard(awardScore, awardScore);
    // The learner sees this same window drain in the `Automático` pill.
    startAutomaticCountdown();
    singleCardAdvanceTimerRef.current = setTimeout(() => {
      singleCardAdvanceTimerRef.current = null;
      advance();
    }, AUTOMATIC_CARD_DWELL_MS);
  }, [advance, completeScoredCard, isAutomaticSingleCard, startAutomaticCountdown]);

  useEffect(() => {
    if (!isAppActive) {
      appWasInterruptedRef.current = true;
      addDiagnosticBreadcrumb('lesson_backgrounded', {
        card_number: cardIndex + 1,
      });
      audioPlaybackRequestRef.current += 1;
      try {
        audioPlayerRef.current.pause();
        audioPlaylistRef.current.pause();
        missionCuePlayer.pause();
      } catch {
        // The player may already be unavailable while Android backgrounds it.
      }
      try {
        successChimePlayer.pause();
        tryAgainCuePlayer.pause();
      } catch {
        // A short feedback cue may already have completed.
      }
      if (answerAudioTimerRef.current) clearTimeout(answerAudioTimerRef.current);
      if (answerAdvanceTimerRef.current) clearTimeout(answerAdvanceTimerRef.current);
      if (grammarAudioTimerRef.current) clearTimeout(grammarAudioTimerRef.current);
      if (singleCardAdvanceTimerRef.current) clearTimeout(singleCardAdvanceTimerRef.current);
      if (singleCardFallbackTimerRef.current) clearTimeout(singleCardFallbackTimerRef.current);
      if (promptAutoplayFallbackTimerRef.current) clearTimeout(promptAutoplayFallbackTimerRef.current);
      if (missionCueFallbackTimerRef.current) clearTimeout(missionCueFallbackTimerRef.current);
      if (missionIntroFallbackTimerRef.current) clearTimeout(missionIntroFallbackTimerRef.current);
      answerAudioTimerRef.current = null;
      answerAdvanceTimerRef.current = null;
      grammarAudioTimerRef.current = null;
      singleCardAdvanceTimerRef.current = null;
      singleCardFallbackTimerRef.current = null;
      promptAutoplayFallbackTimerRef.current = null;
      missionCueFallbackTimerRef.current = null;
      missionIntroFallbackTimerRef.current = null;
      promptAutoplayAwaitingRef.current = false;
      promptAutoplayWasPlayingRef.current = false;
      missionCueAwaitingRef.current = false;
      missionCueWasPlayingRef.current = false;
      missionCueRequestRef.current += 1;
      missionIntroAwaitingRef.current = false;
      missionIntroWasPlayingRef.current = false;
      setMissionInteractionReady(false);
      setActiveAudioSequence(null);
      setActiveTurnImageUrl(null);
      help.interact();
      return;
    }

    if (!appWasInterruptedRef.current) return;
    appWasInterruptedRef.current = false;
    // A finished lesson has nothing to resume. The dictation camera backgrounds the
    // app; replaying the last card's advance would finish the lesson again and
    // reset the dictation to its offer, discarding the photo.
    if (isCompleteRef.current) return;
    addDiagnosticBreadcrumb('lesson_foregrounded', {
      card_number: cardIndex + 1,
    });
    if (isPronunciation || isMissionDecision) return;
    if (!usesMissionGameSurface) setCardRunId((current) => current + 1);

    if (qaMode && !qaAutoAdvance) return;
    if (answerAudioAwaitingRef.current && result === 'correct' && correctAnswerAudio) {
      answerAudioStartedRef.current = false;
      answerAudioWasPlayingRef.current = false;
      answerAdvanceTimerRef.current = setTimeout(() => {
        answerAdvanceTimerRef.current = null;
        if (!answerAudioAwaitingRef.current) return;
        answerAudioAwaitingRef.current = false;
        answerAudioStartedRef.current = false;
        answerAudioWasPlayingRef.current = false;
        advance();
      }, COURSE_AUDIO_FALLBACK_MS);
      playAnswerAfterChime(correctAnswerAudio);
      return;
    }

    if (result === 'correct' && correctAnswerAudio && !waitsForGrammarAnimation) {
      answerAdvanceTimerRef.current = setTimeout(() => {
        answerAdvanceTimerRef.current = null;
        advance();
      }, OFFLINE_ADVANCE_DELAY_MS);
      return;
    }

    if (grammarAnswerAwaitingRef.current && result === 'correct' && currentCard) {
      grammarAnswerWasPlayingRef.current = false;
      grammarAudioTimerRef.current = setTimeout(() => {
        grammarAudioTimerRef.current = null;
        if (!grammarAnswerAwaitingRef.current) return;
        grammarAnswerAwaitingRef.current = false;
        grammarAnswerWasPlayingRef.current = false;
        advance();
      }, COURSE_AUDIO_FALLBACK_MS);
      const completedSentence = fillCompletionPrompt(
        currentCard.prompt,
        optionLabelsForIds(currentCard, selectedIds.length ? selectedIds : selectedId ? [selectedId] : []),
      ) || currentCard.answer_audio_text || currentCard.audio_text || currentCard.prompt;
      playConstructionAnswer(currentCard, currentCard.answer_audio_text || completedSentence);
      return;
    }

    if (result === 'correct' && waitsForGrammarAnimation && grammarCompleted && !currentCard?.success_audio_turns?.length) {
      grammarAudioTimerRef.current = setTimeout(() => {
        grammarAudioTimerRef.current = null;
        advance();
      }, OFFLINE_ADVANCE_DELAY_MS);
    }
  }, [
    advance,
    cardIndex,
    correctAnswerAudio,
    currentCard,
    grammarCompleted,
    isAppActive,
    isPronunciation,
    isMissionDecision,
    missionCuePlayer,
    playAnswerAfterChime,
    playAudio,
    playConstructionAnswer,
    qaAutoAdvance,
    qaMode,
    result,
    selectedId,
    selectedIds,
    successChimePlayer,
    tryAgainCuePlayer,
    waitsForGrammarAnimation,
  ]);

  useEffect(() => {
    if (!isAppActive || !isAutomaticSingleCard || !singleCardAudioAwaitingRef.current) return;
    if (courseAudioPlaybackStatus.playing) singleCardAudioWasPlayingRef.current = true;
    if (courseAudioPlaybackStatus.error || (courseAudioPlaybackStatus.didJustFinish && singleCardAudioWasPlayingRef.current)) {
      completeAutomaticSingleCard();
    }
  }, [
    courseAudioPlaybackStatus.didJustFinish,
    courseAudioPlaybackStatus.error,
    courseAudioPlaybackStatus.playing,
    completeAutomaticSingleCard,
    isAppActive,
    isAutomaticSingleCard,
  ]);

  useEffect(() => {
    if (!isAppActive || !cardAudio.ready || !isAutomaticSingleCard) return undefined;
    singleCardFallbackTimerRef.current = setTimeout(completeAutomaticSingleCard, COURSE_AUDIO_FALLBACK_MS);
    return () => {
      if (singleCardFallbackTimerRef.current) clearTimeout(singleCardFallbackTimerRef.current);
      singleCardFallbackTimerRef.current = null;
    };
  }, [cardAudio.ready, cardIndex, completeAutomaticSingleCard, isAppActive, isAutomaticSingleCard]);

  useEffect(() => {
    if (
      !isAppActive ||
      isMissionDecision ||
      result !== 'correct' ||
      !currentCard ||
      waitsForGrammarAnimation ||
      Boolean(correctAnswerAudio) ||
      pauseForPronunciationReview ||
      (qaMode && !qaAutoAdvance)
    ) return undefined;
    const delay = isPronunciation ? 0 : 1000 + automaticAdvanceDelay;
    const timer = setTimeout(advance, delay);
    return () => clearTimeout(timer);
  }, [
    advance,
    automaticAdvanceDelay,
    correctAnswerAudio,
    currentCard,
    isAppActive,
    isPronunciation,
    isMissionDecision,
    pauseForPronunciationReview,
    qaAutoAdvance,
    qaMode,
    result,
    waitsForGrammarAnimation,
  ]);

  useEffect(() => {
    if (
      !isAppActive ||
      !answerAudioAwaitingRef.current ||
      !answerAudioStartedRef.current ||
      waitsForGrammarAnimation ||
      result !== 'correct'
    ) return;
    if (courseAudioPlaybackStatus.error) {
      answerAudioAwaitingRef.current = false;
      answerAudioStartedRef.current = false;
      answerAudioWasPlayingRef.current = false;
      if (answerAdvanceTimerRef.current) clearTimeout(answerAdvanceTimerRef.current);
      if (pauseForPronunciationReview || (qaMode && !qaAutoAdvance)) {
        answerAdvanceTimerRef.current = null;
        return;
      }
      answerAdvanceTimerRef.current = setTimeout(() => {
        answerAdvanceTimerRef.current = null;
        advance();
      }, 900 + automaticAdvanceDelay);
      return;
    }
    if (courseAudioPlaybackStatus.playing) answerAudioWasPlayingRef.current = true;
    if (!courseAudioPlaybackStatus.didJustFinish || !answerAudioWasPlayingRef.current) return;

    answerAudioAwaitingRef.current = false;
    answerAudioStartedRef.current = false;
    answerAudioWasPlayingRef.current = false;
    if (answerAdvanceTimerRef.current) clearTimeout(answerAdvanceTimerRef.current);
    if (pauseForPronunciationReview || (qaMode && !qaAutoAdvance)) {
      answerAdvanceTimerRef.current = null;
      return;
    }
    answerAdvanceTimerRef.current = setTimeout(() => {
      answerAdvanceTimerRef.current = null;
      advance();
    }, 350 + automaticAdvanceDelay);
  }, [
    advance,
    automaticAdvanceDelay,
    courseAudioPlaybackStatus.didJustFinish,
    courseAudioPlaybackStatus.error,
    courseAudioPlaybackStatus.playing,
    isAppActive,
    pauseForPronunciationReview,
    qaAutoAdvance,
    qaMode,
    result,
    waitsForGrammarAnimation,
  ]);

  useEffect(() => {
    if (!isAppActive || !grammarAnswerAwaitingRef.current || !waitsForGrammarAnimation || result !== 'correct') return;
    const requiredReply = Boolean(currentCard?.success_audio_turns?.length);
    if (requiredReply && !constructionReplyReady) return;
    if (!requiredReply && courseAudioPlaybackStatus.error) {
      grammarAnswerAwaitingRef.current = false;
      grammarAnswerWasPlayingRef.current = false;
      if (grammarAudioTimerRef.current) clearTimeout(grammarAudioTimerRef.current);
      if (pauseForPronunciationReview || (qaMode && !qaAutoAdvance)) {
        grammarAudioTimerRef.current = null;
        return;
      }
      grammarAudioTimerRef.current = setTimeout(() => {
        grammarAudioTimerRef.current = null;
        advance();
      }, 900 + automaticAdvanceDelay);
      return;
    }
    if (courseAudioPlaybackStatus.playing) grammarAnswerWasPlayingRef.current = true;
    if (!requiredReply && (!courseAudioPlaybackStatus.didJustFinish || !grammarAnswerWasPlayingRef.current)) return;

    grammarAnswerAwaitingRef.current = false;
    grammarAnswerWasPlayingRef.current = false;
    if (grammarAudioTimerRef.current) clearTimeout(grammarAudioTimerRef.current);
    if (pauseForPronunciationReview || (qaMode && !qaAutoAdvance)) {
      grammarAudioTimerRef.current = null;
      return;
    }
    grammarAudioTimerRef.current = setTimeout(() => {
      grammarAudioTimerRef.current = null;
      advance();
    }, 350 + automaticAdvanceDelay);
  }, [
    advance,
    automaticAdvanceDelay,
    courseAudioPlaybackStatus.didJustFinish,
    courseAudioPlaybackStatus.error,
    courseAudioPlaybackStatus.playing,
    currentCard?.success_audio_turns,
    constructionReplyReady,
    isAppActive,
    pauseForPronunciationReview,
    qaAutoAdvance,
    qaMode,
    result,
    waitsForGrammarAnimation,
  ]);

  useEffect(() => {
    if (!isComplete || !lesson || !sessionId || lessonResultRef.current) return;
    const earned = earnedCardsRef.current;
    const ungraded = ungradedCardsRef.current;
    const next: LessonResult = {
      id: sessionId, userId: profile.userId || profile.displayName, lessonId: lesson.id,
      contentRevision: lesson.content_revision, totalCards: lesson.cards.length,
      initialScore: score, reviewAvailable: earned.size === score, missedCards: earned.size !== score ? [] : lesson.cards.map((_, index) => index)
        .filter((index) => !earned.has(index) && !ungraded.has(index)),
      ungradedCards: [...ungraded], recoveredCards: [], completedAt: new Date().toISOString(),
    };
    void persistResult(next);
  }, [isComplete, lesson, persistResult, profile.displayName, profile.userId, score, sessionId]);

  // The live coach is prepared on the last card, so it is ready when the result opens.
  useEffect(() => {
    if (qaMode || !lesson || completedLessonMode !== 'standard' || cardIndex !== lesson.cards.length - 1
      || completedCards.size < cardIndex || !hasLiveCoach(lesson, lang) || (isComplete && !celebrateResult)) return;
    prepareCoach(isOffline || !getAccountSession() ? null : coachRequest(lesson, {
      known: answersKnownRef.current, earned: earnedCardsRef.current, ungraded: ungradedCardsRef.current,
      firstPicks: firstPicksRef.current,
    }, completedCards));
  }, [cardIndex, celebrateResult, completedCards, completedLessonMode, isComplete, isOffline, lang, lesson, prepareCoach, qaMode]);

  useEffect(() => {
    if (!qaMode && isAppActive && !isOffline && profile.userId) {
      void syncLocalLessonResults(profile.userId).catch(() => undefined);
    }
  }, [isAppActive, isOffline, profile.userId, qaMode]);

  const recordAttempt = (
    optionId: string,
    correctOptionId: string,
    isCorrect: boolean,
    firstTry: boolean,
  ) => {
    if (qaMode || !lesson || !currentCard || !profile.userId || !sessionId) return;
    void logCardAttempt({
      sessionId,
      userId: profile.userId,
      lessonId: lesson.id,
      cardIndex,
      prompt: currentCard.prompt,
      selectedOptionId: optionId,
      correctOptionId,
      isCorrect,
      firstTry,
    }).catch((attemptError) => captureDiagnosticError(
      attemptError,
      'save_card_attempt',
      { card_number: cardIndex + 1, is_correct: isCorrect },
      'warning',
    ));
  };

  const evaluateChoiceSelection = (nextSelectedIds: string[]) => {
    if (!currentCard || !cardAudioReadyRef.current || result === 'correct' || awaitingConstructionRetry(currentCard, result) || correctChoiceHandledRef.current) return;
    help.interact();
    const correctOptionIds = orderedCorrectOptionIds(currentCard);
    const finalOptionId = nextSelectedIds[nextSelectedIds.length - 1] || null;
    setSelectedId(finalOptionId);
    setSelectedIds(nextSelectedIds);
    setResult(null);
    if (nextSelectedIds.length < correctOptionIds.length || (isSentenceCard && nextSelectedIds.includes(''))) {
      if (missionExperience && isMissionTileCard) playMissionSound('tile-place');
      addDiagnosticBreadcrumb('answer_sequence_progressed', {
        card_number: cardIndex + 1,
        selected_count: nextSelectedIds.length,
        required_count: correctOptionIds.length,
      });
      return;
    }
    const correct = isSentenceCard ? sentenceIsCorrect(currentCard, nextSelectedIds)
      : currentCard.mission_game?.validation === 'unordered'
      ? nextSelectedIds.length === correctOptionIds.length
        && nextSelectedIds.every((selectedOptionId) => correctOptionIds.includes(selectedOptionId))
      : nextSelectedIds.every((selectedOptionId, index) => selectedOptionId === correctOptionIds[index]);
    const selectedOptionKey = nextSelectedIds.join('|');
    const correctOptionKey = correctOptionIds.join('|');
    const attempt = prepareCardChoice(
      attemptedCardsRef.current,
      completedCardsRef.current,
      cardIndex,
    );
    const { firstTry, reviewingCompletedCard } = attempt;
    addDiagnosticBreadcrumb('answer_selected', {
      card_number: cardIndex + 1,
      first_try: firstTry,
      is_correct: correct,
      option_id: selectedOptionKey,
      reviewing_completed_card: reviewingCompletedCard,
    });
    if (attempt.shouldRecordAttempt) {
      attemptedCardsRef.current = attempt.attemptedCards;
      setAttemptedCards(attempt.attemptedCards);
      recordAttempt(selectedOptionKey, correctOptionKey, correct, firstTry);
    }

    if (correct) {
      correctChoiceHandledRef.current = true;
      setResult('correct');
      completeScoredCard(firstTry);
      if (missionExperience) {
        if (!usesMissionGameSurface || isMissionDecision) playMissionSound(missionSuccessSoundEvent(currentCard));
      } else void playSuccessChime();
      if (isMissionDecision) return;
      if (waitsForGrammarAnimation) {
        return;
      }
      const answerText = correctSelectionAudioText(currentCard, finalOptionId);
      if (answerText) {
        answerAudioAwaitingRef.current = true;
        answerAudioStartedRef.current = false;
        answerAudioWasPlayingRef.current = false;
        if (answerAdvanceTimerRef.current) clearTimeout(answerAdvanceTimerRef.current);
        if (!pauseForPronunciationReview) {
          answerAdvanceTimerRef.current = setTimeout(() => {
            answerAdvanceTimerRef.current = null;
            if (!answerAudioAwaitingRef.current) return;
            answerAudioAwaitingRef.current = false;
            answerAudioStartedRef.current = false;
            answerAudioWasPlayingRef.current = false;
            if (qaMode && !qaAutoAdvance) return;
            advance();
          }, COURSE_AUDIO_FALLBACK_MS);
        }
        playAnswerAfterChime(answerText);
      }
      return;
    }

    if (!reviewingCompletedCard) {
      if (firstTry && completedLessonMode === 'standard') firstPicksRef.current.set(cardIndex, nextSelectedIds.slice(0, 12));
      setWrongCards((current) => new Set(current).add(cardIndex));
    }
    setResult('wrong');
    if (missionExperience) playMissionSound('try-again');
    else void playTryAgainCue();
  };

  const choose = (optionId: string) => {
    if (replyScenePending) return;
    if (awaitingConstructionRetry(currentCard, result)) return;
    if (!currentCard || result === 'correct' || correctChoiceHandledRef.current) return;
    const correctOptionIds = orderedCorrectOptionIds(currentCard);
    const isMultiBlankCompletion = correctOptionIds.length > 1;
    const continuingSelection = isMultiBlankCompletion && result !== 'wrong' ? selectedIds : [];
    if (isMultiBlankCompletion && continuingSelection.includes(optionId)) return;
    const nextSelectedIds = isMultiBlankCompletion ? [...continuingSelection, optionId] : [optionId];
    if (missionExperience && isMissionTileCard) playMissionSound('tile-place');
    evaluateChoiceSelection(nextSelectedIds);
  };

  const submitMissionSelection = (optionIds: string[]) => {
    if (!optionIds.length) return;
    evaluateChoiceSelection(optionIds);
  };

  const recordMissionMisstep = (optionIds: string[]) => {
    if (!currentCard || result === 'correct' || correctChoiceHandledRef.current) return;
    if (currentCard.mission_game?.tutorial_mode === 'guided-no-fail') {
      playMissionSound('try-again');
      return;
    }
    const correctOptionKey = orderedCorrectOptionIds(currentCard).join('|');
    const selectedOptionKey = optionIds.join('|') || 'invalid-placement';
    const attempt = prepareCardChoice(attemptedCardsRef.current, completedCardsRef.current, cardIndex);
    if (attempt.shouldRecordAttempt) {
      attemptedCardsRef.current = attempt.attemptedCards;
      setAttemptedCards(attempt.attemptedCards);
      recordAttempt(selectedOptionKey, correctOptionKey, false, attempt.firstTry);
    }
    if (!attempt.reviewingCompletedCard) setWrongCards((current) => new Set(current).add(cardIndex));
    addDiagnosticBreadcrumb('mission_misstep_repaired', {
      card_number: cardIndex + 1,
      option_id: selectedOptionKey,
    });
    playMissionSound('try-again');
  };

  const undoMissionSelection = useCallback(() => {
    if (result === 'correct') return;
    setSelectedIds((current) => {
      const next = current.slice(0, -1);
      setSelectedId(next.length ? next[next.length - 1] : null);
      return next;
    });
    setResult(null);
    setGrammarCompleted(false);
    grammarCompletionHandledRef.current = false;
    correctChoiceHandledRef.current = false;
  }, [result]);

  const resetMissionSelection = useCallback(() => {
    if (result === 'correct') return;
    setSelectedId(null);
    setSelectedIds([]);
    setResult(null);
    setGrammarCompleted(false);
    grammarCompletionHandledRef.current = false;
    correctChoiceHandledRef.current = false;
  }, [result]);

  const pronunciationPassed = useCallback((firstTry: boolean, accepted: boolean) => {
    if (pronunciationPassHandledRef.current) return;
    pronunciationPassHandledRef.current = true;
    addDiagnosticBreadcrumb('pronunciation_passed', {
      card_number: cardIndex + 1,
      first_try: firstTry,
    });
    completeScoredCard(firstTry, true, accepted);
    if (missionExperience && currentCard) {
      playMissionSound(missionSuccessSoundEvent(currentCard));
    }
    if (qaMode && !qaAutoAdvance) {
      setResult('correct');
      return;
    }
    advance();
  }, [advance, cardIndex, completeScoredCard, currentCard, missionExperience, playMissionSound, qaAutoAdvance, qaMode]);

  const pronunciationAttempted = useCallback(() => {
    const attempt = registerCardAttempt(attemptedCardsRef.current, cardIndex);
    attemptedCardsRef.current = attempt.attemptedCards;
    setAttemptedCards(attempt.attemptedCards);
  }, [cardIndex]);

  const pronunciationUnavailable = useCallback(() => {
    if (pronunciationPassHandledRef.current) return;
    pronunciationPassHandledRef.current = true;
    addDiagnosticBreadcrumb('pronunciation_skipped_unavailable', {
      card_number: cardIndex + 1,
    });
    completeScoredCard(false, false);
    if (qaMode && !qaAutoAdvance) {
      setResult('correct');
      return;
    }
    advance();
  }, [advance, cardIndex, completeScoredCard, qaAutoAdvance, qaMode]);

  const grammarAnimationComplete = useCallback(() => {
    if (
      !isAppActive
      || !cardAudioReadyRef.current
      || AppState.currentState !== 'active'
      || !currentCard
      || !waitsForGrammarAnimation
      || grammarCompletionHandledRef.current
    ) return;
    grammarCompletionHandledRef.current = true;
    const completedSentence = fillCompletionPrompt(
      currentCard.prompt,
      optionLabelsForIds(currentCard, selectedIds.length ? selectedIds : selectedId ? [selectedId] : []),
    ) || currentCard.answer_audio_text || currentCard.audio_text || currentCard.prompt;
    setGrammarCompleted(true);
    grammarAnswerAwaitingRef.current = true;
    grammarAnswerWasPlayingRef.current = false;
    if (grammarAudioTimerRef.current) clearTimeout(grammarAudioTimerRef.current);
    if (!pauseForPronunciationReview && !currentCard.success_audio_turns?.length) {
      grammarAudioTimerRef.current = setTimeout(() => {
        grammarAudioTimerRef.current = null;
        if (!grammarAnswerAwaitingRef.current) return;
        grammarAnswerAwaitingRef.current = false;
        grammarAnswerWasPlayingRef.current = false;
        if (qaMode && !qaAutoAdvance) return;
        advance();
      }, COURSE_AUDIO_FALLBACK_MS);
    }
    playConstructionAnswer(currentCard, currentCard.answer_audio_text || completedSentence);
  }, [advance, currentCard, isAppActive, pauseForPronunciationReview, playConstructionAnswer, qaAutoAdvance, qaMode, selectedId, selectedIds, waitsForGrammarAnimation]);

  const clearCardInteractionState = useCallback(() => {
    constructionReplyRun.current++;
    constructionReplyGate.current?.fail();
    constructionReplyGate.current = null;
    setConstructionReplyError(false);
    setConstructionReplyReady(false);
    answerAudioAwaitingRef.current = false;
    answerAudioStartedRef.current = false;
    answerAudioWasPlayingRef.current = false;
    if (answerAudioTimerRef.current) {
      clearTimeout(answerAudioTimerRef.current);
      answerAudioTimerRef.current = null;
    }
    if (answerAdvanceTimerRef.current) {
      clearTimeout(answerAdvanceTimerRef.current);
      answerAdvanceTimerRef.current = null;
    }
    grammarAnswerAwaitingRef.current = false;
    grammarAnswerWasPlayingRef.current = false;
    grammarCompletionHandledRef.current = false;
    correctChoiceHandledRef.current = false;
    if (grammarAudioTimerRef.current) {
      clearTimeout(grammarAudioTimerRef.current);
      grammarAudioTimerRef.current = null;
    }
    singleCardAudioAwaitingRef.current = false;
    singleCardAudioWasPlayingRef.current = false;
    if (singleCardAdvanceTimerRef.current) {
      clearTimeout(singleCardAdvanceTimerRef.current);
      singleCardAdvanceTimerRef.current = null;
    }
    if (singleCardFallbackTimerRef.current) {
      clearTimeout(singleCardFallbackTimerRef.current);
      singleCardFallbackTimerRef.current = null;
    }
    pronunciationPassHandledRef.current = false;
    setGrammarCompleted(false);
    setSelectedId(null);
    setSelectedIds([]);
    setResult(null);
    setIsComplete(false);
    setCardRunId((current) => current + 1);
  }, []);

  const resetCardState = useCallback(() => {
    clearCardInteractionState();
    attemptedCardsRef.current = new Set();
    completedCardsRef.current = new Set();
    setScore(0);
    setAttemptedCards(new Set());
    setWrongCards(new Set());
    setCompletedCards(new Set());
  }, [clearCardInteractionState]);

  const chooseCompletedLessonSections = useCallback(() => {
    audioPlaybackRequestRef.current += 1;
    audioPlayer.pause();
    audioPlaylistRef.current.pause();
    setActiveAudioSequence(null);
    setActiveTurnImageUrl(null);
    clearCardInteractionState();
    setSectionBriefing(null);
    setCompletedLessonMode('sections');
    setReviewStageBounds(null);
  }, [audioPlayer, clearCardInteractionState]);

  const startCompletedLessonFromBeginning = useCallback(() => {
    if (!lesson) return;
    audioPlaybackRequestRef.current += 1;
    audioPlayer.pause();
    audioPlaylistRef.current.pause();
    setActiveAudioSequence(null);
    setActiveTurnImageUrl(null);
    resetCardState();
    setCardIndex(0);
    setFurthestCardIndex(0);
    setReviewStageBounds(null);
    // A deliberate replay is a genuine fresh run, so it opens with the briefing.
    openingBriefingShownRef.current = false;
    setSectionBriefing(null);
    setCompletedLessonMode('standard');
    setMissionCompletionAcknowledged(false);
    setDictation(null);
    setSessionId(newLessonRunId());
    startedSessionRef.current = '';
    finishedSessionRef.current = false;
    earnedCardsRef.current = new Set();
    ungradedCardsRef.current = new Set();
    firstPicksRef.current = new Map();
    answersKnownRef.current = true;
    resetCoach();
    lessonResultRef.current = null;
    setLessonResult(null);
    setReviewQueue([]);
    setIsComplete(false);
    setMissionKickoffComplete(false);
    setCelebrateResult(false);
    setResultError('');
    void clearLessonResume();
  }, [audioPlayer, clearLessonResume, lesson, resetCardState, resetCoach]);

  const showSavedResult = useCallback(() => {
    setCompletedLessonMode('standard');
    setIsComplete(true);
  }, []);

  const startErrorReview = useCallback(() => {
    const saved = lessonResultRef.current;
    if (!saved) return;
    const queue = remainingReviewCards(saved);
    if (!queue.length) return;
    clearCardInteractionState();
    attemptedCardsRef.current = new Set();
    completedCardsRef.current = new Set();
    setAttemptedCards(new Set());
    setCompletedCards(new Set());
    setWrongCards(new Set());
    setReviewQueue(queue);
    setCardIndex(queue[0]);
    setCardRunId((current) => current + 1);
    setIsComplete(false);
    setSectionBriefing(null);
    setMissionChapterBreak(null);
    setMissionKickoffComplete(true);
    setMissionCompletionAcknowledged(true);
    setDictation(null);
    setCompletedLessonMode('errors');
  }, [clearCardInteractionState]);

  const leaveResult = useCallback(async (destination: () => void) => {
    const saved = lessonResultRef.current;
    if (!saved || !await persistResult(saved)) return;
    try { await lessonResumePersistence.flush(); }
    catch {
      setResultError(ui(lang, 'No pudimos guardar el punto de repaso. Intenta guardarlo de nuevo.'));
      return;
    }
    audioPlaybackRequestRef.current += 1;
    audioPlayerRef.current.pause();
    audioPlaylistRef.current.pause();
    missionCuePlayer.pause();
    stopMissionSound();
    destination();
  }, [lessonResumePersistence, missionCuePlayer, persistResult, stopMissionSound]);

  // What back means on each of this screen's surfaces, for the phone's own back and
  // the header arrow alike. Only a lesson in progress asks before leaving.
  const leaveOrStepBack = () => {
    if (isLoading || error || !lesson || !currentCard || isRetakePrompt || completedLessonMode === 'review-complete') onExit();
    else if (completedLessonMode === 'sections') setCompletedLessonMode('prompt');
    else if (showGoodbye) setShowGoodbye(false);
    else if (isComplete) {
      if (missionExperience && !missionCompletionAcknowledged) setMissionCompletionAcknowledged(true);
      else if (!resultSaving) void leaveResult(onExit);
    } else confirmLessonExit('previous');
  };
  useBackAction(leaveOrStepBack);

  const finishGoodbye = useCallback(() => {
    onHome();
    if (Platform.OS === 'android') BackHandler.exitApp();
  }, [onHome]);

  const openStage = useCallback((startIndex: number) => {
    if (!lesson || completedLessonMode === 'errors' || pageTurnBusy.current || (!qaMode && startIndex > furthestCardIndex)) return;
    const navigate = () => {
      addDiagnosticBreadcrumb('lesson_stage_opened', {
        from_card: cardIndex + 1,
        to_card: startIndex + 1,
      });
      cardTranslateX.stopAnimation();
      cardTranslateX.setValue(0);
      const boundedStart = Math.min(Math.max(startIndex, 0), lesson.cards.length - 1);
      if (completedLessonMode !== 'standard') {
        const selectedStage = lesson.cards[boundedStart].stage;
        let end = boundedStart;
        while (end + 1 < lesson.cards.length && lesson.cards[end + 1].stage === selectedStage) end += 1;
        resetCardState();
        setReviewStageBounds({ end, start: boundedStart });
        setCompletedLessonMode('review');
      } else {
        clearCardInteractionState();
      }
      setCardIndex(boundedStart);
    };
    if (startIndex === cardIndex) navigate();
    else startPageTurn(startIndex > cardIndex ? 1 : -1, navigate);
  }, [
    cardIndex,
    cardTranslateX,
    clearCardInteractionState,
    completedLessonMode,
    furthestCardIndex,
    lesson,
    pageTurnBusy,
    qaMode,
    resetCardState,
    startPageTurn,
  ]);

  const openQaCard = useCallback((nextIndex: number) => {
    if (!lesson || pageTurnBusy.current) return;
    const boundedIndex = Math.min(Math.max(nextIndex, 0), lesson.cards.length - 1);
    const navigate = () => { setCardIndex(boundedIndex); resetCardState(); };
    if (boundedIndex === cardIndex) navigate();
    else startPageTurn(boundedIndex > cardIndex ? 1 : -1, navigate);
  }, [cardIndex, lesson, pageTurnBusy, resetCardState, startPageTurn]);

  const settleCard = useCallback(() => {
    if (reduceMotion) {
      cardTranslateX.setValue(0);
      cardTransitioningRef.current = false;
      return;
    }
    Animated.spring(cardTranslateX, {
      damping: 22,
      mass: 0.7,
      stiffness: 240,
      toValue: 0,
      useNativeDriver: true,
    }).start(() => {
      cardTransitioningRef.current = false;
    });
  }, [cardTranslateX, reduceMotion]);

  const navigateManualCard = useCallback((direction: -1 | 1) => {
    if (completedLessonMode === 'errors') { if (direction === 1 && canSwipeForward) { wordTaps.clear(); advance(); } return; }
    if (!manualCardNavigation || !lesson || cardTransitioningRef.current || pageTurnBusy.current) return;
    if (direction > 0 && !canSwipeForward) {
      settleCard();
      return;
    }
    const nextIndex = cardIndex + direction;
    if (
      nextIndex < 0 ||
      (completedLessonMode === 'review' && reviewStageBounds && nextIndex < reviewStageBounds.start)
    ) {
      settleCard();
      return;
    }

    cardTranslateX.stopAnimation();
    cardTranslateX.setValue(0);
    clearCardInteractionState();
    if (
      completedLessonMode === 'review' &&
      reviewStageBounds &&
      nextIndex > reviewStageBounds.end
    ) {
      cardTransitioningRef.current = false;
      setCompletedLessonMode('review-complete');
      setReviewStageBounds(null);
      return;
    }
    if (nextIndex >= lesson.cards.length) {
      cardTransitioningRef.current = false;
      setIsComplete(true);
      offerDictation();
      return;
    }

    startPageTurn(direction, () => setCardIndex(nextIndex));
  }, [
    offerDictation,
    cardIndex,
    cardTranslateX,
    canSwipeForward,
    clearCardInteractionState,
    completedLessonMode,
    advance,
    lesson,
    manualCardNavigation,
    pageTurnBusy,
    reviewStageBounds,
    settleCard,
    startPageTurn,
  ]);

  const cardPanResponder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => (
      manualCardNavigation &&
      !cardTransitioningRef.current &&
      !pageTurnBusy.current &&
      Math.abs(gesture.dx) > 16 &&
      Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.35
    ),
    onPanResponderMove: (_, gesture) => {
      const atStart = cardIndex === 0 && gesture.dx > 0;
      const forwardBlocked = gesture.dx < 0 && !canSwipeForward;
      if (!reduceMotion) cardTranslateX.setValue(atStart || forwardBlocked ? gesture.dx * 0.28 : gesture.dx);
    },
    onPanResponderRelease: (_, gesture) => {
      const shouldAdvance = canSwipeForward && (gesture.dx < -58 || gesture.vx < -0.55);
      const shouldReturn = gesture.dx > 58 || gesture.vx > 0.55;
      if (shouldAdvance) navigateManualCard(1);
      else if (shouldReturn && cardIndex > 0) navigateManualCard(-1);
      else settleCard();
    },
    onPanResponderTerminate: settleCard,
    onPanResponderTerminationRequest: () => true,
  }), [canSwipeForward, cardIndex, cardTranslateX, manualCardNavigation, navigateManualCard, pageTurnBusy, reduceMotion, settleCard]);

  const basePromptFontSize = isPronunciation
    ? isPortrait
      ? Math.max(21, Math.min(26, viewportWidth * 0.045))
      : Math.max(18, Math.min(24, viewportHeight * 0.06))
    : useCompactPhoneLayout
      ? Math.max(22, Math.min(29, viewportHeight * 0.072))
      : Math.max(26, Math.min(36, viewportHeight * 0.052));
  const basePromptLineHeight = isPronunciation
    ? isPortrait
      ? Math.max(25, Math.min(31, viewportWidth * 0.054))
      : Math.max(22, Math.min(29, viewportHeight * 0.072))
    : useCompactPhoneLayout
      ? Math.max(27, Math.min(35, viewportHeight * 0.085))
      : Math.max(31, Math.min(43, viewportHeight * 0.062));
  const promptFontSize = useCompactHeaderInstruction
    ? 14
    : basePromptFontSize * (correctContrastPrompt ? 0.76 : 1);
  const promptLineHeight = useCompactHeaderInstruction
    ? 18
    : basePromptLineHeight * (correctContrastPrompt ? 0.82 : 1);

  const renderPrompt = () => {
    if (!currentCard) return '';
    const normalizedStage = currentCard.stage.trim().toLowerCase();
    const selectedOption = currentCard.options.find((option) => option.id === selectedId);
    const selectedLabels = optionLabelsForIds(
      currentCard,
      selectedIds.length ? selectedIds : selectedOption ? [selectedOption.id] : [],
    );
    const displayedPrompt = correctContrastPrompt || (
      isGrammar && selectedLabels.length
        ? fillCompletionPrompt(currentCard.prompt, selectedLabels)
        : currentCard.prompt
    );
    const selectedFocusWords = selectedLabels.flatMap((label) => label.toLowerCase().match(/[a-zßà-öø-ÿ']+/g) || []);
    const equivalenceFocusWords = grammarCompleted && (selectedLabels.length === 1 || selectedLabels.length === 2)
      ? completionEquivalenceFocusWords(currentCard.prompt, selectedLabels[0])
      : [];
    const focus = currentCard.stage === 'Grammar' || currentCard.stage === 'Use'
      ? new Set(['is', 'are', ...selectedFocusWords, ...equivalenceFocusWords])
      : currentCard.stage === 'New Grammar'
        ? new Set(['not', ...selectedFocusWords])
      : currentCard.stage === 'More People' || normalizedStage.includes('plural')
        ? new Set(['and', 'are'])
        : new Set<string>();
    const localizedPrompt = useCompactListenInstruction
      ? listeningChoiceInstruction(currentCard.options, lang)
      : lessonHeaderPromptText(lesson.id, currentCard.stage, displayedPrompt, currentCard.options, lang);
    if (useCompactHeaderInstruction) return localizedPrompt;
    const tapParts = wordTaps.api ? wordTapParts(localizedPrompt, currentCard.spanish_translation || visibleSentenceTranslation) : [];
    return vocabularyParts(localizedPrompt, useCompactHeaderInstruction ? [] : lesson.vocabulary).map(({ text: part, highlighted, start }, index) => {
      const normalizedPart = part.toLowerCase();
      const tap = wordTapProps(wordTaps.api, tapParts.find((word) => start >= word.start && start < word.start + word.text.length), 'prompt', promptFontSize * 0.8);
      const isNotConceptFocus = lesson.id === 'lesson-7-is-are-not' && normalizedPart === 'not';
      if (highlighted && currentCard.stage !== 'Learn') {
        return <Text key={`${part}-${index}`} {...tap} style={[styles.newVocabulary, isNotConceptFocus ? { fontSize: promptFontSize * 1.22 } : null, tap?.style]}>{part}</Text>;
      }
      if (highlighted) {
        return (
          <Animated.Text
            key={`${cardIndex}-${part}-${index}`}
            {...tap}
            style={[
              tap?.style,
              styles.newVocabulary,
              isNotConceptFocus
                ? {
                    fontSize: promptFontSize * 1.22,
                    lineHeight: promptLineHeight * 1.08,
                  }
                : null,
              {
                opacity: newVocabularyEmphasis.interpolate({
                  inputRange: [0, 0.34, 0.68, 1],
                  outputRange: [1, 0.76, 1, 1],
                }),
                transform: [
                  {
                    scaleX: newVocabularyEmphasis.interpolate({
                      inputRange: [0, 0.34, 0.68, 1],
                      outputRange: [1, 1.06, 0.99, 1],
                    }),
                  },
                  {
                    scaleY: newVocabularyEmphasis.interpolate({
                      inputRange: [0, 0.34, 0.68, 1],
                      outputRange: [1, 1.18, 0.96, 1],
                    }),
                  },
                ],
              },
            ]}
          >
            {part}
          </Animated.Text>
        );
      }
      if (isNotConceptFocus) {
        return (
          <Text
            key={`${part}-${index}`}
            {...tap}
            style={[
              tap?.style,
              styles.newVocabulary,
              styles.conceptFocus,
              {
                fontSize: promptFontSize * 1.22,
                lineHeight: promptLineHeight * 1.08,
              },
            ]}
          >
            {part}
          </Text>
        );
      }
      return (
        <Text key={`${part}-${index}`} {...tap} style={[focus.has(normalizedPart) ? styles.highlight : undefined, tap?.style]}>
          {part}
        </Text>
      );
    });
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.briefingTopRow}>
          <Pressable accessibilityLabel={ui(lang, 'Volver a lecciones')} accessibilityRole="button" onPress={onExit} style={styles.briefingExit}>
            <Ionicons color="#244c45" name="arrow-back" size={22} />
          </Pressable>
        </View>
        <View style={styles.center}>
          <PlayfulLoading label={ui(lang, 'Preparando tu lección…')} />
        </View>
      </SafeAreaView>
    );
  }

  if (error || !lesson || !currentCard) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.center}>
          <Text style={styles.errorTitle}>{ui(lang, 'No pudimos abrir la lección')}</Text>
          <Text style={styles.errorText}>{ui(lang, error)}</Text>
          <Pressable onPress={load} style={styles.primary}><Text style={styles.primaryText}>{ui(lang, 'Reintentar')}</Text></Pressable>
          <Pressable onPress={onExit} style={styles.linkButton}><Text style={styles.linkText}>{ui(lang, 'Volver a lecciones')}</Text></Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (isRetakePrompt) {
    return <SafeAreaView style={styles.safeArea}><StatusBar hidden />
      <LessonRetakePrompt lessonLabel={levelLessonLabel(lesson)} mission={missionExperience}
        width={viewportWidth} height={viewportHeight}
        onRestart={startCompletedLessonFromBeginning}
        onSections={missionExperience ? undefined : chooseCompletedLessonSections}
        onResult={lessonResult ? showSavedResult : undefined}
        onLessons={onExit} />
    </SafeAreaView>;
  }

  if (showMissionKickoff) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar hidden />
        <MissionKickoff
          challengeCount={lesson.cards.length}
          onExit={() => confirmLessonExit('previous')}
          onReplay={playMissionIntro}
          onStart={() => {
            stopMissionSound();
            stopMissionIntro();
            setMissionKickoffComplete(true);
          }}
          presentation={lesson.mission!}
          ready={missionKickoffAudioReady}
        />
      </SafeAreaView>
    );
  }

  if (sectionBriefing) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.briefingTopRow}>
          <Pressable
            accessibilityLabel={ui(lang, 'Salir de la lección')}
            accessibilityRole="button"
            onPress={() => confirmLessonExit('previous')}
            style={styles.briefingExit}
          >
            <Ionicons color="#244c45" name="arrow-back" size={22} />
          </Pressable>
          <Text style={styles.briefingContext}>
            {ui(lang, 'UNIDAD')} {lesson.sub_lesson_id?.split('.')[0] ?? '1'} · {ui(lang, 'LECCIÓN')} {lesson.sub_lesson_id ?? ''}
          </Text>
        </View>
        <LessonSectionBriefing
          active={isAppActive}
          briefing={sectionBriefing}
          cards={lesson.cards}
          lessonId={lesson.id}
          reaction={sectionReaction}
          onContinue={() => {
            const kind = sectionBriefing.kind;
            setSectionBriefing(null);
            sectionBriefingRef.current = null;
            if (kind === 'bridge') commitAdvance();
          }}
        />
      </SafeAreaView>
    );
  }

  if (showGoodbye) {
    return <SafeAreaView style={styles.safeArea}><StatusBar hidden />
      <LessonGoodbye width={viewportWidth} height={viewportHeight} active={isAppActive}
        onDone={finishGoodbye} />
    </SafeAreaView>;
  }

  if (isComplete) {
    if (missionExperience && !missionCompletionAcknowledged) {
      const finale = missionFinale(lesson);
      return <SafeAreaView style={styles.safeArea}><StatusBar hidden />
        <MissionCompletion finalImageUrl={finale.imageUrl} finalPhrase={finale.phrase}
          onContinue={() => setMissionCompletionAcknowledged(true)} presentation={lesson.mission} />
      </SafeAreaView>;
    }
    if (dictation?.phase === 'offer') {
      return <SafeAreaView style={styles.safeArea}><StatusBar hidden />
        <DictationOffer active={isForegroundActive} brief={dictation.brief} target={lessonTargetLanguage ?? 'en'} width={viewportWidth} height={viewportHeight}
          onStart={() => setDictation({ ...dictation, phase: 'session' })}
          onSkip={() => setDictation(null)}
          onDecline={declined => { setDictationDeclined(declined); void dictationPreference.setDeclined(profile.userId || '', declined); }} />
      </SafeAreaView>;
    }
    if (dictation?.phase === 'session') {
      return <SafeAreaView style={styles.safeArea}><StatusBar hidden />
        <DictationSession lesson={lesson} items={dictation.items} active={isForegroundActive}
          width={viewportWidth} height={viewportHeight} onDone={() => setDictation(null)} />
      </SafeAreaView>;
    }
    const outcome = lessonResult ? resultSummary(lessonResult) : null;
    // Only a lesson finished just now is closed out loud; a reopened result is quiet.
    const ending = outcome && !outcome.pending && celebrateResult && !qaMode && hasLessonEnding(lesson, lang) ? {
      live: completedLessonMode === 'standard' && hasLiveCoach(lesson, lang) ? coachMessage : null,
      recorded: lessonClosing(lesson.id, outcome.passed, outcome.percentage === 100 && !outcome.afterReview, lesson.id === COACH_UNIT_END),
    } : null;
    return <SafeAreaView style={styles.safeArea}><StatusBar hidden />
      {lessonResult ? <LessonResultScreen result={lessonResult} ending={ending} lesson={lesson} catalog={canonicalCourse as Lesson[]} sequence={courseLessonSequence} qaMode={qaMode} lessonLabel={levelLessonLabel(lesson)}
        hasNext={Boolean(nextLessonId && onNext)} nextLessonName={followingLesson ? courseLessonName(followingLesson, lang) : ''} width={viewportWidth} height={viewportHeight}
        active={isAppActive} celebrate={celebrateResult} saving={resultSaving} error={resultError} offline={isOffline}
        onNext={() => void leaveResult(() => nextLessonId && onNext?.(nextLessonId))}
        onLessons={() => void leaveResult(onExit)}
        onRestart={() => void leaveResult(startCompletedLessonFromBeginning)}
        onReview={() => void leaveResult(startErrorReview)}
        onRetrySave={() => void persistResult(lessonResult)}
        onExit={() => void leaveResult(() => setShowGoodbye(true))} />
        : <PlayfulLoading label={ui(lang, 'Guardando tu resultado…')} />}
    </SafeAreaView>;
  }

  if (completedLessonMode === 'review-complete') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar barStyle="dark-content" backgroundColor="#fbf7ef" />
        <ScrollView contentContainerStyle={styles.completionPage} style={styles.pageScroll}>
          <Text style={styles.completeMark}>✓</Text>
          <Text style={styles.completeEyebrow}>{ui(lang, 'SECCIÓN TERMINADA')}</Text>
          <Text style={styles.completeTitle}>{ui(lang, 'Buen repaso')}</Text>
          <Text style={styles.completeText}>
            {ui(lang, 'Terminaste esta sección. Puedes practicar otra o volver a tus lecciones.')}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={chooseCompletedLessonSections}
            style={styles.primary}
          >
            <Text style={styles.primaryText}>{ui(lang, 'Practicar otra sección')}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onExit} style={styles.linkButton}>
            <Text style={styles.linkText}>{ui(lang, 'Volver a las lecciones')}</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const textOnlyAnswerLabels = currentCard.options.length > 0
    && currentCard.options.every((option) => !option.image_url)
    ? currentCard.options.map((option) => option.label)
    : [];
  const needsTextAnswerScrolling = !useCompactPhoneLayout && textAnswerStackNeedsScroll(
    viewportWidth,
    viewportHeight,
    textOnlyAnswerLabels,
  );
  const imageChoiceSurface = !isPronunciation && currentCard.options.length > 0 && currentCard.options.every(option => Boolean(option.image_url));
  const needsAccessibleScrolling = !useCompactPhoneLayout && !imageChoiceSurface && (fontScale > 1.3
    || viewportHeight < 300
    || needsTextAnswerScrolling);
  const qaToolbar = qaMode ? (
          <View style={styles.qaToolbar}>
            <Text numberOfLines={1} style={styles.qaContext}>
              QA {updateCode} · {lesson.id} · #{cardIndex + 1}/{lesson.cards.length} · {currentCard.stage} · {score} pts · v{Updates.runtimeVersion || '1.5.0'}
            </Text>
            <View style={styles.qaActions}>
              <Pressable
                accessibilityLabel="Lección anterior"
                accessibilityRole="button"
                disabled={!qaPreviousLesson}
                hitSlop={6}
                onPress={() => { if (qaPreviousLesson) onQaLesson?.(qaPreviousLesson.id); }}
                style={[styles.qaAction, styles.qaLessonAction, !qaPreviousLesson ? styles.qaActionDisabled : null]}
              >
                <Text style={styles.qaActionText}>«</Text>
              </Pressable>
              <Pressable
                accessibilityLabel="Tarjeta anterior"
                accessibilityRole="button"
                disabled={cardIndex === 0}
                hitSlop={6}
                onPress={() => openQaCard(cardIndex - 1)}
                style={[styles.qaAction, cardIndex === 0 ? styles.qaActionDisabled : null]}
              >
                <Text style={styles.qaActionText}>‹</Text>
              </Pressable>
              <Pressable
                accessibilityLabel="Reiniciar tarjeta"
                accessibilityRole="button"
                hitSlop={6}
                onPress={resetCardState}
                style={styles.qaRestart}
              >
                <Text numberOfLines={1} style={styles.qaRestartText}>Reiniciar</Text>
              </Pressable>
              <Pressable
                accessibilityLabel="Tarjeta siguiente"
                accessibilityRole="button"
                disabled={cardIndex === lesson.cards.length - 1}
                hitSlop={6}
                onPress={() => openQaCard(cardIndex + 1)}
                style={[
                  styles.qaAction,
                  cardIndex === lesson.cards.length - 1 ? styles.qaActionDisabled : null,
                ]}
              >
                <Text style={styles.qaActionText}>›</Text>
              </Pressable>
              <Pressable
                accessibilityLabel="Lección siguiente"
                accessibilityRole="button"
                disabled={!qaNextLesson}
                hitSlop={6}
                onPress={() => { if (qaNextLesson) onQaLesson?.(qaNextLesson.id); }}
                style={[styles.qaAction, styles.qaLessonAction, !qaNextLesson ? styles.qaActionDisabled : null]}
              >
                <Text style={styles.qaActionText}>»</Text>
              </Pressable>
              <Pressable
                accessibilityLabel={`Avance automático ${qaAutoAdvance ? 'activado' : 'desactivado'}`}
                accessibilityRole="switch"
                accessibilityState={{ checked: qaAutoAdvance }}
                hitSlop={6}
                onPress={() => setQaAutoAdvance((current) => !current)}
                style={[styles.qaAuto, qaAutoAdvance ? styles.qaAutoActive : null]}
              >
                <Text numberOfLines={1} style={[styles.qaAutoText, qaAutoAdvance ? styles.qaAutoTextActive : null]}>
                  Auto {qaAutoAdvance ? 'ON' : 'OFF'}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null;
  const wideLandscapePrompt = usesLessonPhoneLandscape && !useCompactHeaderInstruction && !isSentenceCard
    && landscapePromptIsWide(visiblePromptText, lessonBodyWidth || viewportWidth - 56);
  const sentenceWordsTappable = Boolean(wordTaps.api) && !useCompactHeaderInstruction && Boolean(visiblePromptText.trim());
  const lessonPromptHeader = (
!isMissionGameCard && !isSentenceCard ? <View pointerEvents={isCompletedSectionPicker ? 'none' : 'auto'} style={[
          styles.contentHeader,
          useCompactPhoneLayout ? styles.contentHeaderCompact : null,
          isPortrait ? styles.contentHeaderPortrait : null,
          useCompactHeaderInstruction ? styles.contentHeaderCompactInstruction : null,
          styles.contentHeaderPhraseBox,
          usesLessonPhoneLandscape ? styles.contentHeaderRail : null,
          useCompactPhoneLayout ? styles.contentHeaderPhraseBoxCompact : null,
          isCompletedSectionPicker ? styles.reviewContentInactive : null,
        ]}>
          <View style={[
            styles.promptRow,
            useCompactHeaderInstruction ? styles.promptRowCompactInstruction : null,
            styles.promptRowPhraseBox,
            usesLessonPhoneLandscape ? styles.promptRowRail : null,
            useCompactPhoneLayout ? styles.promptRowPhraseBoxCompact : null,
          ]}>
            <Pressable
              ref={promptTapTargetRef}
              accessible={!sentenceWordsTappable}
              accessibilityLabel={useCompactRecognizeInstruction
                  ? ui(lang, 'Instrucción: {text}', { text: lessonHeaderPromptText(lesson.id, currentCard.stage, currentCard.prompt, currentCard.options, lang) })
                  : useCompactListenInstruction
                    ? ui(lang, 'Instrucción: {text}', { text: listeningChoiceInstruction(currentCard.options, lang) })
                    : useCompactSpeakInstruction
                      ? ui(lang, 'Instrucción: Escucha y repite')
                  : promptHasVisualBlank
                    ? ui(lang, 'Frase para completar: {text}', { text: visiblePromptText })
                    : ui(lang, 'Mostrar traducción de {text}', { text: visiblePromptText })}
              accessibilityActions={useCompactHeaderInstruction
                ? []
                : [{ label: ui(lang, 'Mostrar traducción'), name: 'translate' }]}
              accessibilityHint={useCompactHeaderInstruction
                  ? undefined
                  : promptHasVisualBlank
                    ? ui(lang, 'Toca una vez para ver la traducción de la parte visible.')
                    : ui(lang, 'Toca una vez para ver la traducción en español.')}
              accessibilityRole={useCompactHeaderInstruction ? 'text' : 'button'}
              disabled={sentenceWordsTappable || useCompactHeaderInstruction || !visiblePromptText.trim()}
              onAccessibilityAction={({ nativeEvent }) => {
                if (nativeEvent.actionName === 'translate') {
                  help.interact();
                  openSentenceTranslation();
                }
              }}
              onLongPress={useCompactHeaderInstruction ? undefined : () => {
                help.interact();
                openSentenceTranslation();
              }}
              onPress={handlePromptPress}
              style={[
                styles.promptTapTarget,
                styles.promptTapTargetPhraseBox,
                silentWrittenRecognize ? styles.promptTapTargetSilentRecognition : null,
                usesLessonPhoneLandscape ? styles.promptTapTargetRail : null,
              ]}
            >
              <Text
                maxFontSizeMultiplier={usesLessonPhoneLandscape ? 1.3 : undefined}
                adjustsFontSizeToFit={!useCompactHeaderInstruction}
                minimumFontScale={useCompactHeaderInstruction ? undefined : usesLessonPhoneLandscape ? 16 / (24 * Math.min(fontScale, 1.3)) : writtenRecognize ? 16 / (promptFontSize * fontScale) : 0.45}
                numberOfLines={usesLessonPhoneLandscape ? 4 : 2}
                style={[
                  styles.prompt,
                  styles.promptPhraseBox,
                  useCompactHeaderInstruction ? styles.promptCompactInstruction : null,
                  {
                    height: usesLessonPhoneLandscape && !useCompactHeaderInstruction ? 80 : undefined,
                    fontSize: usesLessonPhoneLandscape ? (useCompactHeaderInstruction ? 14 : 24) : promptFontSize,
                    lineHeight: usesLessonPhoneLandscape || writtenRecognize ? undefined : promptLineHeight,
                  },
                ]}
              >
                {isPronunciation
                  ? currentCard.mission_game?.instruction_es || pronunciationInstruction(lang)
                  : renderPrompt()}
              </Text>
              <View style={sentenceWordsTappable ? styles.translationSlot : null}>
              {showSentenceTranslation || learnTranslation.enabled ? (
                <Animated.Text
                  accessibilityLiveRegion="polite"
                  accessible={showSentenceTranslation || learnTranslation.visible}
                  accessibilityElementsHidden={!showSentenceTranslation && !learnTranslation.visible}
                  importantForAccessibility={showSentenceTranslation || learnTranslation.visible ? 'auto' : 'no-hide-descendants'}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  numberOfLines={2}
                  style={[styles.inlineTranslation, {
                    opacity: showSentenceTranslation ? translationOpacity : learnTranslation.visible ? 1 : 0,
                  }]}
                >
                  {learnTranslationText(currentCard, visibleSentenceTranslation, showSentenceTranslation)}
                  {currentCard.word_hint ? `\n${currentCard.word_hint}` : null}
                </Animated.Text>
              ) : null}
              {sentenceWordsTappable && !showSentenceTranslation && !learnTranslation.visible && !showOptionTranslateButton
                ? <View pointerEvents="box-none" style={styles.translationIcon}><SentenceTranslateIcon onPress={handlePromptPress} /></View> : null}
              </View>
            </Pressable>
            {showOptionTranslateButton ? <Pressable
              accessibilityHint={ui(lang, 'Muestra las opciones en español por unos segundos.')}
              accessibilityLabel={ui(lang, 'Traducir las opciones al español')}
              accessibilityRole="button"
              hitSlop={{ bottom: 8, left: 6, right: 6, top: 8 }}
              onPress={handleOptionTranslatePress}
              style={({ pressed }) => [
                styles.optionTranslateButton,
                optionTranslation.visible ? styles.optionTranslateButtonActive : null,
                pressed ? styles.replayButtonPressed : null,
              ]}
            >
              <Ionicons color="#23856f" name="language" size={15} />
              <Text maxFontSizeMultiplier={1.2} style={styles.optionTranslateLabel}>
                {optionTranslationButtonLabel(lang)}
              </Text>
            </Pressable> : null}
            {!silentWrittenRecognize || phraseReplayAvailable ? <Pressable
              accessibilityHint={useCompactRecognizeInstruction && !phraseReplayAvailable
                ? ui(lang, 'Disponible después de elegir la frase correcta.')
                : ui(lang, 'Reproduce la frase en inglés otra vez.')}
              accessibilityLabel={phraseReplayAvailable
                ? ui(lang, 'Repetir: {text}', { text: phraseReplayText || pronunciationModelText })
                : ui(lang, 'Repetir frase en inglés')}
              accessibilityRole="button"
              accessibilityState={{ disabled: !phraseReplayAvailable }}
              disabled={!phraseReplayAvailable}
              hitSlop={6}
              onPress={handleReplayButtonPress}
              style={({ pressed }) => [
                styles.phraseReplayButton,
                usesLessonPhoneLandscape ? styles.phraseReplayRail : null,
                pressed ? styles.replayButtonPressed : null,
              ]}
            >
              <View style={[
                styles.phraseReplayIcon,
                courseAudioPlaybackStatus.playing ? styles.phraseReplayIconPlaying : null,
                !phraseReplayAvailable ? styles.phraseReplayIconDisabled : null,
              ]}>
                <Ionicons color="#fff" name="volume-high" size={16} />
              </View>
            </Pressable> : null}
          </View>
        </View> : null
  );
  const lessonChrome = (<View style={styles.lessonChrome}>
        {!usesMissionPhoneLandscape ? qaToolbar : null}
        {!usesMissionPhoneLandscape ? <View style={[
          styles.hero,
          useCompactPhoneLayout ? styles.heroCompact : null,
          isPortrait ? styles.heroPortrait : null,
          { backgroundColor: languageTheme.tint, borderColor: languageTheme.accent },
        ]}>
          {isPortrait ? (
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <View style={[styles.heroGlowCoral, { backgroundColor: languageTheme.accent }]} />
              <View style={[styles.heroGlowMint, { backgroundColor: languageTheme.accent }]} />
              <View style={styles.heroGlowGold} />
            </View>
          ) : null}
          <View style={[styles.heroTop, isPortrait ? styles.heroTopPortrait : null]}>
            {isPortrait ? (
              <>
                <Pressable
                  accessibilityLabel={ui(lang, 'Volver a lecciones')}
                  accessibilityRole="button"
                  onPress={leaveOrStepBack}
                  style={[styles.backButton, { borderColor: languageTheme.accent }]}
                >
                  <BackArrowIcon />
                </Pressable>
                <LessonBrandMark
                  centeredWidth={portraitBrandWidth}
                  compact={useCompactPortraitBrand}
                  onPress={() => confirmLessonExit('home')}
                />
              </>
            ) : (
              <View style={styles.heroNavigation}>
                <Pressable
                  accessibilityLabel={ui(lang, 'Volver a lecciones')}
                  accessibilityRole="button"
                  onPress={leaveOrStepBack}
                  style={[styles.backButton, useCompactPhoneLayout ? styles.backButtonCompact : null, { borderColor: languageTheme.accent }]}
                >
                  <BackArrowIcon />
                </Pressable>
                <LessonBrandMark
                  compact={useCompactPhoneLayout}
                  onPress={() => confirmLessonExit('home')}
                />
              </View>
            )}
            {!isPortrait ? (
              <View style={styles.lessonStatus}>
                {missionExperience ? (
                  <MissionJourney
                    chapters={missionChapters}
                    compact={useCompactPhoneLayout}
                    location={missionLocation}
                    presentation={lesson.mission}
                    step={cardIndex + 1}
                    total={lesson.cards.length}
                  />
                ) : (
                  <StageJourney
                    allComplete={showCompletedJourney}
                    cards={lesson.cards}
                    compact={useCompactPhoneLayout}
                    currentIndex={cardIndex}
                    lessonId={lesson.id}
                    maxVisitedIndex={qaMode || showCompletedJourney ? lesson.cards.length - 1 : furthestCardIndex}
                    onStagePress={openStage}
                  />
                )}
              </View>
            ) : null}
            <Pressable
              accessibilityLabel={showHelp ? ui(lang, 'Ocultar ayuda') : ui(lang, 'Mostrar ayuda')}
              accessibilityRole="button"
              accessibilityState={{ expanded: showHelp }}
              onPress={help.open}
              style={[
                styles.helpButton,
                { borderColor: languageTheme.accent },
                useCompactPhoneLayout ? styles.helpButtonCompact : null,
                showHelp ? styles.helpButtonActive : null,
              ]}
            >
              <Text style={styles.helpButtonText}>?</Text>
            </Pressable>
          </View>
          {isPortrait ? (
            <View style={[
              styles.lessonStatus,
              styles.lessonStatusPortrait,
              missionExperience ? styles.missionStatusPortrait : styles.lessonStatusPhraseBox,
            ]}>
              {missionExperience ? (
                <MissionJourney
                  chapters={missionChapters}
                  compact
                  location={missionLocation}
                  presentation={lesson.mission}
                  step={cardIndex + 1}
                  total={lesson.cards.length}
                />
              ) : (
                <StageJourney
                  allComplete={showCompletedJourney}
                  cards={lesson.cards}
                  compact
                  currentIndex={cardIndex}
                  lessonId={lesson.id}
                  maxVisitedIndex={qaMode || showCompletedJourney ? lesson.cards.length - 1 : furthestCardIndex}
                  onStagePress={openStage}
                />
              )}
            </View>
          ) : null}
          {!missionExperience ? <View style={styles.lessonContext}>
            <View accessible accessibilityLabel={levelLessonLabel(lesson)} style={styles.lessonLocationRow}>
              {languageFlag ? <Text style={styles.lessonLocation}>{languageFlag}</Text> : null}
              <LevelBadge level={levelTag(lesson.level)} />
              <Text numberOfLines={1} style={[styles.lessonLocation, styles.lessonLocationText]}>
                <Text style={{ color: languageTheme.ink }}>{lessonLocation}</Text>
              </Text>
            </View>
            <Text accessibilityRole="header" style={[
              styles.stage,
              activeStageColor ? { color: activeStageColor } : null,
            ]}>
              {lessonStageLabel(lesson.id, currentCard.stage, lang).toUpperCase()}
            </Text>
            {isAutomaticSingleCard ? (
              // This section plays by itself; show the learner that the card is
              // about to move on instead of letting it happen unannounced.
              <View accessibilityLabel={ui(lang, 'Esta sección avanza sola')} style={styles.autoPill}>
                <Ionicons color="#4f7cac" name="play-circle" size={16} />
                <Text style={styles.autoPillText}>{ui(lang, 'Automático')}</Text>
                <View style={styles.autoTrack}>
                  <Animated.View style={[styles.autoFill, {
                    transform: [{
                      scaleX: automaticCountdown.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
                    }],
                  }]} />
                </View>
              </View>
            ) : null}
          </View> : null}
        </View> : null}
        {isCompletedSectionPicker ? (
          <View accessibilityLiveRegion="polite" style={styles.sectionPickerPanel}>
            <Text accessibilityRole="header" style={styles.sectionPickerTitle}>{ui(lang, 'Elige una sección')}</Text>
            <Text style={styles.sectionPickerText}>
              {ui(lang, 'Toca cualquiera de las secciones completadas de arriba para practicarla otra vez.')}
            </Text>
          </View>
        ) : null}
  </View>);
  const lessonContent = (
    <View onLayout={event => setLessonBodyWidth(event.nativeEvent.layout.width)} style={[styles.lessonBody, needsTextAnswerScrolling ? styles.lessonBodyGrowing : null,
      usesLessonPhoneLandscape ? styles.lessonBodyLandscape : null]}>
      {usesLessonPhoneLandscape ? <LessonLandscapeRail
        level={levelTag(lesson.level)} location={lessonLocation} stage={lessonStageLabel(lesson.id, currentCard.stage, lang)}
        color={activeStageColor || '#279487'} progress={`${cardIndex + 1} / ${lesson.cards.length}`}
        flag={languageFlag} theme={languageTheme}
        onBack={leaveOrStepBack} onHome={() => confirmLessonExit('home')}
        onMenu={() => setShowMissionLandscapeMenu(true)}
        imageUrl={isSentenceCard ? activeTurnImageUrl || currentCard.prompt_image_url : null} clockCues={isSentenceCard ? visualClockCues : undefined}
        speakerRole={isSentenceCard ? visualSpeakerRole : null} speaking={isSentenceCard && visualSpeakerTalking}>
        {!wideLandscapePrompt ? lessonPromptHeader : null}
      </LessonLandscapeRail> : usesMissionPhoneLandscape ? null : <>{lessonChrome}{lessonPromptHeader}</>}
      <View key="activity-column" style={[styles.activityColumn, needsTextAnswerScrolling ? styles.lessonBodyGrowing : null]}>
        {currentCard.context_es ? <Text testID="lesson-story-context" accessibilityLiveRegion="polite"
          maxFontSizeMultiplier={usesLessonPhoneLandscape ? 1.3 : undefined}
          style={[styles.storyContext, usesLessonPhoneLandscape ? styles.storyContextLandscape : null]}>{currentCard.context_es}</Text> : null}
        {wideLandscapePrompt ? tutorContext ? <View onLayout={event => setTutorPromptInset(event.nativeEvent.layout.height + 6)}>{lessonPromptHeader}</View> : lessonPromptHeader : null}
        <Animated.View
          key="lesson-activity"
          ref={pageRef}
          collapsable={false}
          onLayout={onPageLayout}
          accessibilityElementsHidden={isPageTurning}
          importantForAccessibility={isPageTurning ? 'no-hide-descendants' : 'auto'}
          {...(manualCardNavigation && !isMissionTileCard && !isMissionGameCard && !isSentenceCard ? cardPanResponder.panHandlers : {})}
          pointerEvents={isCompletedSectionPicker || isPageTurning ? 'none' : 'auto'}
          style={[
            styles.cardCarousel,
            !isSentenceCard && !usesMissionPhoneLandscape && needsTextAnswerScrolling ? styles.cardCarouselVerticalGrowth : null,
            isCompletedSectionPicker ? styles.reviewContentInactive : null,
            !isPageTurning && manualCardNavigation ? { transform: [{ translateX: cardTranslateX }] } : null,
          ]}
        >
          {isSentenceCard ? (
            <SentenceConstruction key={currentCard.slide_id} card={currentCard} vocabulary={lesson.vocabulary}
              activeTurnImageUrl={activeTurnImageUrl} clockCues={visualClockCues}
              speakerRole={visualSpeakerRole} speaking={visualSpeakerTalking}
              selected={selectedIds} result={result} disabled={!cardAudio.ready} showHelp={false} helpOpen={showHelp || tutor.visible}
              onTutor={tutorContext ? openTutor : undefined}
              playbackError={constructionReplyError}
              onChange={evaluateChoiceSelection} onReplay={() => {
                if (result === 'correct' && currentCard.success_audio_turns?.length) {
                  playConstructionAnswer(currentCard, currentCard.answer_audio_text || '');
                } else handleReplayButtonPress();
              }} onRetry={resetMissionSelection} />
          ) : usesMissionGameSurface && currentCard.mission_game ? (
            <MissionGameSurface
              card={currentCard as typeof currentCard & { mission_game: NonNullable<typeof currentCard.mission_game> }}
              cueUnavailable={missionCueUnavailable}
              interactionReady={missionInteractionReady && (!isMissionDecision || cardAudio.ready)}
              landscapeHeader={usesMissionPhoneLandscape ? (
                <MissionLandscapeHeader
                  location={missionLocation}
                  title={lesson.mission?.title ?? lesson.title}
                  step={cardIndex + 1}
                  total={lesson.cards.length}
                  onBack={leaveOrStepBack}
                  onHome={() => confirmLessonExit('home')}
                  onMenu={() => setShowMissionLandscapeMenu(true)}
                />
              ) : null}
              onCueRequest={playMissionCueAt}
              prohibitBlink={missionProhibitBlink}
              paused={!isAppActive || showHelp || tutor.visible || isPageTurning}
              decisionImageUrl={activeTurnImageUrl || currentCard.prompt_image_url}
              decisionClockCues={visualClockCues}
              onDecisionResponse={() => playDecisionSequence('answer')}
              onDecisionAdvance={advance}
              onDecisionRetry={resetMissionSelection}
              onTutorFocus={setTutorMission}
              onTutorInset={setTutorMissionInset}
              onTutor={openTutor}
              cueOrder={missionOrder}
              key={`mission-${cardIndex}-${cardRunId}`}
              onTargetFound={() => playMissionSound('tile-place')}
              onMisstep={recordMissionMisstep}
              onSubmit={submitMissionSelection}
              result={result}
            />
          ) : isPronunciation && !isPronunciationAudioReady ? (
            <View style={styles.center}>
              <PlayfulLoading label={ui(lang, 'Preparando pronunciación…')} />
            </View>
          ) : <LessonCardView
            vocabulary={lesson.vocabulary}
            activeTurnImageUrl={activeTurnImageUrl}
            clockCues={visualClockCues}
            speakerRole={visualSpeakerRole}
            speaking={visualSpeakerTalking}
            prohibitBlinkKey={learnProhibitBlinkKey}
            allowVerticalGrowth={needsTextAnswerScrolling}
            audioProvider={audioProvider}
            audioVoice={audioVoice}
            card={currentCard}
            key={`lesson-card-${cardIndex}-${cardRunId}`}
            onTeachingImageReady={learnTranslation.enabled ? () => setLoadedTeachingImageKey(helpCardKey) : undefined}
            onPromptImageReady={replyImage ? onPromptImageReady : undefined}
            promptImageLoadKey={replyImage ? promptImageLoadKey : undefined}
            level={lesson.level}
            lessonId={lesson.id}
            isAppActive={isAppActive && cardAudio.ready}
            pronunciationAutoplayReady={!isPageTurning && !missionChapterBreakHoldsAudio}
            isOffline={isOffline}
            offlinePronunciationPracticeEnabled={isOffline && offlinePronunciationAccepted}
            optionsInteractive={!isAutomaticSingleCard && !replyScenePending}
            pronunciationAudioTurns={pronunciationTurnSequence}
            missionVoiceGate={missionVoiceGateProgress}
            missionLandscapeHeader={usesMissionPhoneLandscape ? (
              <MissionLandscapeHeader
                location={missionLocation}
                title={lesson.mission?.title ?? lesson.title}
                step={cardIndex + 1}
                total={lesson.cards.length}
                onBack={leaveOrStepBack}
                onHome={() => confirmLessonExit('home')}
                onMenu={() => setShowMissionLandscapeMenu(true)}
              />
            ) : null}
            onPronunciationAttempted={pronunciationAttempted}
            onPronunciationReplayAvailabilityChange={setPronunciationReplayAvailable}
            onPronunciationPassed={pronunciationPassed}
            onPronunciationUnavailable={pronunciationUnavailable}
            onGrammarAnimationComplete={grammarAnimationComplete}
            onResetSelection={resetMissionSelection}
            onSelect={choose}
            optionTranslationsVisible={showOptionTranslateButton && optionTranslation.visible}
            onTutor={tutorContext ? openTutor : undefined}
            onUndoSelection={undoMissionSelection}
            result={result}
            selectedId={selectedId}
            selectedIds={selectedIds}
            showHelp={false}
            promptInteractionMode={promptInteractionMode}
            pronunciationReplayRequestId={pronunciationReplayRequestId}
            userId={profile.userId}
          />}
          {snapshot ? <LessonPageCurl snapshot={snapshot} turn={turn} onReady={revealPage} /> : null}
          {missionChapterBreak && !isPageTurning ? (
            <MissionChapterBreak
              content={missionChapterBreak}
              onDone={() => setMissionChapterBreak(null)}
            />
          ) : null}
        </Animated.View>
        {/* Lower right by default (2026-12-14). Wrong-answer feedback sits at the bottom and carries its
            own "Saber más" AI button, so the floating one steps aside until the learner retries. */}
        {tutorContext ? <FloatingTutorButton onPress={openTutor} topInset={usesMissionGameSurface ? tutorMissionInset : wideLandscapePrompt ? tutorPromptInset : 0}
          visible={isAppActive && !showHelp && !isPageTurning && !(result === 'wrong' && !usesMissionGameSurface) && !isCompletedSectionPicker && !showMissionLandscapeMenu && !missionChapterBreak && !sectionBriefing} /> : null}
      </View>
    </View>
  );
  return (
    <WordTapContext.Provider value={wordTaps.api}>
    <SafeAreaView style={styles.safeArea} onTouchStart={help.touchStart} onTouchEnd={help.touchEnd} onTouchCancel={help.touchEnd}>
      {tutorContext ? <LessonTutorSheet tutor={tutor} context={tutorContext} active={isForegroundActive}
        title={`${ui(lang, 'Lección')} ${lesson.sub_lesson_id} · ${lessonStageLabel(lesson.id, currentCard.stage, lang)}`}
        answer={tutorSubmittedAnswer(currentCard, tutorContext)} /> : null}
      <AudioConnectionNotice
        visible={isAppActive && !isCompletedSectionPicker && !cardAudio.ready}
        waiting={cardAudio.waiting}
        busy={cardAudio.busy}
        onRetry={cardAudio.retry}
        onExit={onExit}
      />
      <StatusBar hidden />
      {!missionExperience && !isSentenceCard && needsAccessibleScrolling ? (
        <ScrollView
          contentContainerStyle={[
            styles.pageScrollable,
            needsTextAnswerScrolling ? styles.pageScrollableTextAnswers : null,
            useCompactPhoneLayout ? styles.pageCompact : null,
            isPortrait ? styles.pagePortrait : null,
            isPronunciation ? styles.pagePronunciation : null,
          ]}
          persistentScrollbar
          style={styles.pageScroll}
        >
          {lessonContent}
        </ScrollView>
      ) : (
        <View style={[
          styles.page,
          useCompactPhoneLayout ? styles.pageCompact : null,
          isPortrait ? styles.pagePortrait : null,
          isPronunciation ? styles.pagePronunciation : null,
        ]}>{lessonContent}</View>
      )}
      <SentenceHelpOverlay
        message={currentCard.mission_game?.instruction_es
          || (awaitingConstructionRetry(currentCard, result) ? completionRetryHelp(lang) : lessonHelpText(currentCard, promptInteractionMode, lang))}
        mode={help.mode}
        onDismiss={help.dismiss}
        onSuppress={help.suppress}
      />
      <Modal
        animationType="fade"
        onRequestClose={() => setShowMissionLandscapeMenu(false)}
        transparent
        visible={showMissionLandscapeMenu}
      >
        <View style={styles.completedPromptBackdrop}>
          <ScrollView accessibilityViewIsModal style={styles.missionLandscapeMenuScroll} contentContainerStyle={styles.missionLandscapeMenu}>
            <Text accessibilityRole="header" style={styles.completedPromptTitle}>{ui(lang, 'Opciones de la lección')}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={ui(lang, 'Mostrar ayuda')} onPress={() => {
              setShowMissionLandscapeMenu(false);
              help.open();
            }} style={styles.completedPromptSecondary}>
              <Text style={styles.completedPromptSecondaryText}>{ui(lang, '?  Ayuda')}</Text>
            </Pressable>
            {!missionExperience ? <StageJourney allComplete={showCompletedJourney} cards={lesson.cards}
              currentIndex={cardIndex} lessonId={lesson.id}
              maxVisitedIndex={qaMode || showCompletedJourney ? lesson.cards.length - 1 : furthestCardIndex}
              onStagePress={index => { setShowMissionLandscapeMenu(false); openStage(index); }} /> : null}
            {qaToolbar}
            <Pressable accessibilityRole="button" onPress={() => setShowMissionLandscapeMenu(false)} style={styles.completedPromptPrimary}>
              <Text style={styles.completedPromptPrimaryText}>{missionExperience ? ui(lang, 'Volver al reto') : ui(lang, 'Volver a la lección')}</Text>
            </Pressable>
          </ScrollView>
        </View>
      </Modal>
      {wordTaps.api ? <WordBubble bubble={wordTaps.bubble} /> : null}
    </SafeAreaView>
    </WordTapContext.Provider>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: '#fbf7ef', flex: 1 },
  briefingTopRow: { alignItems: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingTop: 8 },
  briefingExit: {
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 14,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  briefingContext: { color: '#8a5a20', flex: 1, fontSize: 16, fontWeight: '900', letterSpacing: 0.8, textAlign: 'right' },
  autoPill: {
    alignItems: 'center',
    alignSelf: 'center',
    backgroundColor: '#e8eef7',
    borderRadius: 999,
    flexDirection: 'row',
    gap: 6,
    marginTop: 3,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  autoPillText: { color: '#3b5f88', fontSize: 12, fontWeight: '800' },
  autoTrack: { backgroundColor: '#c3d2e6', borderRadius: 3, height: 5, overflow: 'hidden', width: 54 },
  autoFill: { backgroundColor: '#4f7cac', height: '100%', transformOrigin: 'left center', width: '100%' },
  page: { flex: 1, gap: 6, padding: 6 },
  pagePortrait: { gap: 7, padding: 10 },
  pageCompact: { gap: 4, padding: 4 },
  pagePronunciation: { gap: 4, paddingBottom: 4, paddingTop: 4 },
  pageScroll: { flex: 1 },
  pageScrollable: { gap: 6, padding: 6, paddingBottom: 16 },
  pageScrollableTextAnswers: { flexGrow: 1 },
  completionPage: { alignItems: 'center', flexGrow: 1, justifyContent: 'center', paddingHorizontal: 28, paddingVertical: 24 },
  activityColumn: { flex: 1, minHeight: 0, minWidth: 0, gap: 6 },
  lessonBody: { flex: 1, minHeight: 0, gap: 7 },
  lessonBodyGrowing: { flex: 0, flexGrow: 1 },
  lessonBodyLandscape: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  lessonChrome: { gap: 7 },
  contentHeaderRail: { minHeight: 0, padding: 4, flexShrink: 0 },
  promptRowRail: { minHeight: 0, alignItems: 'center' },
  promptTapTargetRail: { paddingHorizontal: 0 },
  phraseReplayRail: { position: 'relative', top: 0, right: 0, marginTop: 0, width: 48, height: 48 },
  cardCarousel: { flex: 1, minWidth: 0, minHeight: 0 },
  missionLandscapeMenuScroll: { backgroundColor: '#fffdf8', borderRadius: 20, flexGrow: 0, maxHeight: '100%', maxWidth: 620, width: '100%' },
  missionLandscapeMenu: { gap: 8, padding: 16 },
  cardCarouselVerticalGrowth: { flexBasis: 'auto', flexGrow: 1, flexShrink: 0 },
  reviewContentInactive: { opacity: 0.28 },
  sectionPickerPanel: {
    alignItems: 'center',
    backgroundColor: '#eef8f5',
    borderColor: '#83bfb1',
    borderRadius: 18,
    borderWidth: 2,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  sectionPickerTitle: { color: '#176b5d', fontSize: 20, fontWeight: '900', textAlign: 'center' },
  sectionPickerText: { color: '#49635e', fontSize: 14, lineHeight: 19, marginTop: 3, textAlign: 'center' },
  completedPromptBackdrop: {
    alignItems: 'center',
    backgroundColor: 'rgba(25, 32, 35, 0.58)',
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  completedPromptCard: {
    backgroundColor: '#fffdf8',
    borderColor: '#ddc9a7',
    borderRadius: 24,
    borderWidth: 2,
    maxWidth: 480,
    padding: 24,
    width: '100%',
  },
  completedPromptTitle: { color: '#24333a', fontSize: 25, fontWeight: '900', textAlign: 'center' },
  completedPromptPrimary: { alignItems: 'center', backgroundColor: '#23856f', borderRadius: 15, marginTop: 22, minHeight: 54, justifyContent: 'center', paddingHorizontal: 18 },
  completedPromptPrimaryText: { color: '#fff', fontSize: 16, fontWeight: '900', textAlign: 'center' },
  completedPromptSecondary: { alignItems: 'center', borderColor: '#23856f', borderRadius: 15, borderWidth: 2, marginTop: 10, minHeight: 52, justifyContent: 'center', paddingHorizontal: 18 },
  completedPromptSecondaryText: { color: '#176b5d', fontSize: 15, fontWeight: '900', textAlign: 'center' },
  // Two rows inside the same 54-point bar: a status line, then lesson («»), card (‹›), restart and auto.
  qaToolbar: { backgroundColor: '#3f2859', borderRadius: 12, gap: 2, justifyContent: 'center', minHeight: 54, paddingHorizontal: 8, paddingVertical: 4 },
  qaContext: { color: '#fff', fontSize: 8, fontWeight: '800', lineHeight: 10 },
  qaActions: { alignItems: 'center', flexDirection: 'row', gap: 5 },
  qaAction: { alignItems: 'center', backgroundColor: '#fff', borderRadius: 10, height: 34, justifyContent: 'center', width: 40 },
  qaLessonAction: { backgroundColor: '#f4d58d' },
  qaActionDisabled: { opacity: 0.3 },
  qaActionText: { color: '#3f2859', fontSize: 24, fontWeight: '900', lineHeight: 27 },
  qaRestart: { alignItems: 'center', backgroundColor: '#eee3f7', borderRadius: 10, flex: 1, height: 34, justifyContent: 'center', paddingHorizontal: 4 },
  qaRestartText: { color: '#4f2769', fontSize: 12, fontWeight: '900' },
  qaAuto: { alignItems: 'center', borderColor: '#b997cf', borderRadius: 10, borderWidth: 1, height: 34, justifyContent: 'center', minWidth: 68, paddingHorizontal: 6 },
  qaAutoActive: { backgroundColor: '#bde8cd', borderColor: '#8fc7a5' },
  qaAutoText: { color: '#e8dff0', fontSize: 11, fontWeight: '900' },
  qaAutoTextActive: { color: '#245d3d' },
  hero: { backgroundColor: '#ffe8c7', borderColor: '#dab277', borderRadius: 15, borderWidth: 1, paddingHorizontal: 5, paddingVertical: 5 },
  heroCompact: { paddingHorizontal: 4, paddingVertical: 3 },
  heroPortrait: {
    backgroundColor: '#fff0d6',
    borderColor: '#d9b873',
    borderRadius: 25,
    elevation: 2,
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 10,
    position: 'relative',
    shadowColor: '#9a7244',
    shadowOffset: { height: 3, width: 0 },
    shadowOpacity: 0.1,
    shadowRadius: 7,
  },
  heroGlowCoral: { backgroundColor: '#f7b7a7', borderRadius: 90, height: 150, left: -45, opacity: 0.1, position: 'absolute', top: -65, width: 150 },
  heroGlowMint: { backgroundColor: '#a9dfcf', borderRadius: 100, bottom: -75, height: 180, opacity: 0.12, position: 'absolute', right: -55, width: 180 },
  heroGlowGold: { backgroundColor: '#f4cf72', borderRadius: 65, height: 110, opacity: 0.2, position: 'absolute', right: 75, top: -55, width: 110 },
  heroTop: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  heroTopPortrait: { minHeight: 48, position: 'relative' },
  heroNavigation: { alignItems: 'center', flexDirection: 'row', gap: 7 },
  logoPill: { height: 50, overflow: 'hidden', width: 205 },
  logoPillCompact: { height: 40, width: 165 },
  // The logo is twice as wide as tall. It fills the box's height: next to the back
  // button when the header is a row, in the middle of the box when it is centred.
  brandLogoImage: { alignSelf: 'flex-start', aspectRatio: 2, height: '100%' },
  brandLogoCentered: { alignSelf: 'center' },
  backButton: { alignItems: 'center', backgroundColor: '#fff', borderColor: '#dab277', borderRadius: 15, borderWidth: 1, height: 48, justifyContent: 'center', width: 48 },
  backButtonCompact: { borderRadius: 12, height: 40, width: 40 },
  backArrowIcon: { height: 20, position: 'relative', width: 26 },
  backArrowShaft: { backgroundColor: '#f06d3f', borderRadius: 2, height: 4, left: 7, position: 'absolute', top: 8, width: 17 },
  backArrowHead: { borderBottomColor: 'transparent', borderBottomWidth: 7, borderRightColor: '#f06d3f', borderRightWidth: 10, borderTopColor: 'transparent', borderTopWidth: 7, height: 0, left: 0, position: 'absolute', top: 3, width: 0 },
  lessonStatus: { alignItems: 'stretch', flex: 1, justifyContent: 'center', marginHorizontal: 3 },
  lessonStatusPortrait: { flex: 0, height: 50, marginHorizontal: 0, marginTop: 6, width: '100%' },
  lessonStatusPhraseBox: { flexBasis: 50, flexShrink: 0, minHeight: 50 },
  missionStatusPortrait: { flexBasis: 78, flexShrink: 0, height: 78, minHeight: 78 },
  lessonContext: { alignItems: 'center', marginTop: 4, paddingBottom: 1 },
  helpButton: { alignItems: 'center', backgroundColor: '#fff', borderColor: '#dab277', borderRadius: 24, borderWidth: 2, height: 48, justifyContent: 'center', width: 48 },
  helpButtonCompact: { borderRadius: 20, height: 40, width: 40 },
  helpButtonActive: { backgroundColor: '#f4c95d' },
  helpButtonText: { color: '#24333a', fontSize: 16, fontWeight: '900' },
  contentHeader: { backgroundColor: '#fff', borderColor: '#e4ded2', borderRadius: 18, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 7 },
  contentHeaderCompact: { borderRadius: 14, paddingHorizontal: 9, paddingVertical: 3 },
  contentHeaderPortrait: {
    backgroundColor: '#fffaf1',
    borderColor: '#ead6b5',
    borderRadius: 24,
    borderWidth: 2,
    elevation: 2,
    paddingHorizontal: 12,
    paddingVertical: 9,
    shadowColor: '#8d684a',
    shadowOffset: { height: 2, width: 0 },
    shadowOpacity: 0.09,
    shadowRadius: 6,
  },
  contentHeaderCompactInstruction: { paddingBottom: 6, paddingTop: 6 },
  contentHeaderPhraseBox: { justifyContent: 'center', minHeight: 76, overflow: 'visible' },
  contentHeaderPhraseBoxCompact: { minHeight: 58, paddingBottom: 4, paddingTop: 4 },
  lessonLocationRow: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'center', maxWidth: '100%' },
  lessonLocationText: { flexShrink: 1 },
  lessonLocation: { color: '#8b765d', fontSize: 16, fontWeight: '900', letterSpacing: 0.8, lineHeight: 20, textAlign: 'center' },
  stage: { color: '#4d5559', fontSize: 20, fontWeight: '900', letterSpacing: 1.1, lineHeight: 24, textAlign: 'center' },
  promptRow: { justifyContent: 'center', minHeight: 38, position: 'relative' },
  promptRowCompactInstruction: { minHeight: 44 },
  promptTapTarget: { width: '100%' },
  prompt: { color: '#111', fontWeight: '900', textAlign: 'center' },
  promptCompactInstruction: { fontWeight: '600' },
  storyContextLandscape: { fontSize: 13, lineHeight: 17, paddingVertical: 3 },
  storyContext: { color: '#4d5559', fontSize: 14, lineHeight: 19, textAlign: 'center', paddingHorizontal: 10, paddingVertical: 6, flexShrink: 0 },
  promptRowPhraseBox: { minHeight: 64, overflow: 'visible' },
  promptRowPhraseBoxCompact: { minHeight: 50 },
  promptTapTargetPhraseBox: { paddingHorizontal: 44 },
  promptTapTargetSilentRecognition: { paddingHorizontal: 28 },
  promptPhraseBox: { color: '#24333a', fontWeight: '800' },
  phraseReplayButton: {
    alignItems: 'center',
    backgroundColor: 'transparent',
    borderRadius: 22,
    height: 44,
    justifyContent: 'center',
    marginTop: -22,
    position: 'absolute',
    right: -8,
    top: '50%',
    width: 44,
    zIndex: 3,
  },
  phraseReplayIcon: {
    alignItems: 'center',
    backgroundColor: '#23856f',
    borderColor: '#176b5d',
    borderRadius: 14,
    borderWidth: 1,
    height: 28,
    justifyContent: 'center',
    position: 'absolute',
    right: 0,
    width: 28,
  },
  phraseReplayIconPlaying: { backgroundColor: '#176b5d' },
  phraseReplayIconDisabled: { opacity: 0.45 },
  optionTranslateButton: {
    alignItems: 'center',
    alignSelf: 'center',
    backgroundColor: '#eef7f4',
    borderColor: '#9fcfc2',
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 5,
    marginTop: 4,
    minHeight: 28,
    paddingHorizontal: 12,
    paddingVertical: 3,
  },
  optionTranslateButtonActive: { backgroundColor: '#d6efe8', borderColor: '#23856f' },
  optionTranslateLabel: { color: '#176b5d', fontSize: 13, fontWeight: '800' },
  replayButtonPressed: { opacity: 0.82, transform: [{ scale: 0.95 }] },
  translationSlot: { justifyContent: 'center', marginTop: 2, minHeight: 34 },
  translationIcon: { alignItems: 'center', bottom: 0, justifyContent: 'center', left: 0, position: 'absolute', right: 0, top: 0 },
  inlineTranslation: {
    color: '#58656b',
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 17,
    marginTop: 2,
    textAlign: 'center',
  },
  highlight: { color: '#d99b00', fontWeight: '900' },
  newVocabulary: {
    color: '#d99b00',
    fontWeight: '900',
    textShadowColor: '#fff0a8',
    textShadowOffset: { height: 0, width: 0 },
    textShadowRadius: 8,
  },
  conceptFocus: { letterSpacing: 0.3 },
  center: { alignItems: 'center', flex: 1, justifyContent: 'center', paddingHorizontal: 28 },
  errorTitle: { color: '#24333a', fontSize: 23, fontWeight: '900', textAlign: 'center' },
  errorText: { color: '#a34842', fontSize: 14, marginTop: 9, textAlign: 'center' },
  primary: { alignItems: 'center', backgroundColor: '#c94d24', borderRadius: 15, justifyContent: 'center', marginTop: 20, minHeight: 54, paddingHorizontal: 26 },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '900' },
  linkButton: { marginTop: 15, padding: 10 },
  linkText: { color: '#16766f', fontSize: 15, fontWeight: '800' },
  completeMark: { backgroundColor: '#2f8f62', borderRadius: 42, color: '#fff', fontSize: 40, fontWeight: '900', height: 84, lineHeight: 80, textAlign: 'center', width: 84 },
  completeEyebrow: { color: '#697177', fontSize: 11, fontWeight: '900', letterSpacing: 1.2, marginTop: 20 },
  completeTitle: { color: '#24333a', fontSize: 31, fontWeight: '900', marginTop: 5 },
  completeText: { color: '#526168', fontSize: 16, lineHeight: 23, marginTop: 8, textAlign: 'center' },
});
