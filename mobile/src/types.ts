import type { LearnerLanguage } from './learnerLanguages';
import type { TargetLanguage, UiLanguage } from './uiText';

export type TeachingClock = { hour: number; minute: number; label?: string };
export type CourseDelivery = 'quick' | 'clear' | 'a1-pronunciation-v1';

export type ChoiceOption = {
  id: string;
  image_url: string;
  label: string | null;
  clock_cues?: TeachingClock[];
  /** Authored Spanish for a written Recognize choice, shown only by the Traducir button. */
  spanish_translation?: string;
  /** The first photo of a two-part line's pair; `image_url` is the second (photoPair.ts). */
  lead_image_url?: string;
};

export type CourseAudioAsset = {
  id: string;
  purpose: 'prompt' | 'answer' | string;
  text: string;
  mode: string;
  variant: string;
  image_ref: string;
  semantic_role: string;
  speaker_role: string;
  profile_id: string;
  revision: number;
  delivery?: CourseDelivery;
};

export type CourseAudioTurn = {
  text: string;
  speaker_role: string;
  image_url: string;
  delivery?: CourseDelivery;
  clock_cues?: TeachingClock[];
  spanish_translation?: string;
};

export type MissionGameKind =
  | 'guided-search'
  | 'crowd-search'
  | 'family-link'
  | 'action-hunt'
  | 'contrast-hunt'
  | 'conversation-decision'
  | 'voice-gate';

export type MissionGameTarget = {
  id: string;
  label_es: string;
  rect: { x: number; y: number; width: number; height: number };
  accepted_option_ids: string[];
  head_anchors?: { x: number; y: number }[];
  group_chest_anchor?: { x: number; y: number } | null;
  subject_kind?: 'object' | null;
};

export type MissionGameCue = {
  id: string;
  text: string;
  answer_text: string;
  target_id: string;
  option_id: string;
  delivery?: 'quick' | 'clear';
};

export type MissionGame = {
  kind: MissionGameKind;
  instruction_es: string;
  validation: 'single' | 'ordered' | 'unordered';
  targets: MissionGameTarget[];
  cues: MissionGameCue[];
  tutorial_mode?: 'guided-no-fail';
  cue_audio_text?: string;
  cue_order?: 'authored';
  scene_scope?: 'two-person-dialogue';
  completion_scene?: { image_url: string; context_es: string };
};

/** Yesterday, today and tomorrow photos of a Learn card; `focus` is the day shown bigger at rest. */
export type PhotoTimeline = {
  yesterday: string;
  today: string;
  tomorrow: string;
  focus: 'yesterday' | 'today';
};

/**
 * A person today remembering (past) or imagining (future) a scene from another time
 * (user design 2026-12-03): the scene fills a thought bubble, the person is small in the
 * opposite lower corner, and `labels` says when in the learner's help language.
 */
export type MemoryBubble = {
  scene: string;
  person: string;
  person_focus?: [number, number];
  person_zoom?: number;
  direction: 'past' | 'future';
  labels: Partial<Record<'es' | 'en' | 'de' | 'fr', string>>;
};

export type LessonCard = {
  slide_id: string;
  interaction_type?: string | null;
  prompt: string;
  prompt_presentation?: 'written' | null;
  context_es?: string | null;
  /** Set only on German course cards: German grammar feedback in English. */
  target_language?: 'de' | 'es' | 'fr' | 'it' | 'pt' | null;
  stage: string;
  correct_option_id: string;
  correct_option_ids?: string[];
  options: ChoiceOption[];
  audio_text: string | null;
  answer_audio_text: string | null;
  prompt_image_url: string;
  spanish_translation?: string | null;
  learn_translation_preview_ms?: number | null;
  /** Set on the device, never authored: a look-alike word note (learnWordHints.ts). */
  word_hint?: string;
  pedagogy_note?: string | null;
  audio_speaker?: string | null;
  answer_audio_speaker?: string | null;
  audio_revision?: number;
  answer_audio_revision?: number;
  audio_turns?: CourseAudioTurn[];
  answer_audio_turns?: CourseAudioTurn[];
  success_audio_turns?: CourseAudioTurn[];
  answer_audio_policy?: 'authored-only';
  clock_cues?: TeachingClock[];
  reply_image_timing?: 'after-prompt' | null;
  photo_timeline?: PhotoTimeline | null;
  memory_bubble?: MemoryBubble | null;
  audio_assets: CourseAudioAsset[];
  mission_chapter_id?: string;
  mission_game?: MissionGame;
};

export type MissionChapter = {
  id: string;
  title: string;
  objective: string;
};

export type MissionPresentation = {
  label: string;
  title: string;
  briefing: string;
  kickoff_image_url: string;
  objectives: string[];
  completion_title: string;
  completion_message: string;
  voice_heading?: string;
  voice_instruction?: string;
  voice_success_label?: string;
  chapters: MissionChapter[];
};

export type Lesson = {
  id: string;
  title: string;
  level: string;
  unit_id?: string;
  unit_title?: string;
  unit_outcome?: string;
  lesson_id?: string;
  lesson_title?: string;
  sub_lesson_id?: string;
  sub_lesson_title?: string;
  goal: string;
  vocabulary: string[];
  review_vocabulary?: string[];
  grammar_function?: string;
  prerequisite?: string;
  speaking_outcome?: string;
  purposeful_review_slides?: string[];
  experience_type?: 'mission';
  content_revision: number;
  mission?: MissionPresentation;
  cards: LessonCard[];
};

export type MissionLesson = Lesson & {
  experience_type: 'mission';
  content_revision: number;
  mission: MissionPresentation;
  cards: Array<LessonCard & { mission_chapter_id: string }>;
};

export type LessonSummary = Omit<Lesson, 'goal' | 'vocabulary' | 'cards'> & {
  course_id?: string;
  thumbnail_image_url?: string;
  description?: string;
};

export type LessonProgress = {
  lesson_id: string;
  completed: true;
  passed: boolean;
  score: number;
  total_cards: number;
  percentage: number;
  completed_at: string;
};

export type LearnerProfile = {
  qaAccess?: boolean;
  userId?: string;
  displayName: string;
  level: string;
  immediateGoal: string;
  learningMode: string;
  confidence: string;
  sessionLength: string;
  challenge: string[];
  /** Languages chosen at onboarding, each with its own help language and goal (2026-11-28). */
  languages?: LearnerLanguage[];
  /** The target language the course home shows. */
  activeTarget?: TargetLanguage;
};

export type SavedUser = {
  id: string;
  display_name: string;
  profile: Omit<LearnerProfile, 'userId' | 'displayName'> & Partial<LearnerProfile>;
};

export type WordScore = {
  word?: string;
  quality_score?: number;
  error_type?: string;
  offset_ms?: number;
  duration_ms?: number;
  syllable_score_list?: { letters?: string; quality_score?: number; offset_ms?: number; duration_ms?: number }[];
  phone_score_list?: { phone?: string; quality_score?: number; offset_ms?: number; duration_ms?: number }[];
};

export type PronunciationFeedbackCode =
  | 'CLEAR_AND_SMOOTH'
  | 'CLEAR_BUT_SLOW'
  | 'GOOD_SOUNDS_TRY_SMOOTHER'
  | 'MISSING_PART'
  | 'RETRY_TARGET_SOUND'
  | 'RECORDING_UNCLEAR'
  | 'NO_SPEECH'
  | 'SYSTEM_UNCERTAIN';

export type PronunciationResult = {
  expectedText?: string;
  recognizedText?: string;
  recognized_text?: string;
  raw?: {
    accuracyScore?: number;
    fluencyScore?: number;
    completenessScore?: number;
    prosodyScore?: number;
    pronScore?: number;
  };
  interpreted?: {
    level: 'PRE_A1' | 'A1' | 'A2_PLUS';
    exerciseType: 'WORD' | 'SHORT_PHRASE' | 'SENTENCE';
    soundAccuracy: number;
    completeness: number;
    smoothness: number | null;
    prosody: number | null;
    pedagogicalScore: number;
    passed: boolean;
    confidence: 'HIGH' | 'MEDIUM' | 'LOW';
    feedbackCode: PronunciationFeedbackCode;
  };
  diagnostics?: {
    longestPauseMs?: number | null;
    pauseToleranceMs?: number;
    unexpectedBreaks?: number;
    missingBreaks?: number;
    missingWords?: string[];
    weakWords?: string[];
    weakPhonemes?: { phoneme: string; score: number }[];
    missingFinalWords?: string[];
    recognitionConfidence?: number | null;
    snr?: number | null;
    fallbackUsed?: boolean;
  };
  feedback?: {
    code: PronunciationFeedbackCode;
    target?: string | null;
    messages: { en: string; es: string };
  };
  feature_flags?: { pedagogicalScoring?: boolean };
  _timing?: {
    audio_bytes?: number;
    backend_total_ms?: number;
    client_request_ms?: number;
    convert_audio_ms?: number;
    provider_ms?: number;
    read_audio_ms?: number;
    recorder_finalize_ms?: number;
    uploaded_audio_bytes?: number;
  };
  text_score?: {
    quality_score?: number;
    word_score_list?: WordScore[];
    azure_scores?: {
      accuracy?: number;
      fluency?: number;
      completeness?: number;
      prosody?: number;
      pronunciation?: number;
    };
  };
};

export type LessonFeedbackInput = {
  userId: string;
  sessionId?: string;
  lessonId: string;
  clarityRating: string;
  learningSupport: string;
  commentText?: string;
  score: number;
  totalCards: number;
  appVersion?: string;
  updateId?: string;
  viewportWidth: number;
  viewportHeight: number;
};
