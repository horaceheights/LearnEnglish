"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  getApiBaseUrl,
  getCourseAudioUrl,
  getPronunciationStreamingToken,
  hasVisualAudioPlaceholder,
  interpretAzurePronunciation,
  getLearnerByName,
  getLesson,
  logCardAttempt,
  preloadCourseAudio,
  sanitizeCourseAudioText,
  saveLearnerProfile,
  scorePronunciationAudio,
  startLessonSession,
} from "../lib/api";
import { awaitingConstructionRetry } from "../../mobile/src/constructionTeaching";
import LessonHelpPopup from "./LessonHelpPopup";
import LessonTutor from "./LessonTutor";
import { TutorButton } from "./TutorButton";
import { FloatingTutorButton } from "./FloatingTutorButton";
import { primeTutorAudio } from "../lib/tutorAudio";
import { tutorSubmittedAnswer, tutorCardContext } from "../../mobile/src/lessonTutor";
import { useLessonTutor } from "../../mobile/src/hooks/useLessonTutor";
import { askTutor } from "../lib/tutorApi";
import { HELP_STORAGE_PREFIX, useContextualHelp } from "../../mobile/src/hooks/useContextualHelp";
import { COMPLETION_RETRY_HELP, isFirstSectionHelpIntroduction, lessonHelpText } from "../../mobile/src/lessonHelp";
import {
  lessonHeaderPromptText,
  lessonStageLabel,
  listeningChoiceInstruction,
  pronunciationInstruction,
  usesCompactListenInstruction,
  usesCompactRecognizeInstruction,
} from "../../mobile/src/lessonInstructions";
import { isWrittenRecognize, recognizeAnswerReplayText } from "../../mobile/src/lessonPromptPresentation";
import { lessonMistakeHint as getLessonMistakeHint } from "../../mobile/src/lessonMistakeHints";
import { replyImageAfterPrompt, teachingOptionImageUrl, visibleTurnImageUrl } from "../../mobile/src/lessonTurnImages";
import { learnTranslationText, useLearnTranslationPreview } from "../../mobile/src/hooks/useLearnTranslationPreview";
import { useManualSentenceTranslation } from "../../mobile/src/hooks/useManualSentenceTranslation";
import { OPTION_TRANSLATION_BUTTON_LABEL, optionTranslationText, optionTranslationsAvailable } from "../../mobile/src/optionTranslations";
import { WavAudioRecorder } from "../lib/WavAudioRecorder";
import { isMissionLesson } from "../lib/missionExperience.mjs";
import useStaticSfx from "../lib/useStaticSfx";
import useLessonPageTurn from "../lib/useLessonPageTurn";
import CelebrationMission from "./CelebrationMission";
import { playDecisionTurns } from "../../mobile/src/missionConversationDecision";
import { missionCueOrder } from "../lib/missionTargetInteraction.cjs";
import MissionCompletion from "./MissionCompletion";
import LessonResultScreen, { LessonGoodbye } from "./LessonResultScreen";
import LessonPracticeEntry from "./LessonPracticeEntry";
import { practiceAvailable } from "../../mobile/src/lessonPractice";
import { courseLessonName, newLessonRunId, nextCourseLesson, recoverLessonCard, remainingReviewCards, resultSummary } from "../../mobile/src/lessonResult";
import { parseSavedLessonRun } from "../../mobile/src/lessonResume";
import { accountCheckpoints, loadAccountCheckpoint, scheduleAccountSync } from '../lib/accountSync';
import { progressScope } from '../../mobile/src/accountSession';
import { lessonResults, syncLocalLessonResults } from "../lib/localLessonResults";
import MissionJourney from "./MissionJourney";
import SentenceConstruction from "./SentenceConstruction";
import { vocabularyParts, NEW_VOCABULARY_COLOR } from "../../mobile/src/lessonVocabulary";
import { isWordConstruction, sentenceIsCorrect } from "../../mobile/src/sentenceConstruction";
import { mediaUrl } from "../lib/mediaUrl";
import TeachingClocks from './TeachingClocks';
import SpeakerBubble from './SpeakerBubble';
import { cardClockCues, visibleClockCues } from '../../mobile/src/teachingClock';
import { lineSpeaker, optionSpeaker } from '../../mobile/src/speakerBubble';

const PROFILE_STORAGE_KEY = "learn-english-profile-v1";
const LESSON_IMAGE_VERSION = "20260920-action-continuity-v3";
const LESSON_VIDEO_VERSION = "20260920-action-continuity-v3";
const SPANGLISH_LOGO_SRC = "/neoglot-logo.svg";
const COURSE_AUDIO_PRELOAD_AHEAD = 8;
const MISSING_CARD_AUDIO_ASSET_ID = "missing-card-audio-asset";
const DEFAULT_PROFILE = {
  level: "new",
  immediateGoal: "unsure",
  learningMode: "natural_guided",
  confidence: "trying",
  sessionLength: "short",
  challenge: [],
};

const COURSE_MENU_VISUALS = {
  units: {
    "unit-1": {
      title: "People, Family, and Actions",
      description: "Aprende personas, familia y acciones con una progresion clara.",
      images: ["boy.webp", "girl_is_reading.webp", "they_boy_girl_are_running.webp"],
      accent: "#ffe1ad",
    },
    "unit-2": {
      title: "Places, Objects, Numbers, and Colors",
      description: "Conecta lugares con personas, acciones, objetos, numeros, colores y distancia.",
      images: ["a1_school.webp", "a1_phone.webp", "a1_photo_number_card_03_v1.webp"],
      accent: "#dceef8",
    },
    "unit-3": {
      title: "Me and Other People",
      description: "Presentate, pregunta por otras personas y habla de edad, origen, trabajo y pertenencias.",
      images: ["a1_ana.webp", "a1_luis.webp", "a1_teacher.webp"],
      accent: "#f1e4fa",
    },
    "unit-4": {
      title: "Home and Daily Life",
      description: "Describe la casa, la ubicacion de objetos y las rutinas de cada dia.",
      images: ["a1_home.webp", "a1_kitchen.webp", "a1_bed.webp"],
      accent: "#e2f1dc",
    },
    "unit-5": {
      title: "Food, Drinks, and Shopping",
      description: "Habla de comida, gustos, necesidades, precios y pedidos sencillos.",
      images: ["a1_apple.webp", "a1_rice.webp", "a1_coffee.webp"],
      accent: "#ffe5bd",
    },
    "unit-6": {
      title: "Around Town",
      description: "Ubica servicios, usa transporte, pide ayuda y sigue direcciones y horarios.",
      images: ["a1_bank.webp", "a1_station.webp", "a1_taxi.webp"],
      accent: "#dff4ef",
    },
    "unit-7": {
      title: "Everyday Needs and A1 Integration",
      description: "Integra cuerpo, sentimientos, ropa, clima, pasatiempos y frases de ayuda.",
      images: ["a1_happy.webp", "a1_umbrella.webp", "a1_watch_tv.webp"],
      accent: "#f6e3d6",
    },
  },
  lessons: {
    "lesson-1": {
      description: "Avanza desde personas y acciones hasta una mision familiar completa.",
      images: ["man_is_walking.webp", "woman_is_reading.webp"],
    },
  },
  subLessons: {
    "lesson-1-people-actions": {
      description: "Personas y acciones basicas con imagenes.",
      image: "boy_is_reading.webp",
      accent: "#ffe8c7",
    },
    "lesson-2-pronouns": {
      description: "Cuatro personas avanzan de acciones a frases más largas.",
      image: "boy_is_eating.webp",
      accent: "#dff4ef",
    },
    "lesson-3-two-people": {
      description: "They y are para hablar de dos personas.",
      image: "they_boy_girl_are_running.webp",
      accent: "#e5eefb",
    },
    "lesson-4-children-siblings": {
      description: "La familia, los bebes y los ninos.",
      image: "family_all_members.webp",
      accent: "#ffe7bd",
    },
    "lesson-1-5-brothers-sisters-adults": {
      description: "Hermanos, hermanas y adultos.",
      image: "family_sisters.webp",
      accent: "#e5eefb",
    },
    "lesson-5-parents-grandparents": {
      description: "Padres, abuelos y nietos.",
      image: "family_grandparents.webp",
      accent: "#f1e4fa",
    },
    "lesson-6-family-actions": {
      description: "Acciones utiles dentro de la familia.",
      image: "family_children_playing.webp",
      accent: "#dff4ef",
    },
    "lesson-7-is-are-not": {
      description: "Contrasta lo que cada persona hace y no hace.",
      image: "family_parents_talking.webp",
      accent: "#ffe8c7",
    },
    "lesson-8-who": {
      description: "Preguntas y respuestas para identificar personas.",
      image: "family_parents.webp",
      accent: "#e5eefb",
    },
    "lesson-9-unit-review": {
      description: "Una historia nueva reúne personas, familia y acciones.",
      image: "a1_u1_review_family_story.webp",
      accent: "#f1e4fa",
    },
    "lesson-10-family-mission": {
      description: "Encuentra personas, conecta la familia y sigue sus acciones hasta la celebracion.",
      image: null,
      missionRoute: true,
      accent: "#ffe1ad",
    },
  },
};

const styles = {
  page: {
    minHeight: "100vh",
    padding: "32px 20px 48px",
  },
  main: {
    display: "grid",
    gap: "20px",
  },
  hero: {
    background: "linear-gradient(135deg, #fff8ed 0%, #ffe5bd 58%, #dff4ef 100%)",
    borderRadius: "28px",
    color: "var(--text)",
    padding: "28px",
    border: "1px solid rgba(218, 178, 119, 0.72)",
    boxShadow: "0 22px 54px rgba(92, 61, 22, 0.12)",
  },
  board: {
    background: "var(--surface)",
    border: "1px solid var(--line)",
    borderRadius: "28px",
    padding: "28px",
    boxShadow: "0 14px 40px rgba(22, 33, 39, 0.06)",
  },
  choiceGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: "20px",
  },
  cardButton: {
    border: "4px solid var(--text)",
    borderRadius: "24px",
    overflow: "hidden",
    background: "#fff",
    padding: "10px",
    cursor: "pointer",
    transition: "transform 0.12s ease, box-shadow 0.12s ease, border-color 0.12s ease",
    boxShadow: "0 12px 30px rgba(22, 33, 39, 0.08)",
  },
  iconOnlyButton: {
    width: "40px",
    height: "40px",
    border: "1px solid var(--line)",
    borderRadius: "999px",
    background: "#fff",
    color: "var(--text)",
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
  },
  image: {
    width: "100%",
    height: "380px",
    objectFit: "cover",
    objectPosition: "center",
    display: "block",
    borderRadius: "18px",
    background: "var(--surface-2)",
  },
  feedback: {
    borderRadius: "20px",
    padding: "16px 18px",
    fontWeight: 600,
  },
  primaryButton: {
    border: 0,
    borderRadius: "16px",
    background: "linear-gradient(135deg, var(--orange), #e96f42)",
    color: "#fff",
    padding: "14px 18px",
    cursor: "pointer",
    fontWeight: 700,
    width: "100%",
    boxShadow: "0 10px 22px rgba(233, 111, 66, 0.22)",
  },
  subtleButton: {
    border: "1px solid var(--line)",
    borderRadius: "16px",
    background: "#fff",
    color: "var(--text)",
    padding: "12px 16px",
    cursor: "pointer",
    width: "100%",
  },
  profileIconButton: {
    width: "44px",
    height: "44px",
    border: "1px solid var(--line)",
    borderRadius: "999px",
    background: "var(--surface)",
    color: "var(--green)",
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0 12px 28px rgba(22, 33, 39, 0.08)",
  },
};

function UserIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none">
      <path
        d="M12 12.25a4.25 4.25 0 1 0 0-8.5 4.25 4.25 0 0 0 0 8.5Z"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path
        d="M4.75 20.25c.85-3.55 3.32-5.35 7.25-5.35s6.4 1.8 7.25 5.35"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function SpanGlishLogo({ compact = false, onClick }) {
  const Wrapper = onClick ? "button" : "div";
  return (
    <Wrapper
      aria-label="Neoglot — Ir a Inicio"
      type={onClick ? "button" : undefined}
      onClick={onClick}
      style={{
        width: compact ? "212px" : "318px",
        maxWidth: "84vw",
        minHeight: compact ? "78px" : "112px",
        margin: compact ? "0 auto 4px" : "0 auto 8px",
        position: "relative",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: compact ? "12px 20px" : "16px 28px",
        background: "linear-gradient(135deg, #ffe7bd, #ffd48d)",
        border: "3px solid rgba(255, 255, 255, 0.72)",
        borderRadius: "54% 46% 55% 45% / 48% 56% 44% 52%",
        boxShadow: "0 12px 26px rgba(92, 61, 22, 0.16)",
        overflow: "hidden",
        cursor: onClick ? "pointer" : undefined,
        font: "inherit",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          width: compact ? "70px" : "92px",
          height: compact ? "70px" : "92px",
          left: compact ? "10px" : "18px",
          top: compact ? "-14px" : "-18px",
          borderRadius: "999px",
          background: "#ffeecf",
        }}
      />
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          width: compact ? "88px" : "118px",
          height: compact ? "88px" : "118px",
          right: compact ? "4px" : "10px",
          bottom: compact ? "-30px" : "-38px",
          borderRadius: "999px",
          background: "#ffc978",
          opacity: 0.72,
        }}
      />
      <img
        src={SPANGLISH_LOGO_SRC}
        alt=""
        style={{
          width: "100%",
          height: "auto",
          display: "block",
          position: "relative",
        }}
      />
    </Wrapper>
  );
}

function MiniSpanGlishLogo({ onClick }) {
  const Wrapper = onClick ? "button" : "div";
  return (
    <Wrapper
      aria-label="Neoglot — Ir a Inicio"
      type={onClick ? "button" : undefined}
      onClick={onClick}
      style={{
        width: "116px",
        height: "42px",
        borderRadius: "999px",
        background: "rgba(255, 232, 199, 0.92)",
        border: "1px solid rgba(218, 178, 119, 0.72)",
        boxShadow: "0 8px 18px rgba(92, 61, 22, 0.12)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "5px 10px",
        overflow: "hidden",
        cursor: onClick ? "pointer" : undefined,
        font: "inherit",
      }}
    >
      <img src={SPANGLISH_LOGO_SRC} alt="" style={{ width: "100%", height: "auto", display: "block" }} />
    </Wrapper>
  );
}

function HomeIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none">
      <path d="M4 10.75 12 4l8 6.75" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path
        d="M6.75 10.5v8.25h10.5V10.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// Falls back to the API host, which served these before the object store
// existed, so an environment without NEXT_PUBLIC_MEDIA_BASE_URL keeps working.
function lessonImageSrc(imageUrl) {
  return mediaUrl(imageUrl, LESSON_IMAGE_VERSION, getApiBaseUrl());
}

const OPTION_MEDIA_VARIANTS = {
  "boy.webp": "boy_3x2.webp",
  "family_adults.webp": "family_adults_3x2.webp",
  "family_all_members.webp": "family_all_members_3x2.webp",
  "family_babies.webp": "family_babies_3x2.webp",
  "family_baby.webp": "family_baby_3x2.webp",
  "family_baby_sleeping.webp": "family_baby_sleeping_3x2.webp",
  "family_brother_studying.webp": "family_brother_studying_3x2.webp",
  "family_brothers.webp": "family_brothers_3x2.webp",
  "family_children.webp": "family_children_3x2.webp",
  "family_children_playing.webp": "family_children_playing_3x2.webp",
  "family_children_studying.webp": "family_children_studying_3x2.webp",
  "family_father.webp": "family_father_3x2.webp",
  "family_father_talking.webp": "family_father_talking_3x2.webp",
  "family_father_working.webp": "family_father_working_3x2.webp",
  "family_grandfather.webp": "family_grandfather_3x2.webp",
  "family_grandmother.webp": "family_grandmother_3x2.webp",
  "family_grandparents.webp": "family_grandparents_3x2.webp",
  "family_grandparents_sitting.webp": "family_grandparents_sitting_3x2.webp",
  "family_grandparents_talking.webp": "family_grandparents_talking_3x2.webp",
  "family_mother.webp": "family_mother_3x2.webp",
  "family_mother_cooking.webp": "family_mother_cooking_3x2.webp",
  "family_parents.webp": "family_parents_3x2.webp",
  "family_parents_talking.webp": "family_parents_talking_3x2.webp",
  "family_sisters.webp": "family_sisters_3x2.webp",
  "family_sister_playing.webp": "family_sister_playing_3x2.webp",
  "girl.webp": "girl_3x2.webp",
  "man.webp": "man_3x2.webp",
  "man_is_standing.webp": "man_is_standing_3x2.webp",
  "object_backpack.webp": "object_backpack_3x2.webp",
  "object_bike.webp": "object_bike_3x2.webp",
  "object_book.webp": "object_book_3x2.webp",
  "object_car.webp": "object_car_3x2.webp",
  "place_bridge.webp": "place_bridge_3x2.webp",
  "place_bus.webp": "place_bus_3x2.webp",
  "place_house.webp": "place_house_3x2.webp",
  "place_park.webp": "place_park_3x2.webp",
  "place_street.webp": "place_street_3x2.webp",
  "they_boy_girl.webp": "they_boy_girl_3x2.webp",
  "they_boy_girl_are_eating.webp": "they_boy_girl_are_eating_3x2.webp",
  "they_boy_girl_are_reading.webp": "they_boy_girl_are_reading_3x2.webp",
  "they_boy_girl_are_running.webp": "they_boy_girl_are_running_3x2.webp",
  "they_boy_girl_are_writing.webp": "they_boy_girl_are_writing_3x2.webp",
  "woman.webp": "woman_3x2.webp",
};

const TOP_ALIGNED_OPTION_MEDIA = new Set([
  "boy.webp",
  "family_brothers.webp",
  "family_children.webp",
  "family_grandfather.webp",
  "family_grandmother.webp",
  "family_grandparents.webp",
  "family_mother.webp",
  "family_sisters.webp",
  "girl.webp",
  "man.webp",
  "woman.webp",
]);

function optionMediaFilename(imageUrl) {
  return String(imageUrl || "").split(/[?#]/, 1)[0].split("/").pop() || "";
}

function lessonOptionImageSrc(imageUrl) {
  const filename = optionMediaFilename(imageUrl);
  const variant = OPTION_MEDIA_VARIANTS[filename];
  return variant ? lessonImageSrc(`/lesson-assets/${variant}`) : lessonImageSrc(imageUrl);
}

function optionMediaObjectPosition(imageUrl) {
  return TOP_ALIGNED_OPTION_MEDIA.has(optionMediaFilename(imageUrl)) ? "center top" : "center";
}

function menuImageSrc(name) {
  return lessonImageSrc(`/lesson-assets/${name}`);
}

function getUnitVisual(unitId, summary) {
  if (COURSE_MENU_VISUALS.units[unitId]) return COURSE_MENU_VISUALS.units[unitId];
  if (summary?.thumbnail_image_url) return {
    title: summary.unit_title, description: summary.description || summary.sub_lesson_title,
    images: [summary.thumbnail_image_url.split('/').pop()], accent: '#d9eee8',
  };
  return COURSE_MENU_VISUALS.units["unit-1"];
}

function getLessonVisual(lessonId, unitId, summary) {
  const explicitVisual = COURSE_MENU_VISUALS.lessons[lessonId];
  if (explicitVisual) return explicitVisual;
  const unitVisual = getUnitVisual(unitId, summary);
  return {
    description: unitVisual.description,
    images: unitVisual.images.slice(0, 2),
  };
}

function getSubLessonVisual(lessonId, unitId, summary) {
  const explicitVisual = COURSE_MENU_VISUALS.subLessons[lessonId];
  if (explicitVisual) return explicitVisual;
  const unitVisual = getUnitVisual(unitId, summary);
  return {
    description: "Practica esta parte de la ruta con imagenes, escucha y produccion oral.",
    image: unitVisual.images[0],
    accent: unitVisual.accent,
  };
}

function isSecureRecordingContext() {
  if (typeof window === "undefined") {
    return false;
  }

  return window.isSecureContext || ["localhost", "127.0.0.1"].includes(window.location.hostname);
}

const PRAISE_PHRASES = [
  "Great",
  "Awesome",
  "Yay",
  "Good job",
  "Keep it up",
  "Nice job",
  "Excellent",
];

const FEEDBACK_AUDIO_PHRASES = [...PRAISE_PHRASES, "Try again"];

const ING_PRONUNCIATION_PARTS = {
  drinking: ["drink", "ing"],
  eating: ["eat", "ing"],
  reading: ["read", "ing"],
  running: ["run", "ning"],
  sitting: ["sit", "ting"],
  sleeping: ["sleep", "ing"],
  standing: ["stand", "ing"],
  swimming: ["swim", "ming"],
  walking: ["walk", "ing"],
  writing: ["writ", "ing"],
};

function buildPronunciationSpeechParts(text, { splitIngWords = false, pauseMs = 280, partPauseMs = 130 } = {}) {
  const words = String(text || "").match(/[A-Za-z']+/g) || [];

  return words.flatMap((word) => {
    const ingParts = splitIngWords ? ING_PRONUNCIATION_PARTS[word.toLowerCase()] : null;
    if (!ingParts) {
      return [{ text: word, word, pauseAfterMs: pauseMs }];
    }

    return ingParts.map((part, index) => ({
      text: part,
      word,
      pauseAfterMs: index === ingParts.length - 1 ? pauseMs : partPauseMs,
    }));
  });
}

function wordAtSpeechBoundary(text, charIndex) {
  const source = String(text || "");
  const matches = [...source.matchAll(/[A-Za-z']+/g)];
  const match = matches.find((item) => {
    const start = item.index ?? 0;
    const end = start + item[0].length;
    return charIndex >= start && charIndex < end;
  });

  return match?.[0] || "";
}

const ONBOARDING_STEPS = [
  {
    id: "level",
    title: "Cuanto ingles sabes en este momento?",
    options: [
      {
        id: "zero",
        label: "Estoy empezando desde cero",
        hint: "Iremos paso a paso con frases muy simples.",
      },
      {
        id: "some",
        label: "Se algunas palabras y frases",
        hint: "Partiremos de lo basico, pero avanzaremos un poco mas rapido.",
      },
      {
        id: "simple",
        label: "Puedo entender ingles sencillo",
        hint: "Podremos combinar mas ideas desde el inicio.",
      },
    ],
  },
  {
    id: "immediateGoal",
    title: "Que te gustaria lograr primero con tu ingles?",
    options: [
      {
        id: "basic",
        label: "Empezar a entender y usar frases basicas",
        hint: "Nos enfocaremos en una base clara y util.",
      },
      {
        id: "confidence",
        label: "Hablar con mas confianza",
        hint: "Buscaremos que te sientas comodo usando el idioma.",
      },
      {
        id: "work",
        label: "Mejorar para el trabajo",
        hint: "Luego iremos llevando el ingles hacia situaciones laborales.",
      },
      {
        id: "school",
        label: "Mejorar para la escuela o mis estudios",
        hint: "Mas adelante podremos explicar mejor la estructura y la gramatica.",
      },
      {
        id: "living",
        label: "Prepararme para vivir en un entorno en ingles",
        hint: "Te guiaremos hacia situaciones reales del dia a dia.",
      },
      {
        id: "unsure",
        label: "Todavia no estoy seguro(a)",
        hint: "Empezaremos por una ruta general y clara.",
      },
    ],
  },
  {
    id: "learningMode",
    title: "Como te gustaria aprender?",
    options: [
      {
        id: "natural_only",
        label: "De forma natural, sin muchas explicaciones",
        hint: "Ver, escuchar y repetir primero.",
      },
      {
        id: "natural_guided",
        label: "De forma natural, con ayuda cuando la necesite",
        hint: "Inmersion primero, con apoyo cuando haga falta.",
      },
      {
        id: "natural_explanations",
        label: "De forma natural, pero tambien con explicaciones",
        hint: "Primero usar el idioma y despues entender mejor la estructura.",
      },
    ],
  },
  {
    id: "confidence",
    title: "Como te sientes normalmente al aprender ingles?",
    options: [
      {
        id: "nervous",
        label: "Me pongo nervioso(a) facilmente",
        hint: "Haremos la experiencia mas tranquila y guiada.",
      },
      {
        id: "trying",
        label: "Puedo intentar aunque me equivoque",
        hint: "Seguiremos un ritmo equilibrado.",
      },
      {
        id: "comfortable",
        label: "Me siento comodo(a) probando y aprendiendo",
        hint: "Podremos avanzar con un poco mas de libertad.",
      },
    ],
  },
  {
    id: "sessionLength",
    title: "Cuanto tiempo quieres estudiar por sesion?",
    options: [
      {
        id: "short",
        label: "Unos 5 minutos",
        hint: "Te recomendaremos avances cortos y constantes.",
      },
      {
        id: "medium",
        label: "Entre 10 y 15 minutos",
        hint: "Tendras un ritmo equilibrado para practicar.",
      },
      {
        id: "long",
        label: "20 minutos o mas",
        hint: "Podremos trabajar lecciones mas amplias en cada sesion.",
      },
    ],
  },
  {
    id: "challenge",
    title: "Que sientes que mas te cuesta en este momento?",
    multiSelect: true,
    helperText: "Puedes elegir una o varias opciones.",
    options: [
      {
        id: "pronunciation",
        label: "Pronunciar algunos sonidos",
        hint: "Mas adelante te daremos apoyo especial para sonidos dificiles.",
      },
      {
        id: "listening",
        label: "Entender lo que escucho",
        hint: "Pondremos atencion en comprension y repeticion clara.",
      },
      {
        id: "memory",
        label: "Recordar palabras",
        hint: "Reforzaremos con repeticion y asociaciones visuales.",
      },
      {
        id: "sentences",
        label: "Formar oraciones completas",
        hint: "Trabajaremos frases utiles desde temprano.",
      },
      {
        id: "everything",
        label: "Me cuesta un poco de todo",
        hint: "Empezaremos con una ruta mas guiada y amplia.",
      },
      {
        id: "unsure",
        label: "Todavia no estoy seguro(a)",
        hint: "Te guiaremos y descubriremos eso contigo.",
      },
    ],
  },
];

function useSpeech() {
  const [voices, setVoices] = useState([]);
  const speechSequenceRef = useRef(0);
  const audioRef = useRef(null);
  const courseAudioContextRef = useRef(null);
  const courseAudioSourceRef = useRef(null);
  const decodedCourseAudioRef = useRef(new Map());
  const speechTimersRef = useRef([]);
  const audioProgressFrameRef = useRef(null);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return undefined;
    }

    const loadVoices = () => {
      setVoices(window.speechSynthesis.getVoices());
    };

    loadVoices();
    window.speechSynthesis.addEventListener("voiceschanged", loadVoices);

    return () => window.speechSynthesis.removeEventListener("voiceschanged", loadVoices);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") {
      return undefined;
    }

    const unlockCourseAudio = () => {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) {
        return;
      }

      if (!courseAudioContextRef.current) {
        courseAudioContextRef.current = new AudioContextClass();
      }

      if (courseAudioContextRef.current.state === "suspended") {
        courseAudioContextRef.current.resume().catch(() => {});
      }
    };

    window.addEventListener("pointerdown", unlockCourseAudio, { passive: true });
    window.addEventListener("touchstart", unlockCourseAudio, { passive: true });

    return () => {
      window.removeEventListener("pointerdown", unlockCourseAudio);
      window.removeEventListener("touchstart", unlockCourseAudio);
      if (courseAudioSourceRef.current) {
        try {
          courseAudioSourceRef.current.stop();
        } catch (error) {
          // The source may already be stopped.
        }
        try {
          courseAudioSourceRef.current.disconnect();
        } catch (error) {
          // The source may already be disconnected.
        }
        courseAudioSourceRef.current = null;
      }
      if (courseAudioContextRef.current) {
        courseAudioContextRef.current.close().catch(() => {});
        courseAudioContextRef.current = null;
      }
      decodedCourseAudioRef.current.clear();
    };
  }, []);

  const chooseVoice = useCallback(
    (mode) => {
      const englishVoices = voices.filter((item) => item.lang?.toLowerCase().startsWith("en"));
      const scoredVoices = englishVoices
        .map((voice) => {
          const name = voice.name.toLowerCase();
          const lang = voice.lang.toLowerCase();
          let score = 0;

          if (lang === "en-us") score += 30;
          if (name.includes("natural") || name.includes("neural") || name.includes("online")) score += 35;
          if (name.includes("google")) score += 20;
          if (["aria", "jenny", "ava", "emma", "sonia", "libby", "brian", "guy"].some((item) => name.includes(item))) score += 18;
          if (voice.localService) score += 4;
          if (name.includes("desktop") || name.includes("david") || name.includes("zira")) score -= 12;

          return { voice, score };
        })
        .sort((left, right) => right.score - left.score);

      if (mode === "feedback" && scoredVoices[1]) {
        return scoredVoices[1].voice;
      }

      return scoredVoices[0]?.voice || englishVoices[0] || voices[0];
    },
    [voices]
  );

  const clearSpeechTimers = useCallback(() => {
    speechTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
    speechTimersRef.current = [];
  }, []);

  const scheduleSpeechTimer = useCallback((callback, delayMs) => {
    const timerId = window.setTimeout(callback, delayMs);
    speechTimersRef.current.push(timerId);
    return timerId;
  }, []);

  const stopAudioPlayback = useCallback(() => {
    if (audioProgressFrameRef.current) {
      window.cancelAnimationFrame(audioProgressFrameRef.current);
      audioProgressFrameRef.current = null;
    }
    if (courseAudioSourceRef.current) {
      try {
        courseAudioSourceRef.current.stop();
      } catch (error) {
        // The source may already be stopped.
      }
      try {
        courseAudioSourceRef.current.disconnect();
      } catch (error) {
        // The source may already be disconnected.
      }
      courseAudioSourceRef.current = null;
    }
    if (audioRef.current) {
      const objectUrl = audioRef.current.__objectUrl;
      audioRef.current.pause();
      audioRef.current.src = "";
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
      audioRef.current = null;
    }
  }, []);

  const getCourseAudioContext = useCallback(async () => {
    if (typeof window === "undefined") {
      throw new Error("Audio playback is not available.");
    }

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      throw new Error("Web Audio is not available.");
    }

    if (!courseAudioContextRef.current) {
      courseAudioContextRef.current = new AudioContextClass();
    }

    if (courseAudioContextRef.current.state === "suspended") {
      await courseAudioContextRef.current.resume();
    }

    return courseAudioContextRef.current;
  }, []);

  const decodeCourseAudio = useCallback(async (url, context) => {
    const cachedAudio = decodedCourseAudioRef.current.get(url);
    if (cachedAudio) {
      return cachedAudio;
    }

    const response = await fetch(url, { cache: "force-cache" });
    if (!response.ok) {
      throw new Error(`Could not fetch course audio: ${response.status}`);
    }
    const arrayBuffer = await response.arrayBuffer();
    const audioBuffer = await context.decodeAudioData(arrayBuffer.slice(0));
    decodedCourseAudioRef.current.set(url, audioBuffer);
    return audioBuffer;
  }, []);

  const speakWithBrowserVoice = useCallback((text, options = {}, sequenceId = null) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return 0;
    }

    window.speechSynthesis.cancel();

    const voice = chooseVoice(options.voiceMode);
    const makeUtterance = (spokenText) => {
      const utterance = new SpeechSynthesisUtterance(spokenText);
      utterance.lang = options.lang || "en-US";
      utterance.rate = options.rate ?? (options.voiceMode === "feedback" ? 0.78 : 0.68);
      utterance.pitch = options.pitch ?? 1.03;
      utterance.volume = options.volume ?? 1;

      if (voice) {
        utterance.voice = voice;
      }

      return utterance;
    };

    if (options.wordByWord) {
      const pauseMs = options.wordPauseMs ?? 280;
      const partPauseMs = options.wordPartPauseMs ?? 130;
      const speechParts = buildPronunciationSpeechParts(text, {
        splitIngWords: options.splitIngWords,
        pauseMs,
        partPauseMs,
      });
      let partIndex = 0;

      const speakNextWord = () => {
        if (sequenceId && speechSequenceRef.current !== sequenceId) {
          return;
        }

        if (partIndex >= speechParts.length) {
          if (options.repeatFullAfter) {
            const fullUtterance = makeUtterance(text);
            fullUtterance.rate = options.repeatFullRate ?? 0.72;
            fullUtterance.pitch = options.repeatFullPitch ?? fullUtterance.pitch;
            if (typeof options.onRepeatStart === "function") {
              options.onRepeatStart();
            }
            if (typeof options.onRepeatPartStart === "function") {
              fullUtterance.onboundary = (event) => {
                const word = wordAtSpeechBoundary(text, event.charIndex);
                if (word) {
                  options.onRepeatPartStart({ text: word, word });
                }
              };
            }
            fullUtterance.onend = () => {
              if (speechSequenceRef.current === sequenceId && typeof options.onEnd === "function") {
                options.onEnd();
              }
            };
            window.setTimeout(() => {
              if (!sequenceId || speechSequenceRef.current === sequenceId) {
                if (typeof options.onRepeatPartStart === "function") {
                  const repeatWords = String(text || "").match(/[A-Za-z']+/g) || [];
                  const repeatRate = options.repeatFullRate ?? 0.72;
                  let repeatElapsedMs = 0;
                  repeatWords.forEach((word) => {
                    const scheduledAt = repeatElapsedMs;
                    window.setTimeout(() => {
                      if (!sequenceId || speechSequenceRef.current === sequenceId) {
                        options.onRepeatPartStart({ text: word, word });
                      }
                    }, scheduledAt);
                    repeatElapsedMs += Math.max(260, word.length * (95 / repeatRate));
                  });
                }
                window.speechSynthesis.speak(fullUtterance);
              }
            }, options.repeatFullPauseMs ?? 350);
          } else if (typeof options.onEnd === "function") {
            options.onEnd();
          }
          return;
        }

        const currentPart = speechParts[partIndex];
        const utterance = makeUtterance(currentPart.text);
        partIndex += 1;
        if (typeof options.onPartStart === "function") {
          options.onPartStart(currentPart);
        }
        utterance.onend = () => {
          window.setTimeout(speakNextWord, currentPart.pauseAfterMs);
        };
        window.speechSynthesis.speak(utterance);
      };

      speakNextWord();
      const characterMs = (options.rate ?? 0.62) < 0.6 ? 260 : 230;
      return Math.max(
        1200,
        speechParts.reduce((total, part) => total + part.text.length * characterMs + part.pauseAfterMs, 0) +
          (options.repeatFullAfter ? String(text || "").length * 120 + (options.repeatFullPauseMs ?? 350) : 0)
      );
    }

    const utterance = makeUtterance(text);
    if (typeof options.onEnd === "function") {
      utterance.onend = () => {
        if (!sequenceId || speechSequenceRef.current === sequenceId) {
          options.onEnd();
        }
      };
    }

    window.speechSynthesis.speak(utterance);
    return Math.max(900, text.length * 120);
  }, [chooseVoice]);

  const schedulePartHighlights = useCallback((parts, callback, sequenceId, speedFactor = 1) => {
    if (typeof callback !== "function") {
      return 0;
    }

    let elapsedMs = 0;
    parts.forEach((part) => {
      const scheduledAt = elapsedMs;
      scheduleSpeechTimer(() => {
        if (speechSequenceRef.current === sequenceId) {
          callback(part);
        }
      }, scheduledAt);
      elapsedMs += Math.max(260, part.text.length * 150 * speedFactor) + part.pauseAfterMs;
    });
    return elapsedMs;
  }, [scheduleSpeechTimer]);

  const playAudioUrl = useCallback((url, sequenceId, options = {}) => {
    return new Promise((resolve, reject) => {
      if (typeof window === "undefined") {
        reject(new Error("Audio playback is not available."));
        return;
      }

      const playWithHtmlAudio = () => {
        let objectUrl = null;
        let settled = false;
        let started = false;
        let readyTimerId = null;
        const loadStartedAt = window.performance.now();
        let bufferedAt = null;
        let playbackStartedAt = null;
        let waitingEvents = 0;

        const cleanup = () => {
          if (readyTimerId) {
            window.clearTimeout(readyTimerId);
            readyTimerId = null;
          }
          if (audioProgressFrameRef.current) {
            window.cancelAnimationFrame(audioProgressFrameRef.current);
            audioProgressFrameRef.current = null;
          }
        };

        const updatePlaybackProgress = () => {
          if (speechSequenceRef.current !== sequenceId || audio.paused || audio.ended) {
            return;
          }
          if (typeof options.onProgress === "function") {
            options.onProgress({
              currentTime: audio.currentTime || 0,
              duration: Number.isFinite(audio.duration) ? audio.duration : 0,
            });
          }
          audioProgressFrameRef.current = window.requestAnimationFrame(updatePlaybackProgress);
        };

        const finish = () => {
          if (objectUrl) {
            URL.revokeObjectURL(objectUrl);
            objectUrl = null;
            audio.__objectUrl = null;
          }
        };

        const audio = new Audio();
        audio.preload = "auto";
        audio.playsInline = true;
        audioRef.current = audio;
        audio.onended = () => {
          cleanup();
          finish();
          if (options.diagnosticsLabel) {
            console.info("Course audio timing", {
              label: options.diagnosticsLabel,
              buffered_ms: bufferedAt ? Math.round(bufferedAt - loadStartedAt) : null,
              playback_ms: playbackStartedAt ? Math.round(window.performance.now() - playbackStartedAt) : null,
              waiting_events: waitingEvents,
            });
          }
          if (speechSequenceRef.current === sequenceId && !settled) {
            settled = true;
            resolve();
          }
        };
        audio.onerror = () => {
          cleanup();
          finish();
          if (!settled) {
            settled = true;
            reject(new Error("Could not play course audio."));
          }
        };
        audio.onwaiting = () => {
          waitingEvents += 1;
        };

        const startPlayback = () => {
          if (started || speechSequenceRef.current !== sequenceId) {
            return;
          }
          started = true;
          cleanup();
          try {
            audio.currentTime = 0;
          } catch (error) {
            // Some mobile browsers disallow setting currentTime until metadata is fully ready.
          }
          audio.play()
            .then(() => {
              playbackStartedAt = window.performance.now();
              if (speechSequenceRef.current === sequenceId && typeof options.onStarted === "function") {
                options.onStarted();
              }
              if (speechSequenceRef.current === sequenceId && typeof options.onProgress === "function") {
                updatePlaybackProgress();
              }
            })
            .catch((error) => {
              finish();
              if (!settled) {
                settled = true;
                reject(error);
              }
            });
        };

        audio.addEventListener("canplaythrough", startPlayback, { once: true });
        audio.addEventListener("canplay", startPlayback, { once: true });

        if (options.directUrl) {
          audio.src = url;
          audio.load();
          startPlayback();
          return;
        }

        (async () => {
          try {
            const response = await fetch(url, { cache: "force-cache" });
            if (!response.ok) {
              throw new Error(`Could not fetch course audio: ${response.status}`);
            }
            const blob = await response.blob();
            bufferedAt = window.performance.now();
            if (speechSequenceRef.current !== sequenceId) {
              return;
            }
            objectUrl = URL.createObjectURL(blob);
            audio.__objectUrl = objectUrl;
            audio.src = objectUrl;
          } catch (error) {
            if (speechSequenceRef.current !== sequenceId) {
              return;
            }
            audio.src = url;
          }
          audio.load();
          if (audio.readyState >= 3) {
            startPlayback();
          } else {
            readyTimerId = window.setTimeout(startPlayback, 1800);
          }
        })();
      };

      if (options.directUrl || options.htmlAudio) {
        playWithHtmlAudio();
        return;
      }

      (async () => {
        let settled = false;
        try {
          const context = await getCourseAudioContext();
          const audioBuffer = await decodeCourseAudio(url, context);
          if (speechSequenceRef.current !== sequenceId) {
            return;
          }

          if (courseAudioSourceRef.current) {
            try {
              courseAudioSourceRef.current.stop();
            } catch (error) {
              // The source may already be stopped.
            }
            try {
              courseAudioSourceRef.current.disconnect();
            } catch (error) {
              // The source may already be disconnected.
            }
            courseAudioSourceRef.current = null;
          }

          const source = context.createBufferSource();
          source.buffer = audioBuffer;
          source.connect(context.destination);
          courseAudioSourceRef.current = source;
          source.onended = () => {
            if (courseAudioSourceRef.current === source) {
              courseAudioSourceRef.current = null;
            }
            try {
              source.disconnect();
            } catch (error) {
              // The source may already be disconnected.
            }
            if (speechSequenceRef.current === sequenceId && !settled) {
              settled = true;
              resolve();
            }
          };
          source.start(0);
          if (typeof options.onStarted === "function") {
            options.onStarted();
          }
        } catch (error) {
          console.info("Web Audio playback unavailable, falling back to HTML audio", error);
          if (speechSequenceRef.current === sequenceId) {
            playWithHtmlAudio();
          }
        }
      })();
    });
  }, [decodeCourseAudio, getCourseAudioContext]);

  const speakText = useCallback((text, options = {}) => {
    if (typeof window === "undefined") {
      options.onPlaybackError?.();
      return 0;
    }

    const isCompletionPrompt = hasVisualAudioPlaceholder(text);
    if (!isCompletionPrompt) {
      text = sanitizeCourseAudioText(text);
    }
    if (!text) {
      options.onPlaybackError?.();
      return 0;
    }

    speechSequenceRef.current += 1;
    const sequenceId = speechSequenceRef.current;
    clearSpeechTimers();
    stopAudioPlayback();
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    const useFallback = () => {
      if (options.audioAssetId) {
        // Approved card audio is fail-closed. Never substitute a different
        // browser voice for a missing or rejected persistent clip.
        options.onPlaybackError?.();
        if (typeof options.onEnd === "function") options.onEnd();
        return 0;
      }
      if (isCompletionPrompt) {
        // Browser voices must never receive a visual placeholder or an
        // unfinished phrase. A provider/alignment failure is safely silent.
        if (typeof options.onEnd === "function") options.onEnd();
        return 0;
      }
      return speakWithBrowserVoice(text, options, sequenceId);
    };

    if (options.disableCourseAudio) {
      return useFallback();
    }

    if (isCompletionPrompt && options.wordByWord) {
      return useFallback();
    }

    const lang = options.lang || "en-US";

    if (options.wordByWord) {
      const pauseMs = options.wordPauseMs ?? 280;
      const partPauseMs = options.wordPartPauseMs ?? 130;
      const speechParts = buildPronunciationSpeechParts(text, {
        splitIngWords: options.splitIngWords,
        pauseMs,
        partPauseMs,
      });
      const repeatWords = (String(text || "").match(/[A-Za-z']+/g) || []).map((word) => ({
        text: word,
        word,
        pauseAfterMs: Math.max(220, word.length * 55),
      }));
      const shouldRepeatFull = Boolean(options.repeatFullAfter);
      const slowPartWeights = speechParts.map(
        (part) =>
          Math.max(260, part.text.length * 150 * (options.rate && options.rate < 0.6 ? 1.2 : 1)) +
          part.pauseAfterMs
      );
      const slowPartTotal = slowPartWeights.reduce((total, value) => total + value, 0);
      let highlightedSlowPartIndex = -1;

      const highlightFromAudioClock = ({ currentTime, duration }) => {
        if (!duration || typeof options.onPartStart !== "function") {
          return;
        }
        const timelinePosition = Math.min(1, currentTime / duration) * slowPartTotal;
        let elapsed = 0;
        let partIndex = speechParts.length - 1;
        for (let index = 0; index < slowPartWeights.length; index += 1) {
          elapsed += slowPartWeights[index];
          if (timelinePosition < elapsed) {
            partIndex = index;
            break;
          }
        }
        if (partIndex !== highlightedSlowPartIndex) {
          highlightedSlowPartIndex = partIndex;
          options.onPartStart(speechParts[partIndex]);
        }
      };

      const slowHighlightMs = speechParts.reduce(
        (total, part) =>
          total +
          Math.max(260, part.text.length * 150 * (options.rate && options.rate < 0.6 ? 1.2 : 1)) +
          part.pauseAfterMs,
        0
      );
      const estimatedRepeatMs = shouldRepeatFull
        ? Math.max(1000, repeatWords.reduce((total, part) => total + part.text.length * 95 + part.pauseAfterMs, 0))
        : 0;
      const slowUrl = getCourseAudioUrl({
        assetId: options.audioAssetId,
        text,
        mode: "pronunciation_slow",
        lang,
        variant: options.splitIngWords ? "split-ing" : "default",
      });

      (async () => {
        try {
          await playAudioUrl(slowUrl, sequenceId, {
            directUrl: options.directCourseAudio,
            htmlAudio: options.bufferedCourseAudio,
            diagnosticsLabel: options.bufferedCourseAudio ? "pronunciation-model" : undefined,
            onProgress: options.bufferedCourseAudio ? highlightFromAudioClock : undefined,
            onStarted: () => {
              if (!options.bufferedCourseAudio) {
                schedulePartHighlights(
                  speechParts,
                  options.onPartStart,
                  sequenceId,
                  options.rate && options.rate < 0.6 ? 1.2 : 1
                );
              }
            },
          });
          if (speechSequenceRef.current !== sequenceId) {
            return;
          }
          clearSpeechTimers();
          if (shouldRepeatFull) {
            const repeatUrl = getCourseAudioUrl({
              assetId: options.audioAssetId,
              text,
              mode: "pronunciation_repeat",
              lang,
              variant: "medium-slow",
            });
            if (typeof options.onRepeatStart === "function") {
              options.onRepeatStart();
            }
            await new Promise((resolve) => scheduleSpeechTimer(resolve, options.repeatFullPauseMs ?? 350));
            if (speechSequenceRef.current !== sequenceId) {
              return;
            }
            await playAudioUrl(repeatUrl, sequenceId, {
              directUrl: options.directCourseAudio,
              onStarted: () => schedulePartHighlights(repeatWords, options.onRepeatPartStart, sequenceId, 0.75),
            });
          }
          if (speechSequenceRef.current === sequenceId && typeof options.onEnd === "function") {
            options.onEnd();
          }
        } catch (error) {
          console.info("Course audio unavailable, falling back to browser speech", error);
          clearSpeechTimers();
          if (speechSequenceRef.current === sequenceId) {
            if (options.audioAssetId) {
              if (typeof options.onEnd === "function") options.onEnd();
            } else {
              speakWithBrowserVoice(text, options, sequenceId);
            }
          }
        }
      })();

      return Math.max(2600, slowHighlightMs + estimatedRepeatMs + (shouldRepeatFull ? options.repeatFullPauseMs ?? 350 : 0));
    }

    let url;
    try {
      url = getCourseAudioUrl({
        assetId: options.audioAssetId,
        text,
        fullText: options.completionFullText,
        blankText: options.completionBlankText,
        mode: options.voiceMode === "feedback" ? "feedback" : "prompt",
        lang,
        variant: options.voiceMode || "default",
      });
    } catch (error) {
      console.info("Completion prompt audio contract rejected", error);
      return useFallback();
    }

    playAudioUrl(url, sequenceId)
      .then(() => {
        if (speechSequenceRef.current === sequenceId) options.onAudioCompleted?.();
        if (speechSequenceRef.current === sequenceId && typeof options.onEnd === "function") {
          options.onEnd();
        }
      })
      .catch((error) => {
        console.info("Course audio unavailable, falling back to browser speech", error);
        if (speechSequenceRef.current === sequenceId) {
          useFallback();
        }
      });

    const audibleLength = String(text)
      .replace(/_+|\.{3}|…|\{\s*blank\s*\}|\[\s*(?:blank|pause)\s*\]/gi, "")
      .length;
    return Math.max(900, audibleLength * 120 + (isCompletionPrompt ? 550 : 0));
  }, [
    clearSpeechTimers,
    playAudioUrl,
    schedulePartHighlights,
    scheduleSpeechTimer,
    speakWithBrowserVoice,
    stopAudioPlayback,
  ]);

  const stopSpeech = useCallback(() => {
    speechSequenceRef.current += 1;
    clearSpeechTimers();
    stopAudioPlayback();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, [clearSpeechTimers, stopAudioPlayback]);

  return useMemo(
    () => ({ speakText, stopSpeech }),
    [speakText, stopSpeech]
  );
}

function useViewportSize() {
  const [viewport, setViewport] = useState({ width: 1280, height: 800 });

  useEffect(() => {
    const updateSize = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    updateSize();
    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, []);

  return viewport;
}

// Spend the space left by the actual header, choices, feedback and footer on
// the full pictures. A narrow phone may need smaller pictures after text wraps.
function writtenRecognitionMediaHeight(viewportHeight, contentHeight, pagePadding, mediaHeights, mediaWidths) {
  if (!mediaHeights.length) return null;
  const usedHeight = contentHeight + pagePadding - mediaHeights.reduce((sum, height) => sum + height, 0);
  const remainingPerImage = (viewportHeight - usedHeight - 2) / mediaHeights.length;
  const naturalHeight = Math.min(...mediaWidths.map(width => width * 2 / 3));
  return Math.max(100, Math.floor(Math.min(naturalHeight, remainingPerImage)));
}

function getOption(stepId, optionId) {
  const step = ONBOARDING_STEPS.find((item) => item.id === stepId);
  return step?.options.find((option) => option.id === optionId) || null;
}

function getOptionLabel(stepId, optionId) {
  return getOption(stepId, optionId)?.label || "";
}

function getStoredValueAsList(value) {
  if (Array.isArray(value)) {
    return value;
  }

  return value ? [value] : [];
}

function getOptionLabels(stepId, optionIds) {
  return getStoredValueAsList(optionIds)
    .map((optionId) => getOptionLabel(stepId, optionId))
    .filter(Boolean);
}

function getRecommendation(profile) {
  if (!profile) {
    return "";
  }

  if (profile.immediateGoal === "school") {
    return "Empezaremos de forma natural y mas adelante podremos sumar explicaciones de estructura y gramatica para tus estudios.";
  }

  if (profile.immediateGoal === "basic") {
    return "Empezaremos con frases sencillas, imagenes claras y mucha repeticion para darte una base util.";
  }

  if (profile.immediateGoal === "confidence") {
    return "Nos enfocaremos en que te sientas mas seguro(a) usando frases cortas y claras desde el inicio.";
  }

  if (profile.immediateGoal === "work") {
    return "Construiremos primero una base clara y despues iremos llevando tu ingles hacia situaciones de trabajo.";
  }

  if (profile.immediateGoal === "living") {
    return "Te guiaremos poco a poco hacia el ingles que sirve para moverte en situaciones reales.";
  }

  return "Te daremos una base clara y natural para que descubras tu mejor camino con el ingles.";
}

function getProfileBullets(profile) {
  if (!profile) {
    return [];
  }

  const bullets = [
    `Nivel actual: ${getOptionLabel("level", profile.level)}`,
    `Objetivo inmediato: ${getOptionLabel("immediateGoal", profile.immediateGoal)}`,
    `Forma de aprender: ${getOptionLabel("learningMode", profile.learningMode)}`,
    `Tiempo por sesion: ${getOptionLabel("sessionLength", profile.sessionLength)}`,
  ];

  const challengeLabels = getOptionLabels("challenge", profile.challenge);
  if (challengeLabels.length > 0) {
    bullets.push(`Lo que mas te cuesta: ${challengeLabels.join(", ")}`);
  }

  return bullets;
}

const helpStorage = {
  async getItem(key) { return window.localStorage.getItem(key); },
  async setItem(key, value) { window.localStorage.setItem(key, value); },
};

const WRONG_FEEDBACK = "Cuando te equivocas, también aprendes.";

function orderedCorrectOptionIds(card) {
  return card?.correct_option_ids?.length
    ? card.correct_option_ids
    : card?.correct_option_id
      ? [card.correct_option_id]
      : [];
}

function optionLabelsForIds(card, optionIds) {
  return optionIds.flatMap((optionId) => {
    const label = card?.options?.find((option) => option.id === optionId)?.label?.trim();
    return label ? [label] : [];
  });
}

function fillCompletionPrompt(prompt, labels) {
  let labelIndex = 0;
  return String(prompt || "").replace(/_{2,}/g, (blank) => labels[labelIndex++] || blank);
}

function summarizePronunciationScore(result) {
  const textScore = result?.text_score;
  const wordScores = textScore?.word_score_list || [];
  const azureScores = textScore?.azure_scores || {};
  const pronunciation =
    textScore?.quality_score ??
    null;
  const weakestWord = wordScores
    .filter((word) => typeof word.quality_score === "number")
    .sort((left, right) => left.quality_score - right.quality_score)[0];
  const weakestSyllable = weakestWord
    ? (weakestWord.syllable_score_list || [])
        .filter((syllable) => typeof syllable.quality_score === "number")
        .sort((left, right) => left.quality_score - right.quality_score)[0]
    : null;
  const weakestPhone = weakestWord
    ? (weakestWord.phone_score_list || [])
        .filter((phone) => typeof phone.quality_score === "number")
        .sort((left, right) => left.quality_score - right.quality_score)[0]
    : null;

  return {
    pronunciation,
    accuracy: azureScores.accuracy ?? pronunciation,
    fluency: azureScores.fluency ?? null,
    completeness: azureScores.completeness ?? null,
    wordScores,
    weakestWord,
    weakestSyllable,
    weakestPhone,
  };
}

function normalizeAzureStreamingResult(payload, recognizedText, elapsedMs) {
  const best = (payload?.NBest || [])[0] || {};
  const assessment = best.PronunciationAssessment || best;
  const wordScores = (best.Words || []).map((word) => {
    const wordAssessment = word.PronunciationAssessment || word;
    return {
      word: word.Word,
      quality_score: wordAssessment.AccuracyScore,
      error_type: wordAssessment.ErrorType,
      syllable_score_list: (word.Syllables || []).map((syllable) => ({
        letters: syllable.Grapheme || syllable.Syllable,
        quality_score: (syllable.PronunciationAssessment || syllable).AccuracyScore,
      })),
      phone_score_list: (word.Phonemes || []).map((phone) => ({
        phone: phone.Phoneme,
        quality_score: (phone.PronunciationAssessment || phone).AccuracyScore,
      })),
    };
  });
  const syllableScores = wordScores
    .flatMap((word) => word.syllable_score_list || [])
    .map((syllable) => syllable.quality_score)
    .filter((score) => typeof score === "number");
  const syllableAccuracy = syllableScores.length
    ? syllableScores.reduce((total, score) => total + score, 0) / syllableScores.length
    : null;
  const soundAccuracy = Math.max(
    assessment.AccuracyScore ?? 0,
    syllableAccuracy ?? 0
  );

  return {
    provider: "azure-streaming",
    recognized_text: recognizedText || payload?.DisplayText || best.Display,
    text_score: {
      // PronScore includes fluency; sound accuracy must remain independent so
      // deliberately segmented beginner speech is not labeled incorrect.
      quality_score: soundAccuracy,
      word_score_list: wordScores,
      azure_scores: {
        accuracy: assessment.AccuracyScore,
        fluency: assessment.FluencyScore,
        completeness: assessment.CompletenessScore,
        prosody: assessment.ProsodyScore,
      },
    },
    _client_timing: {
      total_ms: Math.round(elapsedMs),
      transport: "azure-browser-streaming",
    },
  };
}

function promptParts(prompt) {
  return prompt.match(/[A-Za-z]+|[^A-Za-z]+/g) || [prompt];
}

function lessonLocationLabel(lesson) {
  // The number after "unit-": a course prefix such as a2-, a1plus- or de-a1- has digits of its own.
  const unitNumber = lesson?.unit_id?.match(/unit-(\d+)/)?.[1]
    || lesson?.unit_title?.match(/Unit\s+(\d+)/i)?.[1]
    || "1";
  const lessonNumber = lesson?.sub_lesson_id
    || lesson?.title?.match(/^(\d+(?:\.\d+)?)/)?.[1]
    || lesson?.id?.match(/lesson-(\d+)/)?.[1]
    || "1";
  return `UNIT ${unitNumber} | LESSON ${lessonNumber}`;
}

// No fallback base: these were served from this origin's /public, so an unset
// media base leaves the request root-relative exactly as before.
function lessonVideoSrc(name) {
  return mediaUrl(`/lesson-assets/${name}`, LESSON_VIDEO_VERSION);
}

const LESSON_ACTION_VIDEOS = {
  "boy_is_eating": "boy-eating-scene-v2.mp4",
  "boy_is_reading": "boy-reading-scene-v2.mp4",
  "boy_is_running": "boy-running-scene-v2.mp4",
  "boy_is_swimming": "boy-swimming-scene-v2.mp4",
  "boy_is_walking": "boy-walking-scene-v2.mp4",
  "family_brother_studying": "brother-studying-scene-full-bleed-v1.mp4",
  "family_baby_sleeping": "baby-sleeping-scene-full-bleed-v1.mp4",
  "family_adults_playing": "adults-playing-scene-v2.mp4",
  "family_children_playing": "children-playing-scene-full-bleed-v1.mp4",
  "family_children_studying": "children-studying-scene-photo-v3.mp4",
  "family_father_working": "father-working-scene-photo-v3.mp4",
  "family_mother_cooking": "mother-cooking-scene-full-bleed-v1.mp4",
  "family_parents_talking": "parents-talking-scene-full-bleed-wide-v1.mp4",
  "girl_is_sleeping": "girl-sleeping-scene-photo-v3.mp4",
  "girl_is_walking": "girl-walking-scene-full-bleed-v1.mp4",
  "girl_is_writing": "girl-writing-scene-photo-v3.mp4",
  "man_is_swimming": "man-swimming-scene-v2.mp4",
  "man_is_walking": "man-walking-scene-v2.mp4",
  "they_boy_girl_are_running": "boy-girl-running-scene-photo-v3.mp4",
};

const TWO_CARD_ACTION_VIDEOS = {
  "family_brother_studying": "brother-studying-scene-full-bleed-v1.mp4",
  "family_children_playing": "children-playing-scene-full-bleed-v1.mp4",
  "family_father_working": "father-working-scene-photo-v3.mp4",
};

const TWO_CARD_ACTION_POSTERS = {
  "girl_is_writing": "girl_is_writing-two-card-poster-v3.webp",
  "boy_is_eating": "boy_is_eating-two-card-poster.webp",
  "boy_is_running": "boy_is_running-two-card-poster.webp",
  "boy_is_swimming": "boy_is_swimming-two-card-poster.webp",
  "family_brother_studying": "family_brother_studying-two-card-poster.webp",
  "family_children_playing": "family_children_playing-two-card-poster.webp",
  "family_mother_cooking": "family_mother_cooking-two-card-poster.webp",
  "family_parents_talking": "family_parents_talking-two-card-poster.webp",
  "girl_is_sleeping": "girl_is_sleeping-two-card-poster-v3.webp",
  "girl_is_walking": "girl_is_walking-two-card-poster.webp",
  "they_boy_girl_are_running": "they_boy_girl_are_running-two-card-poster-v3.webp",
};

function lessonActionVideo(imageUrl, optionCount) {
  const normalized = String(imageUrl || "").split("?")[0].split("/").pop()?.replace(/\.[^.]+$/, "");
  if (!normalized) return null;
  return (optionCount === 2 ? TWO_CARD_ACTION_VIDEOS[normalized] : null) || LESSON_ACTION_VIDEOS[normalized] || null;
}

function lessonTwoCardActionPosterSrc(imageUrl) {
  const normalized = String(imageUrl || "").split("?")[0].split("/").pop()?.replace(/\.[^.]+$/, "");
  const posterName = normalized ? TWO_CARD_ACTION_POSTERS[normalized] : null;
  return posterName ? mediaUrl(`/lesson-assets/${posterName}`, LESSON_VIDEO_VERSION) : null;
}

function LessonActionMedia({ alt, imageUrl, posterSrc, style, videoName }) {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotionPreference = () => setReduceMotion(motionQuery.matches);
    updateMotionPreference();
    motionQuery.addEventListener?.("change", updateMotionPreference);
    return () => motionQuery.removeEventListener?.("change", updateMotionPreference);
  }, []);

  if (reduceMotion) {
    return <img src={posterSrc || lessonOptionImageSrc(imageUrl)} alt={alt} style={style} />;
  }

  return (
    <video
      aria-label={alt}
      autoPlay
      muted
      playsInline
      poster={posterSrc || undefined}
      src={lessonVideoSrc(videoName)}
      style={{
        ...style,
        objectFit: "cover",
        objectPosition: "center",
        background: "var(--surface-2)",
        pointerEvents: "none",
        transform: "scale(1.025)",
      }}
    />
  );
}

const LIVE_PRONUNCIATION_SYLLABLES = {
  adult: ["ad", "ult"],
  adults: ["ad", "ults"],
  babies: ["ba", "bies"],
  baby: ["ba", "by"],
  brother: ["bro", "ther"],
  brothers: ["bro", "thers"],
  building: ["build", "ing"],
  children: ["chil", "dren"],
  cooking: ["cook", "ing"],
  eating: ["eat", "ing"],
  family: ["fam", "i", "ly"],
  father: ["fa", "ther"],
  grandfather: ["grand", "fa", "ther"],
  grandmother: ["grand", "mo", "ther"],
  grandparents: ["grand", "par", "ents"],
  listen: ["lis", "ten"],
  mother: ["mo", "ther"],
  parents: ["par", "ents"],
  playing: ["play", "ing"],
  reading: ["read", "ing"],
  running: ["run", "ning"],
  sister: ["sis", "ter"],
  sisters: ["sis", "ters"],
  sitting: ["sit", "ting"],
  sleeping: ["sleep", "ing"],
  standing: ["stand", "ing"],
  studying: ["stud", "y", "ing"],
  swimming: ["swim", "ming"],
  talking: ["talk", "ing"],
  walking: ["walk", "ing"],
  woman: ["wo", "man"],
  working: ["work", "ing"],
  writing: ["writ", "ing"],
};

function pronunciationSpeechTokens(text) {
  return String(text || "").toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g) || [];
}

function readablePronunciationSyllables(word) {
  const normalized = pronunciationSpeechTokens(word)[0] || String(word || "").toLowerCase();
  if (LIVE_PRONUNCIATION_SYLLABLES[normalized]) return LIVE_PRONUNCIATION_SYLLABLES[normalized];
  if (normalized.endsWith("ing") && normalized.length > 5) {
    const stem = normalized.slice(0, -3);
    const final = stem.at(-1);
    const preceding = stem.at(-2);
    return final && final === preceding ? [stem.slice(0, -1), `${final}ing`] : [stem, "ing"];
  }
  return [normalized];
}

function pronunciationReferenceSyllables(text) {
  return pronunciationSpeechTokens(text).flatMap((word, wordIndex) =>
    readablePronunciationSyllables(word).map((label, syllableIndex) => ({
      key: `${wordIndex}:${syllableIndex}`,
      label,
      syllableIndex,
      word,
      wordIndex,
    }))
  );
}

function livePronunciationSyllables(referenceText, recognizedText) {
  const expectedWords = pronunciationSpeechTokens(referenceText);
  const slots = pronunciationReferenceSyllables(referenceText);
  const heard = [];
  const recognizedKeys = [];
  let cursor = 0;

  pronunciationSpeechTokens(recognizedText).forEach((observedToken, observedIndex) => {
    let wordIndex = expectedWords.findIndex((word, index) => index >= cursor && word === observedToken);
    if (wordIndex < 0) wordIndex = expectedWords.findIndex((word) => word === observedToken);

    let matchingSlots = wordIndex >= 0 ? slots.filter((slot) => slot.wordIndex === wordIndex) : [];
    if (wordIndex < 0) {
      const orderedIndexes = [
        ...expectedWords.map((_, index) => index).filter((index) => index >= cursor),
        ...expectedWords.map((_, index) => index).filter((index) => index < cursor).reverse(),
      ];
      for (const candidateIndex of orderedIndexes) {
        const wordSlots = slots.filter((slot) => slot.wordIndex === candidateIndex);
        for (let start = 0; start < wordSlots.length; start += 1) {
          let combined = "";
          for (let end = start; end < wordSlots.length; end += 1) {
            combined += wordSlots[end].label;
            if (combined === observedToken) {
              wordIndex = candidateIndex;
              matchingSlots = wordSlots.slice(start, end + 1);
              break;
            }
          }
          if (wordIndex >= 0) break;
        }
        if (wordIndex >= 0) break;
      }
    }

    if (matchingSlots.length) {
      heard.push(...matchingSlots);
      recognizedKeys.push(...matchingSlots.map((slot) => slot.key));
      const wordSlots = slots.filter((slot) => slot.wordIndex === wordIndex);
      if (matchingSlots.at(-1)?.syllableIndex === wordSlots.at(-1)?.syllableIndex) cursor = wordIndex + 1;
      else cursor = wordIndex;
    } else {
      heard.push({ key: `extra:${observedIndex}:${observedToken}`, label: observedToken, wordIndex: -1 });
    }
  });

  return { heard, recognizedKeys: [...new Set(recognizedKeys)] };
}

function normalizePronunciationWord(word) {
  return String(word || "").toLowerCase().replace(/[^a-z]/g, "");
}

function findWordScore(summary, word) {
  const key = normalizePronunciationWord(word);
  if (!key) {
    return null;
  }

  return summary?.wordScores?.find((item) => normalizePronunciationWord(item.word) === key) || null;
}

function pronunciationPromptFromOption(optionId) {
  const parts = String(optionId || "").split("-");
  const action = parts[parts.length - 1];
  const actionWords = [
    "running",
    "walking",
    "swimming",
    "eating",
    "drinking",
    "reading",
    "writing",
    "sleeping",
    "sitting",
    "standing",
    "playing",
    "working",
    "cooking",
    "talking",
    "studying",
  ];
  const hasAction = actionWords.includes(action);
  const people = hasAction ? parts.slice(0, -1) : parts;

  if (people.length > 1) {
    return hasAction ? `They are ${action}.` : "They";
  }

  const person = people[0];
  if (!person) {
    return "";
  }

  if (hasAction) {
    return `The ${person} is ${action}.`;
  }

  return `The ${person}`;
}

function optionPracticePrompt(option) {
  return option?.label || pronunciationPromptFromOption(option?.id);
}

function cardAudioAsset(card, { purpose, text, mode, variant } = {}) {
  const normalizedText = String(text || "").trim();
  const assets = card?.audio_assets || [];
  const exact = assets.find((asset) =>
    (!purpose || asset.purpose === purpose) &&
    (!mode || asset.mode === mode) &&
    (!variant || asset.variant === variant) &&
    (!normalizedText || asset.text === normalizedText)
  );
  if (exact || normalizedText) return exact || null;
  return purpose ? assets.find((asset) => asset.purpose === purpose) : null;
}

function cardAudioTurnSequence(card, purpose = "prompt") {
  const turns = purpose === "success" ? card?.success_audio_turns : purpose === "answer" ? card?.answer_audio_turns : card?.audio_turns;
  if (!turns?.length) return null;

  const claimedAssetIds = new Set();
  const sequence = [];
  for (const [index, turn] of turns.entries()) {
    const turnPurpose = `${purpose}-turn-${index + 1}`;
    const matches = (card?.audio_assets || []).filter((asset) =>
      asset.purpose === turnPurpose &&
      asset.text === turn.text &&
      asset.speaker_role === turn.speaker_role &&
      asset.image_ref === turn.image_url && asset.delivery === turn.delivery
    );
    if (matches.length !== 1 || claimedAssetIds.has(matches[0].id)) return null;
    claimedAssetIds.add(matches[0].id);
    sequence.push({ asset: matches[0], turn });
  }
  return sequence;
}

function pronunciationThresholds(level) {
  if (String(level || "").toUpperCase().includes("A1")) {
    return {
      passAccuracy: 30,
      minimumCompleteness: 60,
      greenWord: 65,
      orangeWord: 25,
    };
  }

  return {
    passAccuracy: 65,
    minimumCompleteness: 75,
    greenWord: 75,
    orangeWord: 55,
  };
}

function pronunciationExerciseType(text) {
  const wordCount = String(text || "").match(/[A-Za-z']+/g)?.length || 0;
  if (wordCount <= 1) return "WORD";
  if (wordCount <= 4) return "SHORT_PHRASE";
  return "SENTENCE";
}

const NO_SPEECH_LISTEN_MS = 3000;
const MAX_NO_SPEECH_ROUNDS = 3;
const NO_SPEECH_REPLAY_DELAY_MS = 900;

function getPronunciationAdvice(summary) {
  if (!summary?.weakestWord) {
    return "Intentalo otra vez con sonidos claros y despacio.";
  }

  const word = summary.weakestWord.word;
  const syllable = summary.weakestSyllable?.letters;
  const phone = summary.weakestPhone?.phone;

  if (phone === "dh" || phone === "th") {
    return `En "${word}", coloca la punta de la lengua suavemente entre los dientes. Saca un poco de aire y, si suena como "the", usa la voz.`;
  }

  if (phone === "r") {
    return `En "${word}", no hagas la r como en espanol. Levanta un poco el centro de la lengua y redondea ligeramente los labios.`;
  }

  if (phone === "ih" || phone === "iy") {
    return `En "${word}", cuida la vocal. Sonrie un poco, manten la boca relajada y haz el sonido corto y claro.`;
  }

  if (syllable) {
    return `En "${word}", practica primero la parte "${syllable}". Dila despacio, luego repite toda la frase.`;
  }

  return `Practica "${word}" despacio. Mira la posicion de tu boca, dilo una vez solo, y luego repite toda la frase.`;
}

function getMouthCoachType(summary) {
  const phone = summary?.weakestPhone?.phone;
  const word = normalizePronunciationWord(summary?.weakestWord?.word);
  const syllable = normalizePronunciationWord(summary?.weakestSyllable?.letters);

  if (phone === "dh" || phone === "th" || word.startsWith("th")) {
    return "th";
  }

  if (phone === "r" || word.includes("r")) {
    return "r";
  }

  if (word.startsWith("w") || phone === "w") {
    return "w";
  }

  if (word.endsWith("ing") || syllable.includes("ing") || syllable.includes("ning") || syllable.includes("ming")) {
    return "ing";
  }

  if (phone === "ih" || phone === "iy") {
    return "vowel";
  }

  return "clear";
}

function mouthCoachConfig(type) {
  return {
    th: {
      title: "Lengua entre dientes",
      cue: "Toca los dientes con la lengua y deja salir aire.",
      steps: ["abre", "lengua adelante", "aire"],
      lipRx: "67;70;70;67",
      lipRy: "34;37;35;34",
      mouthRx: "43;47;46;43",
      mouthRy: "18;21;19;18",
      tongueMove: "0 13;0 -6;0 0;0 13",
      tongueTipOpacity: "0.15;1;0.82;0.15",
      arrow: "M154 57 C139 48 130 47 119 55",
    },
    r: {
      title: "R suave",
      cue: "Redondea un poco los labios y levanta la lengua sin tocar.",
      steps: ["redondea", "lengua arriba", "suave"],
      lipRx: "58;50;54;58",
      lipRy: "35;39;37;35",
      mouthRx: "37;31;34;37",
      mouthRy: "19;23;21;19",
      tongueMove: "0 12;0 -12;0 -7;0 12",
      tongueTipOpacity: "0.1;0.55;0.35;0.1",
      arrow: "M151 80 C136 61 123 55 108 59",
    },
    w: {
      title: "Labios redondos",
      cue: "Haz los labios redondos primero, luego abre para la palabra.",
      steps: ["redondea", "empuja", "abre"],
      lipRx: "66;43;55;66",
      lipRy: "32;42;37;32",
      mouthRx: "42;24;34;42",
      mouthRy: "17;25;21;17",
      tongueMove: "0 8;0 9;0 4;0 8",
      tongueTipOpacity: "0.12;0.18;0.14;0.12",
      arrow: "M151 43 C132 37 115 39 98 48",
    },
    ing: {
      title: "Final -ing",
      cue: "La parte de atras de la lengua sube. El sonido sale por la nariz.",
      steps: ["base", "lengua atras", "nariz"],
      lipRx: "64;66;62;64",
      lipRy: "32;35;32;32",
      mouthRx: "42;45;40;42",
      mouthRy: "17;20;17;17",
      tongueMove: "0 12;13 -10;16 -14;0 12",
      tongueTipOpacity: "0.12;0.28;0.2;0.12",
      arrow: "M151 75 C136 64 125 58 111 52",
    },
    vowel: {
      title: "Vocal corta",
      cue: "Relaja la boca y haz la vocal pequena y clara.",
      steps: ["relaja", "sonrie", "corto"],
      lipRx: "62;70;64;62",
      lipRy: "31;29;30;31",
      mouthRx: "39;47;40;39",
      mouthRy: "16;15;15;16",
      tongueMove: "0 10;0 5;0 6;0 10",
      tongueTipOpacity: "0.1;0.15;0.14;0.1",
      arrow: "M151 52 C136 51 122 51 107 52",
    },
    clear: {
      title: "Mira la boca",
      cue: "Abre, coloca la lengua y repite despacio.",
      steps: ["abre", "coloca", "repite"],
      lipRx: "62;67;64;62",
      lipRy: "31;35;33;31",
      mouthRx: "39;44;41;39",
      mouthRy: "16;20;18;16",
      tongueMove: "0 11;0 1;0 5;0 11",
      tongueTipOpacity: "0.12;0.4;0.25;0.12",
      arrow: "M151 63 C136 57 122 55 108 58",
    },
  }[type] || {
    title: "Mira la boca",
    cue: "Abre, coloca la lengua y repite despacio.",
    steps: ["abre", "coloca", "repite"],
    lipRx: "62;67;64;62",
    lipRy: "31;35;33;31",
    mouthRx: "39;44;41;39",
    mouthRy: "16;20;18;16",
    tongueMove: "0 11;0 1;0 5;0 11",
    tongueTipOpacity: "0.12;0.4;0.25;0.12",
    arrow: "M151 63 C136 57 122 55 108 58",
  };
}

function getPronunciationOutcome(summary, level, result = null) {
  const interpreted = result?.feature_flags?.pedagogicalScoring === false
    ? null
    : result?.interpreted;
  if (interpreted) {
    return {
      accepted: interpreted.passed,
      title: interpreted.passed ? "Muy bien" : "Practiquemos una parte",
      message: result?.feedback?.messages?.es || (interpreted.passed ? "Suena bien." : "Escucha e inténtalo otra vez."),
    };
  }
  const thresholds = pronunciationThresholds(level);
  const accuracy = summary?.accuracy ?? summary?.pronunciation;
  const completeness = summary?.completeness;

  if (typeof accuracy !== "number") {
    return {
      accepted: false,
      title: "Intenta otra vez",
      message: "No pude revisar eso con claridad. Intenta decir la frase otra vez.",
    };
  }

  if (typeof completeness === "number" && completeness < thresholds.minimumCompleteness) {
    return {
      accepted: false,
      title: "Intenta otra vez",
      message: "Escuche solo una parte de la frase. Toma tu tiempo e intenta decir todas las palabras.",
    };
  }

  if (accuracy >= thresholds.passAccuracy) {
    return {
      accepted: true,
      title: "Nice",
      message: "Suena bien. Sigue asi.",
    };
  }

  return {
    accepted: false,
    title: "Intenta otra vez",
    message: getPronunciationAdvice(summary),
  };
}

export default function LessonPlayer({ lesson, lessons, testMode = false, accountProfile = null }) {
  const [activeLesson, setActiveLesson] = useState(lesson);
  const [started, setStarted] = useState(testMode);
  const [profileLoaded, setProfileLoaded] = useState(testMode || Boolean(accountProfile));
  const [profile, setProfile] = useState(
    testMode
      ? {
          ...DEFAULT_PROFILE,
          displayName: "Pronunciation Test",
        }
      : accountProfile
  );
  const [isCreatingProfile, setIsCreatingProfile] = useState(false);
  const [loginName, setLoginName] = useState("");
  const [loginError, setLoginError] = useState("");
  const [profileSaveError, setProfileSaveError] = useState("");
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [draftProfile, setDraftProfile] = useState({});
  const [onboardingStepIndex, setOnboardingStepIndex] = useState(-1);
  const [cardIndex, setCardIndex] = useState(0);
  const [score, setScore] = useState(0);
  const earnedCardsRef = useRef(new Set());
  const completedCardsRef = useRef(new Set());
  const pronunciationRejectedRef = useRef(new Set());
  const lessonResultRef = useRef(null);
  const [lessonResult, setLessonResult] = useState(null);
  const [reviewQueue, setReviewQueue] = useState([]);
  const [resultSaving, setResultSaving] = useState(false);
  const [resultError, setResultError] = useState("");
  const [showGoodbye, setShowGoodbye] = useState(false);
  const [celebrateResult, setCelebrateResult] = useState(false);
  const [missionCompletionAcknowledged, setMissionCompletionAcknowledged] = useState(false);
  const [wrongAttempts, setWrongAttempts] = useState({});
  const [selectedOptionId, setSelectedOptionId] = useState(null);
  const [selectedOptionIds, setSelectedOptionIds] = useState([]);
  const [lastResult, setLastResult] = useState(null);
  const [isComplete, setIsComplete] = useState(false);
  const [autoAdvanceDelayMs, setAutoAdvanceDelayMs] = useState(700);
  const [helpAudioReadyKey, setHelpAudioReadyKey] = useState("");
  const [helpDocumentVisible, setHelpDocumentVisible] = useState(true);
  const [missionIntroComplete, setMissionIntroComplete] = useState(false);
  const [missionIntroReady, setMissionIntroReady] = useState(false);
  const [missionInstructionReady, setMissionInstructionReady] = useState(false);
  const [missionDecisionAudioUnavailable, setMissionDecisionAudioUnavailable] = useState(false);
  const [missionSpeechReady, setMissionSpeechReady] = useState(false);
  const [lessonSessionId, setLessonSessionId] = useState(null);
  const [loadingLessonId, setLoadingLessonId] = useState(null);
  const [lessonLoadError, setLessonLoadError] = useState("");
  const [selectedUnitId, setSelectedUnitId] = useState(null);
  const [selectedCourseId, setSelectedCourseId] = useState(null);
  const availableCourses = [...new Map(lessons.map(item => [item.course_id || item.level,
    {id: item.course_id || item.level, title: item.level}])).values()];
  const activeCourseId = selectedCourseId || availableCourses[0]?.id;
  const [pronunciationStatus, setPronunciationStatus] = useState("Getting ready...");
  const [isPronunciationRecording, setIsPronunciationRecording] = useState(false);
  const [isPronunciationScoring, setIsPronunciationScoring] = useState(false);
  const [pronunciationResult, setPronunciationResult] = useState(null);
  const [pronunciationError, setPronunciationError] = useState("");
  const [pronunciationNoSpeechFailure, setPronunciationNoSpeechFailure] = useState(false);
  const [pronunciationAttempt, setPronunciationAttempt] = useState(0);
  const [pronunciationSpokenWordCount, setPronunciationSpokenWordCount] = useState(0);
  const [pronunciationRecognizedSyllableKeys, setPronunciationRecognizedSyllableKeys] = useState([]);
  const [activePronunciationOptionIndex, setActivePronunciationOptionIndex] = useState(0);
  const [completedPronunciationOptions, setCompletedPronunciationOptions] = useState([]);
  const [completedPronunciationResults, setCompletedPronunciationResults] = useState({});
  const [modelSpeechPart, setModelSpeechPart] = useState(null);
  const pronunciationRecorderRef = useRef(null);
  const pronunciationRecognitionRef = useRef(null);
  const azurePronunciationRecognizerRef = useRef(null);
  const azureStreamingPreparationRef = useRef({ promise: null, expiresAt: 0 });
  const pronunciationChunksRef = useRef([]);
  const pronunciationStreamRef = useRef(null);
  const pronunciationAudioContextRef = useRef(null);
  const pronunciationMonitorRef = useRef(null);
  const pronunciationStartTimeoutRef = useRef(null);
  const pronunciationTimeoutRef = useRef(null);
  const pronunciationHasSpeechRef = useRef(false);
  const pronunciationNoSpeechRoundRef = useRef(0);
  const beginPronunciationRecordingRef = useRef(null);
  const pronunciationSilenceStartedAtRef = useRef(null);
  const pronunciationStartedAtRef = useRef(0);
  const pronunciationShouldScoreRef = useRef(true);
  const pronunciationCardKeyRef = useRef("");
  const pronunciationFeedbackCueKeyRef = useRef("");
  const spokenPromptKeyRef = useRef("");
  const courseTurnRunRef = useRef(0);
  const preloadedAudioKeysRef = useRef(new Set());
  const missionIntroPlaybackKeyRef = useRef("");
  const missionInstructionPlaybackKeyRef = useRef("");
  const decisionPlaybackRef = useRef(null);
  const decisionPromptRequestRef = useRef(0);
  const isMissionExperience = isMissionLesson(activeLesson);
  const isMissionGameExperience = isMissionExperience
    && activeLesson.cards.every((card) => Boolean(card?.mission_game));
  const { speakText, stopSpeech } = useSpeech();
  const { play: playUiSfx, stop: stopUiSfx } = useStaticSfx();
  const { pageRef, isPageTurning, startPageTurn } = useLessonPageTurn({
    onStart: () => {
      courseTurnRunRef.current += 1;
      stopSpeech();
      stopUiSfx();
      void playUiSfx("pageTurn", { volume: 0.45 });
    },
    onFinish: stopUiSfx,
  });
  const { width: viewportWidth, height: viewportHeight } = useViewportSize();
  const isTablet = viewportWidth <= 1080;
  const isMobile = viewportWidth <= 760;
  const playReadyCue = useCallback(async () => {
    await playUiSfx("readyCue", { debounceMs: 240, timeoutMs: 2500, volume: 0.72 });
  }, [playUiSfx]);

  const currentCard = activeLesson.cards[cardIndex];
  const isMissionDecision = currentCard?.mission_game?.kind === "conversation-decision";
  const decisionHelpPaused = isMissionDecision && showHelp;
  const [tutorMission, setTutorMission] = useState(null);
  const missionTutorAnchor = useRef(null);
  const missionCuePosition = useRef({ card: null, index: 0 });
  const tutorContext = useMemo(() => currentCard
    ? tutorCardContext(activeLesson, currentCard, lastResult, selectedOptionIds.length ? selectedOptionIds : [selectedOptionId].filter(Boolean), tutorMission)
    : null, [activeLesson, currentCard, lastResult, selectedOptionId, selectedOptionIds, tutorMission]);
  const tutor = useLessonTutor(`${profile?.userId || 'guest'}:${lessonSessionId}`, tutorContext, askTutor);
  const decisionPausedRef = useRef(false);
  decisionPausedRef.current = tutor.visible || showHelp || !helpDocumentVisible || isPageTurning;
  const tutorInterruptionRef = useRef(0);
  const teachingCardKey = `${lessonSessionId}:${activeLesson.id}:${cardIndex}:${currentCard?.slide_id}`;
  const [loadedTeachingImageKey, setLoadedTeachingImageKey] = useState("");
  const [manualTeachingTranslationKey, setManualTeachingTranslationKey] = useState("");
  const teachingTranslationTimer = useRef(null);
  const openTeachingTranslation = () => {
    clearTimeout(teachingTranslationTimer.current);
    setManualTeachingTranslationKey(teachingCardKey);
    teachingTranslationTimer.current = setTimeout(() => setManualTeachingTranslationKey(""), 3000);
  };
  useEffect(() => {
    setManualTeachingTranslationKey("");
    return () => clearTimeout(teachingTranslationTimer.current);
  }, [teachingCardKey]);
  const missionOrder = useMemo(() => missionCueOrder(currentCard?.mission_game), [currentCard]);
  const [playingTurnImageUrl, setActiveTurnImageUrl] = useState(null);
  const [playingVisualTurn, setPlayingVisualTurn] = useState(null);
  const [constructionReplyState, setConstructionReplyState] = useState("idle");
  const constructionPlaybackRef = useRef(null);
  const visualClockCues = currentCard ? visibleClockCues(currentCard, cardClockCues(currentCard, playingVisualTurn), lastResult === 'correct') : [];
  // Who is talking in the card's own photo (speaker bubble, shared with mobile).
  const visualSpeakerRole = currentCard ? lineSpeaker(currentCard, playingVisualTurn) : null;
  const [replyImageAttempt, setReplyImageAttempt] = useState(0);
  const [loadedPromptImageKey, setLoadedPromptImageKey] = useState(null);
  // A speaker's picture never covers an answer-choice card's options (shared with mobile).
  const teachingImageUrl = currentCard ? teachingOptionImageUrl(currentCard, playingTurnImageUrl) : null;
  const activeTurnImageUrl = teachingImageUrl ? null : visibleTurnImageUrl(currentCard, playingTurnImageUrl);
  const replyImage = replyImageAfterPrompt(currentCard);
  const promptImageLoadKey = `${teachingCardKey}:${replyImageAttempt}:${activeTurnImageUrl || currentCard?.prompt_image_url || ""}`;
  const promptImageLoadKeyRef = useRef(promptImageLoadKey);
  promptImageLoadKeyRef.current = promptImageLoadKey;
  const replyScenePending = Boolean(replyImage
    && (playingTurnImageUrl !== replyImage || loadedPromptImageKey !== promptImageLoadKey));
  const onPromptImageReady = useCallback(() => {
    if (promptImageLoadKeyRef.current === promptImageLoadKey) setLoadedPromptImageKey(promptImageLoadKey);
  }, [promptImageLoadKey]);
  const totalCards = activeLesson.cards.length;
  const finalMissionCard = isMissionExperience ? activeLesson.cards[activeLesson.cards.length - 1] : null;
  const finalMissionImageUrl = finalMissionCard?.prompt_image_url
    || finalMissionCard?.options?.find((option) => option.id === finalMissionCard.correct_option_id)?.image_url
    || finalMissionCard?.options?.find((option) => option.image_url)?.image_url
    || "";
  const isSentenceCard = isWordConstruction(currentCard);
  const manualCompletionTranslation = currentCard?.stage === "Use" && !isSentenceCard;
  const isMissionTileCard = [
    "mission-word-parts",
    "mission-sentence",
    "mission-finale",
  ].includes(currentCard?.interaction_type);
  const isLockedMissionFinale = currentCard?.interaction_type === "mission-finale" && lastResult !== "correct";
  const isPronunciationCard =
    activeLesson.id === "lesson-3-pronunciation" ||
    currentCard?.stage === "Pronunciation Practice" ||
    currentCard?.stage === "Speak";
  const authoredCardPromptHasVisualBlank = hasVisualAudioPlaceholder(currentCard?.prompt);
  const cardPromptText = currentCard
    ? authoredCardPromptHasVisualBlank && !currentCard.audio_text?.trim()
      ? currentCard.prompt
      : currentCard.audio_text ?? currentCard.prompt
    : "";
  const correctRecognizeReplayText = recognizeAnswerReplayText(currentCard, lastResult === "correct");
  const cardReplayText = correctRecognizeReplayText || cardPromptText;
  const cardPromptVoiceMode = cardPromptText.trim().toLowerCase() === "what is it?" ? "question" : "prompt";
  const isUseStage = currentCard?.stage === "Use";
  const cardPromptHasVisualBlank = !isSentenceCard && !isUseStage && (authoredCardPromptHasVisualBlank
    || hasVisualAudioPlaceholder(cardPromptText));
  const cardCorrectOption = currentCard?.options.find(
    (option) => option.id === currentCard.correct_option_id
  );
  const cardCompletionFullText = cardPromptHasVisualBlank
    ? currentCard?.answer_audio_text || ""
    : "";
  const cardCompletionBlankText = cardPromptHasVisualBlank
    ? cardCorrectOption?.label || ""
    : "";
  const isRecognitionLesson = activeLesson.unit_id === "unit-1";
  const helpCardKey = `${activeLesson.id}:${cardIndex}:${currentCard?.slide_id}`;
  const hasPromptAutoplay = (isRecognitionLesson || isWrittenRecognize(currentCard) || replyImage || cardPromptHasVisualBlank || currentCard?.audio_turns?.length)
    && Boolean(cardPromptText.trim());
  const introduceHelp = !testMode && isFirstSectionHelpIntroduction(activeLesson, cardIndex);
  const help = useContextualHelp({
    cardKey: helpCardKey,
    introKey: introduceHelp ? activeLesson.id : undefined,
    storageKey: `${HELP_STORAGE_PREFIX}:${profile?.userId || profile?.displayName?.trim().toLowerCase() || "guest"}`,
    storage: helpStorage,
    ready: started && !isComplete && !isPageTurning && helpDocumentVisible && !tutor.visible
      && !isPronunciationCard && (introduceHelp || currentCard?.options.length > 1) && lastResult === null
      && (isMissionGameExperience ? missionIntroComplete && missionInstructionReady
        : !hasPromptAutoplay || helpAudioReadyKey === helpCardKey),
  });
  const showHelp = help.visible;
  const learnTranslation = useLearnTranslationPreview(currentCard, teachingCardKey,
    loadedTeachingImageKey === teachingCardKey && started && !isComplete && !isPageTurning
      && helpDocumentVisible && !showHelp && !tutor.visible,
    // The card's spoken prompt sets this key when it ends; a replay clears it when it starts.
    Boolean(hasPromptAutoplay) && helpAudioReadyKey !== helpCardKey);
  const teachingTranslationVisible = learnTranslation.visible || manualTeachingTranslationKey === teachingCardKey;
  // Written-choice Recognize and Listen cards: Traducir shows each choice's Spanish
  // for the shared three-second window, only when tapped (user decision 2026-11-18).
  // Mission conversation decisions carry their own button in CelebrationMission.
  const showOptionTranslateButton = !currentCard?.mission_game && optionTranslationsAvailable(currentCard);
  const optionTranslation = useManualSentenceTranslation(teachingCardKey);
  const optionTranslationsVisible = showOptionTranslateButton && optionTranslation.visible;
  useEffect(() => {
    const visibility = () => setHelpDocumentVisible(document.visibilityState === "visible");
    visibility();
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, []);


  const playCourseTurnSequence = useCallback((sequence, options = {}) => {
    if (tutor.visibleRef.current) return 0;
    if (!sequence?.length) {
      if (typeof options.onEnd === "function") options.onEnd();
      return 0;
    }

    const runId = courseTurnRunRef.current + 1;
    courseTurnRunRef.current = runId;
    const playTurn = (index) => {
      if (courseTurnRunRef.current !== runId || tutor.visibleRef.current) return;
      if (index >= sequence.length) {
        if (typeof options.onEnd === "function") options.onEnd();
        return;
      }
      const { asset, turn } = sequence[index];
      setActiveTurnImageUrl(turn.image_url);
      setPlayingVisualTurn(turn);
      speakText(turn.text, {
        ...options,
        audioAssetId: asset.id,
        wordByWord: false,
        onEnd: () => playTurn(index + 1),
      });
    };
    playTurn(0);
    return sequence.reduce(
      (total, { turn }) => total + Math.max(900, String(turn.text || "").length * 120),
      0
    );
  }, [speakText]);

  const playConstructionResponse = useCallback(() => {
    constructionPlaybackRef.current?.cancel();
    constructionPlaybackRef.current = null;
    const model = cardAudioTurnSequence(currentCard, "answer");
    const reply = cardAudioTurnSequence(currentCard, "success");
    if (!model || !reply || tutor.visibleRef.current) {
      setConstructionReplyState("error");
      return;
    }
    setConstructionReplyState("playing");
    courseTurnRunRef.current++;
    const playback = playDecisionTurns([...model, ...reply], ({ asset, turn }, completed, failed) => {
      setActiveTurnImageUrl(turn.image_url);
      setPlayingVisualTurn(turn);
      speakText(turn.text, { audioAssetId: asset.id, wordByWord: false, voiceMode: "answer",
        onAudioCompleted: completed, onPlaybackError: failed, onEnd: () => {} });
    });
    constructionPlaybackRef.current = playback;
    playback.promise.then(played => {
      if (constructionPlaybackRef.current !== playback) return;
      constructionPlaybackRef.current = null;
      setConstructionReplyState(played ? "complete" : "error");
      if (played) setAutoAdvanceDelayMs(450);
    });
  }, [currentCard, speakText]);

  useEffect(() => {
    setConstructionReplyState("idle");
    return () => {
      const playback = constructionPlaybackRef.current;
      constructionPlaybackRef.current = null;
      playback?.cancel();
    };
  }, [currentCard?.slide_id, showHelp, tutor.visible]);

  const playMissionIntroNarration = useCallback(() => {
    if (!isMissionGameExperience || !activeLesson.mission?.briefing || !activeLesson.cards[0]) {
      setMissionIntroReady(true);
      return;
    }
    setMissionIntroReady(false);
    playUiSfx("missionStart", { debounceMs: 240, restart: true, timeoutMs: 5000, volume: 0.46 });
    speakText(activeLesson.mission.briefing, {
      audioAssetId: cardAudioAsset(activeLesson.cards[0], { purpose: "mission-intro" })?.id
        || MISSING_CARD_AUDIO_ASSET_ID,
      lang: "es-MX",
      voiceMode: "prompt",
      onEnd: () => setMissionIntroReady(true),
    });
  }, [activeLesson.cards, activeLesson.mission, isMissionGameExperience, playUiSfx, speakText]);

  const playMissionEnglishClue = useCallback((cueIndex = 0, onEnd) => {
    if (!currentCard?.mission_game) {
      onEnd?.();
      return;
    }
    const cueTurn = cardAudioTurnSequence(currentCard, "prompt")?.[missionOrder[cueIndex] ?? cueIndex];
    if (cueTurn) {
      playCourseTurnSequence([cueTurn], { onEnd });
      return;
    }
    const cueText = currentCard.mission_game.cue_audio_text?.trim();
    const useCue = currentCard.mission_game.kind === "voice-gate" && cueText;
    const text = useCue ? cueText : cardPromptText.trim();
    if (!text) {
      onEnd?.();
      return;
    }
    speakText(text, {
      audioAssetId: cardAudioAsset(currentCard, {
        purpose: useCue ? "mission-cue" : "prompt",
      })?.id || MISSING_CARD_AUDIO_ASSET_ID,
      lang: "en-US",
      voiceMode: text.endsWith("?") ? "question" : "prompt",
      onEnd,
    });
  }, [cardPromptText, currentCard, missionOrder, playCourseTurnSequence, speakText]);

  const playDecisionSequence = useCallback((purpose) => {
    decisionPlaybackRef.current?.cancel();
    decisionPlaybackRef.current = null;
    const sequence = cardAudioTurnSequence(currentCard, purpose);
    if (decisionPausedRef.current) return Promise.resolve(false);
    if (purpose === "answer" && !sequence?.length && !currentCard?.answer_audio_text && !currentCard?.answer_audio_turns?.length) {
      return new Promise(resolve => window.setTimeout(() => resolve(!decisionPausedRef.current), 520));
    }
    if (!sequence?.length) return Promise.resolve(false);
    courseTurnRunRef.current += 1;
    const owner = { cancel: () => {} };
    decisionPlaybackRef.current = owner;
    return new Promise(resolve => {
      let playback, delay;
      owner.cancel = () => { clearTimeout(delay); playback?.cancel(); resolve(false); };
      const start = () => {
        if (decisionPlaybackRef.current !== owner || decisionPausedRef.current) { owner.cancel(); return; }
        playback = playDecisionTurns(sequence, ({ asset, turn }, completed, failed) => {
          if (decisionPlaybackRef.current !== owner || decisionPausedRef.current) { failed(); return; }
          setActiveTurnImageUrl(turn.image_url);
          setPlayingVisualTurn(turn);
          speakText(turn.text, {
            audioAssetId: asset.id, wordByWord: false, voiceMode: purpose,
            onAudioCompleted: completed, onPlaybackError: failed,
            // The legacy onEnd callback also fires for missing clips; it cannot unlock a decision.
            onEnd: () => {},
          });
        });
        playback.promise.then(played => {
          if (decisionPlaybackRef.current !== owner) { resolve(false); return; }
          decisionPlaybackRef.current = null;
          if (!played) stopSpeech();
          resolve(played);
        });
      };
      if (purpose === "answer") delay = window.setTimeout(start, 520);
      else start();
    });
  }, [currentCard, speakText, stopSpeech]);

  useEffect(() => {
    if (!decisionPausedRef.current || !decisionPlaybackRef.current) return;
    decisionPlaybackRef.current.cancel();
    decisionPlaybackRef.current = null;
    stopSpeech();
  }, [showHelp, tutor.visible, helpDocumentVisible, isPageTurning, stopSpeech]);
  useEffect(() => () => {
    decisionPromptRequestRef.current += 1;
    const playback = decisionPlaybackRef.current;
    playback?.cancel();
    decisionPlaybackRef.current = null;
    if (playback) stopSpeech();
  }, [currentCard?.slide_id, stopSpeech]);

  const playMissionDirections = useCallback((cueIndex = 0) => {
    if (!currentCard?.mission_game) {
      setMissionInstructionReady(true);
      return;
    }
    setMissionInstructionReady(false);
    if (isMissionDecision) {
      setMissionDecisionAudioUnavailable(false);
      const requestId = ++decisionPromptRequestRef.current;
      void playDecisionSequence("prompt").then(played => {
        if (decisionPromptRequestRef.current !== requestId) return;
        setMissionInstructionReady(played);
        setMissionDecisionAudioUnavailable(!played);
      });
      return;
    }
    const unlock = () => {
      setMissionInstructionReady(true);
      if (currentCard.mission_game.kind === "voice-gate") setMissionSpeechReady(true);
    };
    playMissionEnglishClue(cueIndex, unlock);
  }, [currentCard, isMissionDecision, playDecisionSequence, playMissionEnglishClue]);

  const prepareMissionSpeech = useCallback(() => {
    if (!currentCard?.mission_game || missionSpeechReady) return;
    playMissionDirections(0);
  }, [currentCard, missionSpeechReady, playMissionDirections]);
  const optionCount = currentCard?.options.length || 2;
  const activePronunciationOption = isPronunciationCard ? currentCard?.options[activePronunciationOptionIndex] : null;
  const activePronunciationPrompt =
    isPronunciationCard && activePronunciationOption
      ? optionPracticePrompt(activePronunciationOption)
      : currentCard?.prompt || "";
  const pronunciationTargetSyllables = useMemo(
    () => pronunciationReferenceSyllables(activePronunciationPrompt),
    [activePronunciationPrompt]
  );
  const pronunciationRecognizedSyllableSet = useMemo(
    () => new Set(pronunciationRecognizedSyllableKeys),
    [pronunciationRecognizedSyllableKeys]
  );
  const isFourOptionCard = optionCount >= 4;
  const isThreeOptionCard = optionCount === 3;
  const isSingleOptionCard = optionCount === 1;
  const fitWrittenRecognition = isMobile && viewportHeight >= viewportWidth
    && isWrittenRecognize(currentCard) && optionCount > 0 && optionCount <= 3;
  const compactWrittenRecognitionChoices = fitWrittenRecognition
    && currentCard.options.every(option => !option.image_url);
  const writtenRecognitionPageRef = useRef(null);
  const [writtenMediaHeight, setWrittenMediaHeight] = useState(null);
  useLayoutEffect(() => {
    if (!fitWrittenRecognition || !started || isComplete) {
      setWrittenMediaHeight(null);
      return;
    }
    const page = writtenRecognitionPageRef.current;
    const main = page?.querySelector("main");
    if (!main) return;
    const measure = () => {
      const images = [...main.querySelectorAll("[data-written-recognition-media]")];
      const pageStyle = window.getComputedStyle(page);
      const next = writtenRecognitionMediaHeight(
        viewportHeight,
        main.getBoundingClientRect().height,
        parseFloat(pageStyle.paddingTop) + parseFloat(pageStyle.paddingBottom),
        images.map(image => image.getBoundingClientRect().height),
        images.map(image => image.getBoundingClientRect().width),
      );
      setWrittenMediaHeight(previous => previous === next ? previous : next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(main);
    return () => observer.disconnect();
  }, [fitWrittenRecognition, helpCardKey, isComplete, started, viewportHeight, viewportWidth]);
  const useCompactCompletionTiles = cardPromptHasVisualBlank
    && isThreeOptionCard
    && currentCard.options.every((option) => (
      (option.label?.trim().length || 0) <= 12
      && (option.label?.trim().split(/\s+/).length || 0) <= 2
    ));
  const useThreeByTwoOptionMedia = currentCard?.options?.some((option) => Boolean(option.image_url));
  // These two Lesson 1.7 comparisons intentionally teach the contrast with
  // still choices. Other action-backed choices keep their normal video behavior.
  const useStillOnlyLesson17Comparison = activeLesson.id === "lesson-7-is-are-not" && optionCount === 2 && (
    currentCard?.options?.some((option) => option.id === "grandparents-sitting") &&
    currentCard?.options?.some((option) => option.id === "pair-running")
  );
  const onboardingFinished = onboardingStepIndex >= ONBOARDING_STEPS.length;
  const activeOnboardingStep =
    onboardingStepIndex >= 0 && onboardingStepIndex < ONBOARDING_STEPS.length
      ? ONBOARDING_STEPS[onboardingStepIndex]
      : null;
  const progressLabel = useMemo(
    () => reviewQueue.length ? `${reviewQueue.indexOf(cardIndex) + 1} / ${reviewQueue.length}` : `${Math.min(cardIndex + 1, totalCards)} / ${totalCards}`,
    [cardIndex, totalCards, reviewQueue]
  );
  const pronunciationSummary = useMemo(
    () => summarizePronunciationScore(pronunciationResult),
    [pronunciationResult]
  );
  const pronunciationOutcome = useMemo(
    () => getPronunciationOutcome(pronunciationSummary, activeLesson.level, pronunciationResult),
    [activeLesson.level, pronunciationResult, pronunciationSummary]
  );
  const onboardingProgress = useMemo(() => {
    if (!activeOnboardingStep) {
      return "";
    }

    return `${onboardingStepIndex + 1} / ${ONBOARDING_STEPS.length}`;
  }, [activeOnboardingStep, onboardingStepIndex]);
  const curriculumUnits = useMemo(() => {
    const units = [];
    const unitMap = new Map();

    lessons.forEach((lessonSummary) => {
      if ((lessonSummary.course_id || lessonSummary.level) !== activeCourseId) return;
      const unitKey = lessonSummary.unit_id || "unit-1";
      const lessonKey = lessonSummary.lesson_id || "lesson-1";

      if (!unitMap.has(unitKey)) {
        const unit = {
          id: unitKey,
          title: lessonSummary.unit_title || "Unit 1",
          summary: lessonSummary,
          lessons: [],
          lessonMap: new Map(),
        };
        unitMap.set(unitKey, unit);
        units.push(unit);
      }

      const unit = unitMap.get(unitKey);
      if (!unit.lessonMap.has(lessonKey)) {
        const lessonGroup = {
          id: lessonKey,
          title: lessonSummary.lesson_title || "Lesson 1",
          subLessons: [],
        };
        unit.lessonMap.set(lessonKey, lessonGroup);
        unit.lessons.push(lessonGroup);
      }

      unit.lessonMap.get(lessonKey).subLessons.push(lessonSummary);
    });

    return units.map((unit) => ({
      ...unit,
      lessonMap: undefined,
    }));
  }, [lessons, activeCourseId]);
  const shellStyle = {
    maxWidth: "1180px",
    margin: "0 auto",
    display: "grid",
    gap: isMobile ? "8px" : "20px",
    minWidth: 0,
    width: "100%",
  };
  const compactPracticeHeader = !isMissionExperience && isPronunciationCard && (isMobile || isTablet);
  const heroStyle = {
    ...styles.hero,
    ...(isMissionExperience
      ? {
          background: "linear-gradient(145deg, #173f43 0%, #285e5b 58%, #5a3d71 100%)",
          border: "1px solid rgba(244, 201, 93, 0.72)",
          color: "#fffaf0",
        }
      : {}),
    padding: isMissionExperience
      ? (isMobile ? "12px 14px 14px" : "18px 24px 22px")
      : compactPracticeHeader
        ? (isMobile ? "7px 10px" : "10px 18px")
        : isMobile ? "14px 18px" : "20px 30px 22px",
    borderRadius: isMobile ? "18px" : styles.hero.borderRadius,
    maxWidth: "100%",
    minWidth: 0,
    width: isMissionExperience || compactPracticeHeader ? "100%" : isMobile ? "100%" : isTablet ? "82%" : "64%",
    justifySelf: "center",
    textAlign: "center",
  };
  const boardStyle = {
    ...styles.board,
    ...(isMissionExperience
      ? {
          background: "linear-gradient(180deg, #fffdf7 0%, #fff7e6 100%)",
          border: "1px solid rgba(218, 178, 119, 0.72)",
        }
      : {}),
    padding: isMobile ? (isPronunciationCard ? "8px" : "12px") : styles.board.padding,
    borderRadius: isMobile ? "18px" : styles.board.borderRadius,
    maxWidth: "100%",
    minWidth: 0,
  };
  const missionTileGridColumns = isMobile
    ? "repeat(2, minmax(0, 1fr))"
    : "repeat(auto-fit, minmax(132px, 1fr))";
  const choiceGridStyle = {
    ...styles.choiceGrid,
    gridAutoRows: currentCard.options.every((option) => !option.image_url) ? "1fr" : undefined,
    gridTemplateColumns: isSingleOptionCard
      ? "minmax(0, 720px)"
      : useCompactCompletionTiles
        ? "repeat(3, minmax(0, 1fr))"
      : isFourOptionCard
        ? "repeat(2, minmax(0, 1fr))"
        : isMobile
          ? "1fr"
          : styles.choiceGrid.gridTemplateColumns,
    justifyContent: isSingleOptionCard ? "center" : undefined,
    gap: compactWrittenRecognitionChoices ? "8px" : useCompactCompletionTiles
      ? (isMobile ? "8px" : "12px")
      : isPronunciationCard && isMobile
        ? "10px"
        : isFourOptionCard
          ? (isMobile ? "8px" : "12px")
          : styles.choiceGrid.gap,
    ...(isMissionTileCard
      ? {
          gridTemplateColumns: missionTileGridColumns,
          margin: "0 auto",
          maxWidth: "620px",
          minWidth: 0,
          width: "100%",
        }
      : {}),
  };
  const centeredThirdOptionStyle = {
    gridColumn: "1 / -1",
    width: "calc((100% - 18px) / 2)",
    justifySelf: "center",
  };
  const responsiveImageStyle = {
    ...styles.image,
    height: useThreeByTwoOptionMedia
      ? "auto"
      : isPronunciationCard && isMobile
      ? "min(25vh, 180px)"
      : isSingleOptionCard
        ? isMobile
          ? "min(48vh, 320px)"
          : isTablet
            ? "400px"
            : "460px"
      : isFourOptionCard
      ? isMobile
        ? "min(24vh, 150px)"
        : isTablet
          ? "160px"
          : "176px"
      : isMobile
        ? "min(36vh, 240px)"
        : isTablet
          ? "340px"
      : styles.image.height,
    ...(useThreeByTwoOptionMedia
      ? { aspectRatio: "3 / 2", objectFit: "cover" }
      : {}),
    ...(fitWrittenRecognition && writtenMediaHeight !== null
      ? { height: writtenMediaHeight, aspectRatio: "auto", objectFit: "contain" }
      : {}),
  };
  const correctContrastPrompt =
    lastResult === "correct" &&
    currentCard?.stage === "Recognize" &&
    !isWrittenRecognize(currentCard) &&
    Boolean(currentCard?.answer_audio_text?.trim()) &&
    currentCard?.answer_audio_text?.trim() !== cardPromptText.trim() &&
    /\b(?:is|are) not\b/i.test(cardPromptText)
      ? currentCard.answer_audio_text.trim()
      : "";
  const titleStyle = {
    margin: compactPracticeHeader ? 0 : "6px 0 0",
    fontSize: compactPracticeHeader
      ? isMobile
        ? "1.02rem"
        : "1.22rem"
      : correctContrastPrompt
        ? isMobile
          ? "1.08rem"
          : "clamp(1.25rem, 1.8vw, 1.72rem)"
        : isMobile
          ? "1.42rem"
          : "clamp(1.65rem, 2.35vw, 2.32rem)",
    lineHeight: 1.12,
    letterSpacing: 0,
    whiteSpace: "pre-line",
  };
  const newWordHighlightStyle = {
    display: "inline-block",
    margin: "0 0.08em",
    padding: isMobile ? "0.02em 0.14em" : "0.03em 0.16em",
    borderRadius: "0.34em",
    background: "rgba(244, 201, 93, 0.34)",
    boxShadow: "inset 0 -0.18em 0 rgba(233, 111, 66, 0.22)",
    color: "#8a4f00",
    fontWeight: 950,
  };
  const conceptFocusStyle = {
    ...newWordHighlightStyle,
    fontSize: "1.18em",
    lineHeight: 0.9,
  };
  const sloganStyle = {
    ...titleStyle,
    margin: "4px 0 0",
    fontSize: isMobile ? "1.16rem" : "clamp(1.25rem, 1.8vw, 1.78rem)",
    lineHeight: 1.14,
    fontFamily: '"Arial Rounded MT Bold", "Trebuchet MS", Arial, sans-serif',
    color: "#17373b",
    textShadow: "0 2px 0 #fff3d9, 0 5px 12px rgba(92, 61, 22, 0.18)",
  };
  const mobileSummaryStyle = {
    background: "var(--surface)",
    border: "1px solid var(--line)",
    borderRadius: "20px",
    padding: "16px 18px",
    boxShadow: "0 12px 30px rgba(22, 33, 39, 0.06)",
    display: "grid",
    gap: "12px",
  };
  const pronunciationCue = isPronunciationRecording
    ? { color: "var(--muted)", isActive: true }
    : { color: "var(--muted)", isActive: false };

  const renderHighlightedTitle = (text) => {
    const selectedLabels = optionLabelsForIds(
      currentCard,
      selectedOptionIds.length
        ? selectedOptionIds
        : selectedOptionId
          ? [selectedOptionId]
          : []
    );
    const displayText = correctContrastPrompt || (
      currentCard?.stage === "Use" && selectedLabels.length
        ? fillCompletionPrompt(text, selectedLabels)
        : text
    );
    const focusWordsByStage = {
      "More People": new Set(["and", "are"]),
      "New Grammar": new Set(["not"]),
      Grammar: new Set(["is", "are"]),
      Use: new Set(selectedLabels.flatMap((label) => label.toLowerCase().match(/[a-z']+/g) || [])),
    };
    const focusWords = focusWordsByStage[currentCard?.stage];
    if (!displayText) return displayText;
    return vocabularyParts(displayText, activeLesson.vocabulary || []).map(({ text: part, highlighted }, index) => {
      const normalizedPart = part.toLowerCase();
      const isNotConceptFocus = activeLesson?.id === "lesson-7-is-are-not" && normalizedPart === "not";
      if (highlighted) {
        return (
          <span
            className={currentCard?.stage === "Learn" ? "new-vocabulary-intro" : undefined}
            key={`${cardIndex}-${part}-${index}`}
            style={isNotConceptFocus ? conceptFocusStyle : newWordHighlightStyle}
          >
            {part}
          </span>
        );
      }
      if (isNotConceptFocus) {
        return (
          <span key={`${part}-${index}`} style={conceptFocusStyle}>
            {part}
          </span>
        );
      }
      if (focusWords?.has(normalizedPart)) {
        return (
          <span key={`${part}-${index}`} style={newWordHighlightStyle}>
            {part}
          </span>
        );
      }
      return part;
    });
  };
  const renderVocabulary = (text, disabled = false) => disabled ? text : vocabularyParts(text, activeLesson.vocabulary || []).map((part, index) =>
    part.highlighted ? <span key={index} style={{ color: NEW_VOCABULARY_COLOR, fontWeight: 900 }}>{part.text}</span> : part.text);
  const renderListeningCue = () => (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: isMobile ? "6px" : "12px",
        color: pronunciationCue.color,
        fontWeight: 800,
        minHeight: isMobile ? 20 : 28,
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: isMobile ? 14 : 18,
          height: isMobile ? 14 : 18,
          borderRadius: "999px",
          background: pronunciationCue.color,
          boxShadow: `0 0 0 ${isMobile ? 6 : 8}px rgba(94, 109, 115, 0.14)`,
          animation: pronunciationCue.isActive ? "listeningPulse 850ms ease-in-out infinite" : "none",
          flex: "0 0 auto",
        }}
      />
      <div style={{ display: "flex", alignItems: "center", gap: isMobile ? 2 : 3, height: isMobile ? 18 : 22 }} aria-hidden="true">
        {[0, 1, 2, 3].map((bar) => (
          <span
            key={bar}
            style={{
              width: isMobile ? 4 : 5,
              height: isMobile ? 16 : 20,
              borderRadius: "999px",
              background: pronunciationCue.color,
              transformOrigin: "center",
              opacity: pronunciationCue.isActive ? 1 : 0.25,
              animation: pronunciationCue.isActive ? `listeningBar 620ms ease-in-out ${bar * 90}ms infinite` : "none",
            }}
          />
        ))}
      </div>
    </div>
  );
  const playPronunciationModel = (text, optionId = activePronunciationOption?.id) => {
    const turns = cardAudioTurnSequence(currentCard, "prompt");
    if (currentCard?.audio_turns?.length) {
      if (!turns) {
        console.info("Course audio turn contract rejected", currentCard.prompt);
        return 0;
      }
      return playCourseTurnSequence(turns, {
        voiceMode: "prompt",
        onEnd: () => setModelSpeechPart(null),
      });
    }
    const asset = cardAudioAsset(currentCard, {
      text,
      mode: "pronunciation_slow",
      variant: "split-ing",
    });
    return speakText(text, {
      audioAssetId: asset?.id || MISSING_CARD_AUDIO_ASSET_ID,
      voiceMode: "prompt",
      wordByWord: true,
      splitIngWords: true,
      repeatFullAfter: false,
      wordPauseMs: 220,
      wordPartPauseMs: 140,
      rate: 0.62,
      onPartStart: (part) => setModelSpeechPart({ ...part, optionId }),
      onEnd: () => setModelSpeechPart(null),
    });
  };
  const renderPronunciationWord = (
    word,
    index,
    spokenWordIndex,
    summary = pronunciationSummary,
    result = pronunciationResult,
    options = {}
  ) => {
    const { optionId = activePronunciationOption?.id, interactive = false } = options;
    const wordScore = findWordScore(summary, word);
    const qualityScore = wordScore?.quality_score;
    const hasGrading = Boolean(result);
    const attemptAccepted = hasGrading ? getPronunciationOutcome(summary, activeLesson.level, result).accepted : false;
    const thresholds = pronunciationThresholds(activeLesson.level);
    const wordErrorType = String(wordScore?.error_type || "").toLowerCase();
    const hasWordScores = Boolean(summary?.wordScores?.length);
    const isGoodFinalWord = hasGrading
      && wordErrorType !== "omission"
      && (typeof qualityScore === "number"
        ? qualityScore >= thresholds.greenWord
        : !hasWordScores && attemptAccepted);
    const isSpokenWord =
      !hasGrading &&
      isPronunciationRecording &&
      optionId === activePronunciationOption?.id &&
      spokenWordIndex < pronunciationSpokenWordCount;
    const isCurrentSpokenWord =
      isSpokenWord && spokenWordIndex === pronunciationSpokenWordCount - 1;
    const tokenBackground = hasGrading
      ? isGoodFinalWord ? "#dff4e7" : "#fff2cf"
      : isCurrentSpokenWord
        ? "#d9eef5"
        : isSpokenWord
          ? "#edf7f9"
          : "#fffdf9";
    const tokenColor = hasGrading ? isGoodFinalWord ? "#17623f" : "#8a5b10" : options.highlighted ? NEW_VOCABULARY_COLOR : isSpokenWord ? "#176777" : "transparent";
    const tokenBorder = hasGrading
      ? isGoodFinalWord ? "rgba(47, 143, 98, 0.5)" : "rgba(191, 114, 0, 0.52)"
      : isSpokenWord
        ? "rgba(23, 103, 119, 0.42)"
        : "rgba(36, 51, 58, 0.1)";
    const tokenShadow = isCurrentSpokenWord
        ? "0 0 0 3px rgba(23, 103, 119, 0.16)"
        : "none";

    const tokenStyle = {
      display: "inline-flex",
      alignItems: "center",
      border: `1px solid ${tokenBorder}`,
      borderRadius: hasGrading ? "8px" : "14px",
      background: tokenBackground,
      color: tokenColor,
      padding: hasGrading ? "4px 7px" : isMobile ? "6px 9px" : "8px 12px",
      fontSize: hasGrading ? 13 : isMobile ? 18 : 24,
      fontWeight: 800,
      lineHeight: 1,
      boxShadow: tokenShadow,
    };
    const tokenTitle = hasGrading
      ? `${word}: ${isGoodFinalWord ? "bien" : "necesita mejorar"}`
      : `Escuchar ${word}`;

    if (interactive) {
      return (
        <button
          key={`${word}-${index}`}
          type="button"
          style={{
            ...tokenStyle,
            cursor: "pointer",
            appearance: "none",
            fontFamily: "inherit",
          }}
          title={tokenTitle}
          aria-label={`Escuchar ${word}`}
          onClick={(event) => {
            event.stopPropagation();
            playPronunciationModel(word, optionId);
          }}
        >
          {word}
        </button>
      );
    }

    return (
      <span key={`${word}-${index}`} style={tokenStyle} title={tokenTitle}>
      {word}
      </span>
    );
  };
  const renderPronunciationPhrase = (
    phrase = activePronunciationPrompt,
    summary = pronunciationSummary,
    result = pronunciationResult,
    options = {}
  ) => {
    let spokenWordIndex = 0;

    return vocabularyParts(phrase, activeLesson.vocabulary || []).map(({ text: part, highlighted }, index) => {
      if (!/[A-Za-z]+/.test(part)) {
        return <span key={`${part}-${index}`}>{part}</span>;
      }

      const renderedWord = renderPronunciationWord(part, index, spokenWordIndex, summary, result, { ...options, highlighted });
      spokenWordIndex += 1;
      return renderedWord;
    });
  };
  const renderLivePronunciationSyllableProgress = () => (
    <div
      aria-live="polite"
      style={{ display: "flex", flexWrap: "wrap", gap: 4, width: "100%" }}
    >
      {pronunciationTargetSyllables.map((syllable) => {
        const recognized = pronunciationRecognizedSyllableSet.has(syllable.key);
        return (
          <span
            key={syllable.key}
            aria-label={`${syllable.label}, ${recognized ? "reconocida" : "pendiente"}`}
            style={{
              border: `1.5px solid ${recognized ? "#2f8f62" : "#b8c3c8"}`,
              borderRadius: 7,
              background: recognized ? "#dff4e7" : "#fff",
              color: recognized ? "#17623f" : "#64747b",
              fontSize: 12,
              fontWeight: 900,
              padding: "3px 7px",
            }}
          >
            {syllable.label}
          </span>
        );
      })}
    </div>
  );
  const renderEmptyPronunciationPhrase = (phrase, options = {}) => {
    const { optionId = activePronunciationOption?.id, interactive = false } = options;
    return vocabularyParts(phrase, activeLesson.vocabulary || []).map(({ text: part, highlighted }, index) => {
      if (!/[A-Za-z]+/.test(part)) {
        return <span key={`${part}-${index}`}>{part}</span>;
      }

      const emptyTokenStyle = {
        display: "inline-flex",
        alignItems: "center",
        border: "1px solid rgba(36, 51, 58, 0.12)",
        borderRadius: "12px",
        background: "#fffdf9",
        color: "transparent",
        padding: isMobile ? "5px 8px" : "7px 10px",
        fontSize: isMobile ? 16 : 20,
        fontWeight: 800,
        lineHeight: 1,
        userSelect: "none",
      };

      if (interactive) {
        return (
          <button
            key={`${part}-${index}`}
            type="button"
            style={{
              ...emptyTokenStyle,
              appearance: "none",
              fontFamily: "inherit",
              cursor: "pointer",
            }}
            title={`Escuchar ${part}`}
            aria-label={`Escuchar ${part}`}
            onClick={(event) => {
              event.stopPropagation();
              playPronunciationModel(part, optionId);
            }}
          >
            {part}
          </button>
        );
      }

      return (
        <span key={`${part}-${index}`} style={emptyTokenStyle}>
          {part}
        </span>
      );
    });
  };
  const renderPronunciationPromptHeader = (phrase, optionId, isActive) => {
    const activePart = isActive && modelSpeechPart?.optionId === optionId ? modelSpeechPart : null;

    return vocabularyParts(phrase, activeLesson.vocabulary || []).map(({ text: part, highlighted }, index) => {
      if (!/[A-Za-z]+/.test(part)) {
        return <span key={`${part}-${index}`}>{part}</span>;
      }

      const normalizedWord = part.toLowerCase();
      const normalizedActiveWord = activePart?.word?.toLowerCase();
      const normalizedActiveText = activePart?.text?.toLowerCase();
      const ingParts = ING_PRONUNCIATION_PARTS[normalizedWord];
      const shouldHighlightWhole = normalizedActiveText === normalizedWord || normalizedActiveWord === normalizedWord && !ingParts;
      const activePartIndex = ingParts && normalizedActiveWord === normalizedWord && normalizedActiveText
        ? normalizedWord.indexOf(normalizedActiveText)
        : -1;

      if (activePartIndex >= 0) {
        const before = part.slice(0, activePartIndex);
        const middle = part.slice(activePartIndex, activePartIndex + normalizedActiveText.length);
        const after = part.slice(activePartIndex + normalizedActiveText.length);

        return (
          <span key={`${part}-${index}`}>
            {before}
            <span
              style={{
                background: "#fff1c7",
                borderRadius: "8px",
                padding: "0 3px",
                color: "#7a4d00",
              }}
            >
              {middle}
            </span>
            {after}
          </span>
        );
      }

      return (
        <span
          key={`${part}-${index}`}
          style={
            shouldHighlightWhole
              ? {
                  background: "#fff1c7",
                  borderRadius: "8px",
                  padding: "0 3px",
                  color: "#7a4d00",
                }
              : undefined
          }
        >
          {part}
        </span>
      );
    });
  };
  const renderMouthCoach = (summary = pronunciationSummary) => {
    const type = getMouthCoachType(summary);
    const coach = mouthCoachConfig(type);
    const duration = "1.8s";

    return (
      <div
        style={{
          border: "1px solid rgba(218, 178, 119, 0.55)",
          borderRadius: "14px",
          background: "linear-gradient(135deg, #fff8e8, #fffdf9)",
          padding: isMobile ? "9px" : "12px",
          display: "grid",
          gap: isMobile ? 7 : 9,
          minWidth: isMobile ? "100%" : 300,
          flex: isMobile ? "1 1 100%" : "0 1 330px",
        }}
      >
        <div style={{ display: "grid", gap: 2 }}>
          <div style={{ fontSize: isMobile ? 13 : 14, fontWeight: 900, color: "#7a4d00" }}>{coach.title}</div>
          <div style={{ fontSize: isMobile ? 12 : 13, color: "var(--muted)", lineHeight: 1.25 }}>{coach.cue}</div>
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: isMobile ? "1fr" : "minmax(180px, 1fr) 92px",
            alignItems: "center",
            gap: isMobile ? 8 : 10,
          }}
        >
          <svg
            viewBox="0 0 220 150"
            width="100%"
            height={isMobile ? 128 : 142}
            role="img"
            aria-label={`${coach.title}: animacion de labios, dientes y lengua`}
            style={{ display: "block", maxWidth: 260, justifySelf: "center" }}
          >
            <defs>
              <radialGradient id={`mouthGlow-${type}`} cx="50%" cy="42%" r="65%">
                <stop offset="0%" stopColor="#fff2ec" />
                <stop offset="100%" stopColor="#f5b0a9" />
              </radialGradient>
              <linearGradient id={`tongueGrad-${type}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f58a91" />
                <stop offset="100%" stopColor="#d84f61" />
              </linearGradient>
            </defs>

            <rect x="9" y="9" width="202" height="132" rx="24" fill="#fffaf1" stroke="rgba(218,178,119,0.45)" />
            <g transform="translate(4 4)">
              <ellipse cx="102" cy="73" rx="70" ry="38" fill={`url(#mouthGlow-${type})`} stroke="#d87477" strokeWidth="3">
                <animate attributeName="rx" values={coach.lipRx} dur={duration} repeatCount="indefinite" />
                <animate attributeName="ry" values={coach.lipRy} dur={duration} repeatCount="indefinite" />
              </ellipse>
              <ellipse cx="102" cy="73" rx="44" ry="20" fill="#382428">
                <animate attributeName="rx" values={coach.mouthRx} dur={duration} repeatCount="indefinite" />
                <animate attributeName="ry" values={coach.mouthRy} dur={duration} repeatCount="indefinite" />
              </ellipse>

              <path d="M61 63 Q102 48 143 63 L137 74 Q102 67 67 74 Z" fill="#fffdf9" stroke="#e8ded1" strokeWidth="1.5" />
              <path d="M67 91 Q102 104 137 91 L132 99 Q102 112 72 99 Z" fill="#fff8ee" opacity="0.92" />

              <g>
                <animateTransform
                  attributeName="transform"
                  type="translate"
                  values={coach.tongueMove}
                  dur={duration}
                  repeatCount="indefinite"
                />
                <path
                  d="M57 88 C73 68 91 65 105 73 C121 82 135 83 148 88 C136 113 73 113 57 88 Z"
                  fill={`url(#tongueGrad-${type})`}
                  stroke="#bd3f52"
                  strokeWidth="2"
                />
                <path d="M75 91 C91 101 116 101 132 91" fill="none" stroke="#f7a2a8" strokeWidth="4" strokeLinecap="round" opacity="0.8" />
              </g>

              <path d="M100 50 L107 50 L107 98 L100 98 Z" fill="#f58a91" opacity="0.1">
                <animate attributeName="opacity" values={coach.tongueTipOpacity} dur={duration} repeatCount="indefinite" />
              </path>

              <path d={coach.arrow} fill="none" stroke="#00866f" strokeWidth="4" strokeLinecap="round" opacity="0.8" />
              <path d="M119 55 L129 52 L125 63" fill="none" stroke="#00866f" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" opacity="0.8" />
            </g>
          </svg>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: isMobile ? "repeat(3, 1fr)" : "1fr",
              gap: 6,
            }}
          >
            {coach.steps.map((step, index) => (
              <div
                key={step}
                style={{
                  borderRadius: "999px",
                  background: index === 1 ? "#dff6e9" : "#fff",
                  border: "1px solid rgba(36, 51, 58, 0.12)",
                  color: index === 1 ? "var(--green)" : "var(--muted)",
                  padding: isMobile ? "6px 7px" : "7px 9px",
                  textAlign: "center",
                  fontSize: isMobile ? 10 : 11,
                  fontWeight: 900,
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                }}
              >
                {step}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  useEffect(() => {
    if (testMode) {
      return;
    }

    if (typeof window === "undefined") {
      return;
    }

    try {
      if (accountProfile) {
        setDraftProfile(accountProfile); setLoginName(accountProfile.displayName || '');
        setProfileLoaded(true); return;
      }
      const storedProfile = window.localStorage.getItem(PROFILE_STORAGE_KEY);
      if (storedProfile) {
        const parsedProfile = JSON.parse(storedProfile);
        setDraftProfile(parsedProfile);
        setLoginName(parsedProfile.displayName || "");
      }
    } catch (error) {
      console.error("Could not load stored profile", error);
    } finally {
      setProfileLoaded(true);
    }
  }, [testMode, accountProfile]);

  useEffect(() => {
    setActiveLesson(lesson);
  }, [lesson]);

  useLayoutEffect(() => {
    if (!started || typeof window === "undefined") return;
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [activeLesson.id, started]);

  useEffect(() => {
    if (testMode || !profileLoaded || !profile || profile.userId) {
      return;
    }

    let isActive = true;

    saveLearnerProfile(profile)
      .then((savedUser) => {
        if (!isActive) {
          return;
        }

        const nextProfile = {
          ...profile,
          userId: savedUser.id,
          displayName: savedUser.display_name,
        };
        window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(nextProfile));
        setProfile(nextProfile);
        setDraftProfile(nextProfile);
      })
      .catch((error) => console.error("Could not register existing learner profile", error));

    return () => {
      isActive = false;
    };
  }, [profile, profileLoaded, testMode]);

  const persistResult = useCallback(async (next) => {
    lessonResultRef.current = next;
    setLessonResult(next);
    setResultSaving(true);
    setResultError("");
    try {
      if (!testMode) await lessonResults.save(next);
      if (!testMode && profile?.userId) void syncLocalLessonResults(profile.userId).catch(() => undefined);
      return true;
    } catch {
      setResultError("No pudimos guardar tu progreso. Intenta guardarlo de nuevo.");
      return false;
    } finally { setResultSaving(false); }
  }, [profile?.userId, testMode]);

  const completeScoredCard = useCallback((awardInitialPoint, accepted = true) => {
    if (completedCardsRef.current.has(cardIndex)) return;
    completedCardsRef.current.add(cardIndex);
    if (reviewQueue.length && lessonResultRef.current) {
      if (accepted) void persistResult(recoverLessonCard(lessonResultRef.current, cardIndex));
    } else if (awardInitialPoint && !earnedCardsRef.current.has(cardIndex)) {
      earnedCardsRef.current.add(cardIndex);
      setScore((current) => current + 1);
    }
  }, [cardIndex, persistResult, reviewQueue.length]);

  useEffect(() => {
    if (started && pronunciationResult && !pronunciationOutcome.accepted && !wrongAttempts[cardIndex]) {
      setWrongAttempts((current) => ({ ...current, [cardIndex]: true }));
    }
  }, [cardIndex, pronunciationOutcome.accepted, pronunciationResult, started, wrongAttempts]);

  const resumeKey = `spanglish-lesson-resume-v1:${progressScope(profile?.userId || profile?.displayName || 'qa')}:${activeLesson.id}`;
  useEffect(() => {
    if (testMode || !started || !lessonSessionId) return;
    try {
      window.localStorage.setItem(resumeKey, JSON.stringify({
        cardCount: activeLesson.cards.length, contentRevision: activeLesson.content_revision,
        cardIndex, furthestCardIndex: cardIndex, score, sessionId: lessonSessionId,
        completionPending: isComplete, completedCards: [...completedCardsRef.current],
        earnedCards: [...earnedCardsRef.current], attemptedCards: [],
        wrongCards: Object.keys(wrongAttempts).filter((key) => wrongAttempts[key]).map(Number),
        ...(reviewQueue.length ? { reviewQueue, resultId: lessonResultRef.current?.id } : {}),
      }));
      if (accountProfile) void accountCheckpoints.save(progressScope(profile.userId), activeLesson.id,
        JSON.parse(window.localStorage.getItem(resumeKey))).then(() => scheduleAccountSync())
        .catch(() => setResultError('No pudimos guardar tu progreso. Inténtalo otra vez.'));
    } catch { setResultError("No pudimos guardar tu progreso en este navegador."); }
  }, [activeLesson, cardIndex, isComplete, lessonSessionId, resumeKey, reviewQueue, score, started, testMode, wrongAttempts]);

  useEffect(() => {
    if (testMode || !profile?.userId) return;
    const sync = () => { if (!document.hidden) void syncLocalLessonResults(profile.userId).catch(() => undefined); };
    sync();
    window.addEventListener("online", sync);
    document.addEventListener("visibilitychange", sync);
    return () => { window.removeEventListener("online", sync); document.removeEventListener("visibilitychange", sync); };
  }, [profile?.userId, testMode]);

  const resetProgress = () => {
    stopPronunciationCapture();
    stopUiSfx();
    setCardIndex(0);
    setScore(0);
    earnedCardsRef.current = new Set();
    completedCardsRef.current = new Set();
    pronunciationRejectedRef.current = new Set();
    lessonResultRef.current = null;
    setLessonResult(null);
    setReviewQueue([]);
    setShowGoodbye(false);
    setCelebrateResult(false);
    setMissionCompletionAcknowledged(false);
    setResultError("");
    setWrongAttempts({});
    setSelectedOptionId(null);
    setSelectedOptionIds([]);
    setLastResult(null);
    setIsComplete(false);
    setLessonSessionId(null);
    setAutoAdvanceDelayMs(700);
    setMissionIntroComplete(false);
    setMissionIntroReady(false);
    setMissionInstructionReady(false);
    setMissionSpeechReady(false);
    missionIntroPlaybackKeyRef.current = "";
    missionInstructionPlaybackKeyRef.current = "";
    resetPronunciationPractice();
  };

  const goToLessons = () => {
    resetProgress();
    setStarted(false);
  };

  const confirmLessonExit = () => {
    if (window.confirm('¿Quieres salir de la lección y volver a Inicio?')) {
      goToLessons();
    }
  };

  const goToPublicHome = () => {
    setIsCreatingProfile(false);
    setProfileSaveError("");
  };

  const resetPronunciationPractice = () => {
    setPronunciationStatus("Getting ready...");
    setIsPronunciationRecording(false);
    setIsPronunciationScoring(false);
    setPronunciationResult(null);
    setPronunciationError("");
    setPronunciationNoSpeechFailure(false);
    setPronunciationAttempt(0);
    setPronunciationSpokenWordCount(0);
    setPronunciationRecognizedSyllableKeys([]);
    setActivePronunciationOptionIndex(0);
    setCompletedPronunciationOptions([]);
    setCompletedPronunciationResults({});
    setModelSpeechPart(null);
    pronunciationCardKeyRef.current = "";
    pronunciationFeedbackCueKeyRef.current = "";
    pronunciationChunksRef.current = [];
    pronunciationNoSpeechRoundRef.current = 0;
  };

  const clearPronunciationMonitoring = () => {
    if (pronunciationMonitorRef.current) {
      window.cancelAnimationFrame(pronunciationMonitorRef.current);
      pronunciationMonitorRef.current = null;
    }
    if (pronunciationStartTimeoutRef.current) {
      window.clearTimeout(pronunciationStartTimeoutRef.current);
      pronunciationStartTimeoutRef.current = null;
    }
    if (pronunciationTimeoutRef.current) {
      window.clearTimeout(pronunciationTimeoutRef.current);
      pronunciationTimeoutRef.current = null;
    }
    if (pronunciationAudioContextRef.current) {
      pronunciationAudioContextRef.current.close().catch(() => {});
      pronunciationAudioContextRef.current = null;
    }
    if (pronunciationRecognitionRef.current) {
      pronunciationRecognitionRef.current.onresult = null;
      pronunciationRecognitionRef.current.onerror = null;
      pronunciationRecognitionRef.current.onend = null;
      try {
        pronunciationRecognitionRef.current.stop();
      } catch (error) {
        // Recognition may already be stopped.
      }
      pronunciationRecognitionRef.current = null;
    }
    if (azurePronunciationRecognizerRef.current) {
      try {
        azurePronunciationRecognizerRef.current.close();
      } catch (error) {
        // The recognizer may already be closed.
      }
      azurePronunciationRecognizerRef.current = null;
    }
  };

  const stopPronunciationCapture = ({ shouldScore = false } = {}) => {
    pronunciationShouldScoreRef.current = shouldScore;
    clearPronunciationMonitoring();
    if (pronunciationRecorderRef.current && pronunciationRecorderRef.current.state !== "inactive") {
      pronunciationRecorderRef.current.stop();
    }
    pronunciationRecorderRef.current = null;
    if (pronunciationStreamRef.current) {
      pronunciationStreamRef.current.getTracks().forEach((track) => track.stop());
      pronunciationStreamRef.current = null;
    }
  };

  const handlePronunciationNoSpeech = () => {
    if (tutor.visibleRef.current) return;
    pronunciationNoSpeechRoundRef.current += 1;
    setPronunciationAttempt((current) => Math.max(0, current - 1));
    setPronunciationResult(null);
    setIsPronunciationRecording(false);
    setIsPronunciationScoring(false);
    setPronunciationStatus("No puedo escucharte.");
    if (isMissionExperience) {
      playUiSfx("tryAgain", { debounceMs: 280, volume: 0.48 });
    }

    if (pronunciationNoSpeechRoundRef.current >= MAX_NO_SPEECH_ROUNDS) {
      setPronunciationNoSpeechFailure(true);
      setPronunciationError("No puedo escucharte.");
      return;
    }

    setPronunciationNoSpeechFailure(false);
    setPronunciationError("");
    pronunciationStartTimeoutRef.current = window.setTimeout(() => {
      void beginPronunciationRecordingRef.current?.({
        isRetry: true,
        preserveNoSpeechRounds: true,
      });
    }, NO_SPEECH_REPLAY_DELAY_MS);
  };

  useEffect(() => {
    if (!started || showHelp || tutor.visible || lastResult !== "correct" || isMissionDecision
        || (currentCard?.success_audio_turns?.length && constructionReplyState !== "complete")) {
      return undefined;
    }

    const timeoutId = window.setTimeout(() => {
      if (tutor.visibleRef.current) return;
      const nextIndex = reviewQueue.length ? reviewQueue[reviewQueue.indexOf(cardIndex) + 1] : cardIndex + 1;
      if (nextIndex === undefined || nextIndex >= totalCards) {
        setCelebrateResult(true);
        setIsComplete(true);
      } else {
        startPageTurn(1, () => {
          setCardIndex(nextIndex);
          setSelectedOptionId(null);
          setSelectedOptionIds([]);
          setLastResult(null);
        });
        return;
      }
      setSelectedOptionId(null);
      setSelectedOptionIds([]);
      setLastResult(null);
    }, autoAdvanceDelayMs);

    return () => window.clearTimeout(timeoutId);
  }, [autoAdvanceDelayMs, cardIndex, lastResult, showHelp, tutor.visible, started, startPageTurn, totalCards, reviewQueue, isMissionDecision, currentCard?.success_audio_turns, constructionReplyState]);

  useEffect(() => {
    resetPronunciationPractice();
    spokenPromptKeyRef.current = "";
    courseTurnRunRef.current += 1;
    stopSpeech();
    setActiveTurnImageUrl(null);
    setPlayingVisualTurn(null);
    setMissionInstructionReady(false);
    setMissionSpeechReady(false);
    missionInstructionPlaybackKeyRef.current = "";

    return () => {
      stopPronunciationCapture();
    };
  }, [activeLesson.id, cardIndex, stopSpeech]);

  useEffect(() => {
    if (
      !started
      || !isMissionGameExperience
      || missionIntroComplete
      || isComplete
    ) {
      return;
    }
    const introKey = `${activeLesson.id}:${activeLesson.content_revision}`;
    if (missionIntroPlaybackKeyRef.current === introKey) return;
    missionIntroPlaybackKeyRef.current = introKey;
    const timeoutId = window.setTimeout(playMissionIntroNarration, 180);
    return () => window.clearTimeout(timeoutId);
  }, [
    activeLesson.content_revision,
    activeLesson.id,
    isComplete,
    isMissionGameExperience,
    missionIntroComplete,
    playMissionIntroNarration,
    started,
  ]);

  useEffect(() => {
    if (
      !started
      || !isMissionGameExperience
      || !missionIntroComplete
      || isComplete
      || isPageTurning
      || !currentCard?.mission_game
    ) {
      return;
    }
    const instructionKey = `${activeLesson.id}:${activeLesson.content_revision}:${currentCard.slide_id}`;
    if (tutor.visible || decisionHelpPaused || !helpDocumentVisible) { missionInstructionPlaybackKeyRef.current = ""; return; }
    if (isMissionDecision && lastResult === "correct") return;
    if (missionInstructionPlaybackKeyRef.current === instructionKey) return;
    missionInstructionPlaybackKeyRef.current = instructionKey;
    const timeoutId = window.setTimeout(() => playMissionDirections(missionCuePosition.current.card === currentCard.slide_id ? missionCuePosition.current.index : 0), 180);
    return () => window.clearTimeout(timeoutId);
  }, [
    activeLesson.content_revision,
    activeLesson.id,
    currentCard,
    isComplete,
    isMissionGameExperience,
    isPageTurning,
    missionIntroComplete,
    tutor.visible,
    helpDocumentVisible,
    decisionHelpPaused,
    isMissionDecision,
    lastResult,
    playMissionDirections,
    started,
  ]);

  useEffect(() => {
    if (tutor.visible) return;
    if (
      (!isRecognitionLesson && !isWrittenRecognize(currentCard) && !replyImage && !cardPromptHasVisualBlank && !currentCard?.audio_turns?.length)
      || isPronunciationCard
      || isMissionGameExperience
      || isPageTurning
      || !started
      || isComplete
      || !currentCard
      || lastResult !== null
    ) {
      return undefined;
    }

    const promptKey = `${activeLesson.id}-${cardIndex}-${currentCard.prompt}`;
    if (spokenPromptKeyRef.current === promptKey) {
      return undefined;
    }
    spokenPromptKeyRef.current = promptKey;

    const timeoutId = window.setTimeout(() => {
      if (cardPromptText.trim()) {
        const turns = cardAudioTurnSequence(currentCard, "prompt");
        if (currentCard.audio_turns?.length) {
          if (turns) {
            playCourseTurnSequence(turns, { voiceMode: cardPromptVoiceMode, onEnd: () => setHelpAudioReadyKey(helpCardKey) });
          } else {
            console.info("Course audio turn contract rejected", currentCard.prompt);
          }
        } else {
          if (replyImage) {
            setActiveTurnImageUrl(null);
            setReplyImageAttempt((attempt) => attempt + 1);
          }
          speakText(cardPromptText, {
            audioAssetId: cardAudioAsset(currentCard, { purpose: "prompt" })?.id || MISSING_CARD_AUDIO_ASSET_ID,
            voiceMode: cardPromptVoiceMode,
            completionFullText: cardCompletionFullText,
            completionBlankText: cardCompletionBlankText,
            onEnd: () => setHelpAudioReadyKey(helpCardKey),
            onAudioCompleted: () => { if (replyImage) setActiveTurnImageUrl(replyImage); },
          });
        }
      }
    }, 120);

    return () => window.clearTimeout(timeoutId);
  }, [
    helpCardKey,
    replyImage,
    activeLesson.id,
    cardIndex,
    cardPromptText,
    cardPromptVoiceMode,
    cardCompletionBlankText,
    cardCompletionFullText,
    cardPromptHasVisualBlank,
    currentCard,
    isComplete,
    isMissionGameExperience,
    isPageTurning,
    isPronunciationCard,
    isRecognitionLesson,
    lastResult,
    playCourseTurnSequence,
    speakText,
    started,
    tutor.visible,
  ]);

  useEffect(() => {
    if (!started || isComplete || !activeLesson.cards?.length) {
      return;
    }

    const cardsToPreload = activeLesson.cards.slice(cardIndex, cardIndex + COURSE_AUDIO_PRELOAD_AHEAD);
    const audioItems = cardsToPreload.flatMap((card) => card.audio_assets || []);

    audioItems.forEach((item) => {
      const key = item.id;
      if (preloadedAudioKeysRef.current.has(key)) {
        return;
      }
      preloadedAudioKeysRef.current.add(key);
      preloadCourseAudio({
        assetId: item.id,
        text: item.text,
        mode: item.mode,
        lang: "en-US",
        variant: item.variant,
      }).catch((error) => {
        console.info("Could not preload course audio", item.text, error);
      });
    });
  }, [activeLesson.cards, activeLesson.id, activePronunciationPrompt, cardIndex, isComplete, started]);

  useEffect(() => {
    if (!started) {
      return;
    }

    FEEDBACK_AUDIO_PHRASES.forEach((phrase) => {
      const key = `feedback|${phrase}`;
      if (preloadedAudioKeysRef.current.has(key)) {
        return;
      }
      preloadedAudioKeysRef.current.add(key);
      preloadCourseAudio({
        text: phrase,
        mode: "feedback",
        lang: "en-US",
        variant: "feedback",
      }).catch((error) => {
        console.info("Could not preload feedback audio", phrase, error);
      });
    });
  }, [started]);

  useEffect(() => {
    if (tutor.visible) return;
    if (
      !isPronunciationCard
      || !started
      || isPageTurning
      || isComplete
      || !currentCard
      || lastResult === "correct"
      || (isMissionGameExperience && (
        !missionIntroComplete
        || !missionInstructionReady
        || !missionSpeechReady
      ))
    ) {
      return undefined;
    }

    const cardKey = `${activeLesson.id}-${cardIndex}-${activePronunciationOptionIndex}-${activePronunciationPrompt}`;
    if (pronunciationCardKeyRef.current === cardKey) {
      return undefined;
    }
    pronunciationCardKeyRef.current = cardKey;

    const timeoutId = window.setTimeout(() => {
      beginPronunciationRecording();
    }, 450);

    return () => window.clearTimeout(timeoutId);
  }, [
    activeLesson.id,
    activePronunciationOptionIndex,
    activePronunciationPrompt,
    cardIndex,
    currentCard,
    isComplete,
    isMissionGameExperience,
    isPronunciationCard,
    isPageTurning,
    lastResult,
    missionInstructionReady,
    missionIntroComplete,
    missionSpeechReady,
    started,
    tutor.visible,
  ]);

  useEffect(() => {
    const resultCardKey = `${activeLesson.id}-${cardIndex}-${activePronunciationOptionIndex}-${activePronunciationPrompt}`;
    if (tutor.visible) return;
    if (
      !isPronunciationCard ||
      !started ||
      isComplete ||
      !currentCard ||
      lastResult === "correct" ||
      !pronunciationResult ||
      !(pronunciationOutcome.accepted || pronunciationAttempt >= 2) ||
      !activePronunciationOption ||
      pronunciationCardKeyRef.current !== resultCardKey
    ) {
      return undefined;
    }

    const cueKey = `${cardIndex}-${activePronunciationOption.id}-${pronunciationAttempt}-correct`;
    if (pronunciationOutcome.accepted && pronunciationFeedbackCueKeyRef.current !== cueKey) {
      pronunciationFeedbackCueKeyRef.current = cueKey;
      if (!isMissionExperience) {
        playUiSfx("pageRestored", { debounceMs: 240, volume: 0.5 });
      }
    }

    const timeoutId = window.setTimeout(() => {
      if (!pronunciationOutcome.accepted) pronunciationRejectedRef.current.add(cardIndex);
      const completedId = activePronunciationOption.id;
      setCompletedPronunciationResults((current) => ({
        ...current,
        [completedId]: pronunciationResult,
      }));
      setCompletedPronunciationOptions((current) =>
        current.includes(completedId) ? current : [...current, completedId]
      );

      const nextIndex = activePronunciationOptionIndex + 1;
      if (nextIndex < currentCard.options.length) {
        setPronunciationResult(null);
        setPronunciationError("");
        setPronunciationAttempt(0);
        pronunciationCardKeyRef.current = "";
        setActivePronunciationOptionIndex(nextIndex);
        return;
      }

      setAutoAdvanceDelayMs(0);
      if (isMissionExperience) {
        playUiSfx("voiceStamp", { debounceMs: 400, volume: 0.58 });
      }
      if (!pronunciationOutcome.accepted) pronunciationRejectedRef.current.add(cardIndex);
      completeScoredCard(pronunciationOutcome.accepted && !wrongAttempts[cardIndex],
        pronunciationOutcome.accepted && !pronunciationRejectedRef.current.has(cardIndex));
      setLastResult("correct");
    }, 3000);

    return () => window.clearTimeout(timeoutId);
  }, [
    activeLesson.id,
    activePronunciationOption,
    activePronunciationOptionIndex,
    activePronunciationPrompt,
    cardIndex,
    currentCard,
    isComplete,
    isMissionExperience,
    isPronunciationCard,
    lastResult,
    playUiSfx,
    pronunciationOutcome.accepted,
    pronunciationResult,
    pronunciationAttempt,
    completeScoredCard,
    wrongAttempts,
    started,
    tutor.visible,
  ]);

  useEffect(() => {
    const resultCardKey = `${activeLesson.id}-${cardIndex}-${activePronunciationOptionIndex}-${activePronunciationPrompt}`;
    if (tutor.visible) return;
    if (
      !isPronunciationCard ||
      !started ||
      isComplete ||
      !currentCard ||
      lastResult === "correct" ||
      !pronunciationResult ||
      pronunciationOutcome.accepted ||
      pronunciationAttempt >= 2 ||
      !activePronunciationOption ||
      pronunciationCardKeyRef.current !== resultCardKey
    ) {
      return;
    }

    const cueKey = `${cardIndex}-${activePronunciationOption.id}-${pronunciationAttempt}-wrong`;
    if (pronunciationFeedbackCueKeyRef.current === cueKey) {
      return;
    }

    pronunciationFeedbackCueKeyRef.current = cueKey;
    playUiSfx("tryAgain", { debounceMs: 280, volume: 0.48 });
    const retryTimer = window.setTimeout(() => {
      beginPronunciationRecording({ isRetry: true });
    }, 3000);
    return () => window.clearTimeout(retryTimer);
  }, [
    activeLesson.id,
    activePronunciationOption,
    activePronunciationOptionIndex,
    activePronunciationPrompt,
    cardIndex,
    currentCard,
    isComplete,
    isMissionExperience,
    isPronunciationCard,
    lastResult,
    playUiSfx,
    pronunciationAttempt,
    pronunciationOutcome.accepted,
    pronunciationResult,
    started,
    tutor.visible,
  ]);

  const scorePronunciationBlob = async (audioBlob) => {
    const tutorRun = tutorInterruptionRef.current;
    const isCurrent = () => tutorRun === tutorInterruptionRef.current && !tutor.visibleRef.current;
    if (!isCurrent()) return;
    if (!audioBlob || !currentCard) {
      return;
    }

    setIsPronunciationScoring(true);
    setPronunciationStatus("Scoring pronunciation...");
    setPronunciationError("");

    try {
      const result = await scorePronunciationAudio({
        text: activePronunciationPrompt,
        audioBlob,
        userId: profile?.userId,
        level: activeLesson.level,
        exerciseType: pronunciationExerciseType(activePronunciationPrompt),
      });
      if (!isCurrent()) return;
      if (result?._client_timing) {
        console.info("Pronunciation scoring timing", result._client_timing);
      }
      setPronunciationResult(result);
      setPronunciationStatus("Checked.");
    } catch (error) {
      if (!isCurrent()) return;
      console.error("Pronunciation scoring failed", error);
      if (error.code === "error_no_speech" || error.message === "NO_SPEECH_DETECTED") {
        handlePronunciationNoSpeech();
      } else if (error.status === 503 || /Azure Speech is not configured/i.test(error.message || "")) {
        setPronunciationError("El servicio de pronunciacion no esta configurado. Intentalo mas tarde.");
        setPronunciationStatus("Pronunciation service is not configured.");
      } else {
        setPronunciationError("No pude revisar eso. Intentalo otra vez.");
        setPronunciationStatus("Pronunciation scoring failed.");
      }
    } finally {
      if (isCurrent()) setIsPronunciationScoring(false);
    }
  };

  const prepareAzureStreaming = () => {
    const cached = azureStreamingPreparationRef.current;
    if (cached.promise && cached.expiresAt > Date.now()) {
      return cached.promise;
    }

    const promise = Promise.all([
      import("microsoft-cognitiveservices-speech-sdk"),
      getPronunciationStreamingToken(),
    ]).then(([SpeechSDK, tokenInfo]) => ({ SpeechSDK, tokenInfo }));

    azureStreamingPreparationRef.current = {
      promise,
      expiresAt: Date.now() + 7 * 60 * 1000,
    };
    promise.catch(() => {
      if (azureStreamingPreparationRef.current.promise === promise) {
        azureStreamingPreparationRef.current = { promise: null, expiresAt: 0 };
      }
    });
    return promise;
  };

  const scorePronunciationWithAzureStreaming = async (preparedStreaming, isCurrent = () => true) => {
    const startedAt = window.performance.now();
    let SpeechSDK;
    let tokenInfo;

    try {
      ({ SpeechSDK, tokenInfo } = await (preparedStreaming || prepareAzureStreaming()));
    } catch (error) {
      console.info("Azure browser streaming is unavailable; using recorded-audio fallback", error);
      return false;
    }

    if (!isCurrent()) return true;
    let recognizer = null;
    let audioConfig = null;
    let assessmentConfig = null;
    let speechConfig = null;
    let settled = false;
    let timeoutId = null;

    const closeRecognizer = () => {
      if (timeoutId) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
      if (azurePronunciationRecognizerRef.current === recognizer) {
        azurePronunciationRecognizerRef.current = null;
      }
      try {
        recognizer?.close();
      } catch (error) {
        // The recognizer may already be closed.
      }
      try {
        audioConfig?.close();
      } catch (error) {
        // The microphone input may already be closed.
      }
      try {
        assessmentConfig?.close();
        speechConfig?.close();
      } catch (error) {
        // SDK resources may already be released with the recognizer.
      }
    };

    try {
      speechConfig = SpeechSDK.SpeechConfig.fromAuthorizationToken(tokenInfo.token, tokenInfo.region);
      speechConfig.speechRecognitionLanguage = tokenInfo.locale || "en-US";
      speechConfig.outputFormat = SpeechSDK.OutputFormat.Detailed;
      const exerciseType = pronunciationExerciseType(activePronunciationPrompt);
      speechConfig.setProperty(
        SpeechSDK.PropertyId.Speech_SegmentationSilenceTimeoutMs,
        exerciseType === "SENTENCE" ? "1000" : "1800"
      );
      speechConfig.setProperty(SpeechSDK.PropertyId.SpeechServiceConnection_InitialSilenceTimeoutMs, "4000");
      audioConfig = SpeechSDK.AudioConfig.fromDefaultMicrophoneInput();
      recognizer = new SpeechSDK.SpeechRecognizer(speechConfig, audioConfig);
      assessmentConfig = new SpeechSDK.PronunciationAssessmentConfig(
        activePronunciationPrompt,
        SpeechSDK.PronunciationAssessmentGradingSystem.HundredMark,
        SpeechSDK.PronunciationAssessmentGranularity.Phoneme,
        // The streaming recognizer powers the live "heard" sequence. Keep
        // insertions and repetitions in the transcript; the backend applies
        // the learner-level grading policy to the finalized assessment.
        true
      );
      assessmentConfig.phonemeAlphabet = "IPA";
      assessmentConfig.enableProsodyAssessment?.();
      assessmentConfig.applyTo(recognizer);
      recognizer.sessionStarted = () => {
        if (!isCurrent()) return;
        setPronunciationSpokenWordCount(0);
        setPronunciationRecognizedSyllableKeys([]);
        setIsPronunciationRecording(true);
        setPronunciationStatus("Now you say it.");
      };
      recognizer.recognizing = (_sender, event) => {
        if (!isCurrent()) return;
        const recognizedText = String(event?.result?.text || "");
        if (recognizedText) {
          const firstSpeech = !pronunciationHasSpeechRef.current;
          pronunciationHasSpeechRef.current = true;
          pronunciationNoSpeechRoundRef.current = 0;
          if (firstSpeech) setPronunciationStatus("Te escucho…");
        }
        const recognizedWords = recognizedText.match(/[A-Za-z']+/g) || [];
        const expectedWordCount = String(activePronunciationPrompt).match(/[A-Za-z']+/g)?.length || 0;
        const nextWordCount = Math.min(recognizedWords.length, expectedWordCount);
        setPronunciationSpokenWordCount((currentCount) => Math.max(currentCount, nextWordCount));
        const syllableEvidence = livePronunciationSyllables(activePronunciationPrompt, recognizedText);
        const observedTokens = pronunciationSpeechTokens(recognizedText);
        const lastObservedToken = observedTokens.at(-1);
        const expectedWords = pronunciationSpeechTokens(activePronunciationPrompt);
        const predictedWordIndex = lastObservedToken ? expectedWords.indexOf(lastObservedToken) : -1;
        const predictedWordSyllableKeys = new Set(
          pronunciationTargetSyllables
            .filter((syllable) => syllable.wordIndex === predictedWordIndex)
            .map((syllable) => syllable.key)
        );
        const newlyRecognizedKeys = syllableEvidence.recognizedKeys.filter(
          (key) => !predictedWordSyllableKeys.has(key)
        );
        setPronunciationRecognizedSyllableKeys((current) => [
          ...new Set([...current, ...newlyRecognizedKeys]),
        ]);
      };
      azurePronunciationRecognizerRef.current = recognizer;
    } catch (error) {
      closeRecognizer();
      console.info("Could not initialize Azure browser pronunciation assessment", error);
      return false;
    }

    setPronunciationError("");
    setPronunciationNoSpeechFailure(false);
    setPronunciationResult(null);
    setPronunciationSpokenWordCount(0);
    setPronunciationRecognizedSyllableKeys([]);
    setIsPronunciationRecording(false);
    setPronunciationStatus("Get ready...");
    await playReadyCue();
    if (!isCurrent()) { closeRecognizer(); return true; }

    return new Promise((resolve) => {
      const finish = async (callback) => {
        if (settled) {
          return;
        }
        settled = true;
        closeRecognizer();
        if (!isCurrent()) { resolve(true); return; }
        setIsPronunciationRecording(false);
        await callback();
        resolve(true);
      };

      timeoutId = window.setTimeout(() => {
        if (pronunciationHasSpeechRef.current) {
          return;
        }
        void finish(() => {
          handlePronunciationNoSpeech();
        });
      }, NO_SPEECH_LISTEN_MS);

      recognizer.recognizeOnceAsync(
        (result) => {
          void finish(async () => {
            if (result.reason !== SpeechSDK.ResultReason.RecognizedSpeech) {
              handlePronunciationNoSpeech();
              return;
            }

            setPronunciationNoSpeechFailure(false);
            setIsPronunciationScoring(true);
            setPronunciationStatus("Checking...");
            try {
              const rawPayload = result.properties.getProperty(SpeechSDK.PropertyId.SpeechServiceResponse_JsonResult);
              const payload = JSON.parse(rawPayload || "{}");
              const normalized = await interpretAzurePronunciation({
                expectedText: activePronunciationPrompt,
                payload,
                level: activeLesson.level,
                exerciseType: pronunciationExerciseType(activePronunciationPrompt),
              }).catch(() => normalizeAzureStreamingResult(
                payload,
                result.text,
                window.performance.now() - startedAt
              ));
              if (!isCurrent()) return;
              console.info("Pronunciation streaming timing", normalized._client_timing);
              setPronunciationResult(normalized);
              setPronunciationStatus("Checked.");
            } catch (error) {
              if (!isCurrent()) return;
              console.error("Could not read Azure pronunciation result", error);
              setPronunciationError("No pude revisar eso. Intentalo otra vez.");
              setPronunciationStatus("Pronunciation scoring failed.");
            } finally {
              if (isCurrent()) setIsPronunciationScoring(false);
            }
          });
        },
        (error) => {
          void finish(() => {
            console.error("Azure pronunciation streaming failed", error);
            setIsPronunciationScoring(false);
            setPronunciationError("No pude revisar eso. Intentalo otra vez.");
            setPronunciationStatus("Pronunciation scoring failed.");
          });
        }
      );
    });
  };

  const beginPronunciationRecording = async ({ isRetry = false, preserveNoSpeechRounds = false } = {}) => {
    if (tutor.visibleRef.current || !currentCard || !activePronunciationPrompt || isPronunciationRecording || isPronunciationScoring) {
      return;
    }
    const turnSequence = cardAudioTurnSequence(currentCard, "prompt");
    const missionRecall = currentCard.mission_game?.kind === "voice-gate";
    if (missionRecall && (turnSequence?.length !== 1
      || turnSequence[0].turn.text !== currentCard.mission_game.cue_audio_text)) {
      setPronunciationError("No pudimos preparar la pregunta. Inténtalo otra vez.");
      return;
    }
    if (missionRecall && !isRetry && !missionInstructionReady) return;

    if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia || !(window.AudioContext || window.webkitAudioContext)) {
      const isInsecureOrigin = typeof window !== "undefined" && !isSecureRecordingContext();
      const message = isInsecureOrigin
        ? "El microfono necesita HTTPS o abrir la app en localhost en este dispositivo."
        : "Este navegador no permite grabar audio aqui.";
      setPronunciationError(message);
      setPronunciationStatus(message);
      return;
    }

    setPronunciationError("");
    setPronunciationNoSpeechFailure(false);
    setPronunciationResult(null);
    if (!preserveNoSpeechRounds) {
      pronunciationNoSpeechRoundRef.current = 0;
      setPronunciationAttempt((current) => current + 1);
    }
    setPronunciationStatus("Listen...");
    pronunciationChunksRef.current = [];
    pronunciationHasSpeechRef.current = false;
    pronunciationSilenceStartedAtRef.current = null;
    pronunciationShouldScoreRef.current = true;
    const azureStreamingPreparation = prepareAzureStreaming();
    azureStreamingPreparation?.catch(() => {
      // The existing recorded-audio path remains available as a fallback.
    });

    const tutorRun = tutorInterruptionRef.current;
    const isCurrent = () => tutorRun === tutorInterruptionRef.current && !tutor.visibleRef.current;
    let listeningStarted = false;
    const prepareCapture = async () => {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!isCurrent()) { stream.getTracks().forEach(track => track.stop()); throw new Error("Interrupted"); }
      const recorder = new WavAudioRecorder(stream);
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) {
        throw new Error("This browser cannot detect when speech ends.");
      }
      const audioContext = new AudioContextClass();
      if (audioContext.state === "suspended") {
        await audioContext.resume().catch(() => {});
      }
      if (!isCurrent()) { stream.getTracks().forEach(track => track.stop()); void audioContext.close(); throw new Error("Interrupted"); }
      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      const samples = new Uint8Array(analyser.fftSize);
      source.connect(analyser);

      pronunciationStreamRef.current = stream;
      pronunciationRecorderRef.current = recorder;
      pronunciationAudioContextRef.current = audioContext;

      return { stream, recorder, analyser, samples };
    };
    const scheduleListeningStart = (delayMs) => {
      if (listeningStarted || !isCurrent()) {
        return;
      }
      if (pronunciationStartTimeoutRef.current) {
        window.clearTimeout(pronunciationStartTimeoutRef.current);
      }
      pronunciationStartTimeoutRef.current = window.setTimeout(startListening, delayMs);
    };
    const startListening = async () => {
      if (listeningStarted || !isCurrent()) {
        return;
      }
      listeningStarted = true;
      setModelSpeechPart(null);
      if (pronunciationStartTimeoutRef.current) {
        window.clearTimeout(pronunciationStartTimeoutRef.current);
        pronunciationStartTimeoutRef.current = null;
      }

      try {
        setPronunciationStatus("Get ready...");
        const handledByAzureStreaming = await scorePronunciationWithAzureStreaming(azureStreamingPreparation, isCurrent);
        if (handledByAzureStreaming || !isCurrent()) {
          return;
        }
        const { stream, recorder, analyser, samples } = await prepareCapture();

        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) {
            pronunciationChunksRef.current.push(event.data);
          }
        };

        recorder.onstop = () => {
          const shouldScore = pronunciationShouldScoreRef.current && isCurrent();
          clearPronunciationMonitoring();
          stream.getTracks().forEach((track) => track.stop());
          pronunciationStreamRef.current = null;
          pronunciationRecorderRef.current = null;
          setIsPronunciationRecording(false);

          const audioBlob = new Blob(pronunciationChunksRef.current, {
            type: recorder.mimeType || "audio/webm",
          });
          pronunciationChunksRef.current = [];

          if (shouldScore) {
            scorePronunciationBlob(audioBlob);
          }
        };

        await playReadyCue();
        if (!isCurrent()) { stream.getTracks().forEach(track => track.stop()); return; }
        recorder.start();
        setIsPronunciationRecording(true);
        setPronunciationStatus("Now you say it.");
        pronunciationStartedAtRef.current = window.performance.now();

        const minListenMs = Math.min(Math.max(activePronunciationPrompt.length * 180, 900), 1800);
        const silenceMs = 850;
        const maxListenMs = Math.min(Math.max(activePronunciationPrompt.length * 420, 4200), 7600);
        const voiceThreshold = 0.022;

        const monitor = () => {
          if (!pronunciationRecorderRef.current || pronunciationRecorderRef.current.state === "inactive") {
            return;
          }

          analyser.getByteTimeDomainData(samples);
          let sum = 0;
          for (const sample of samples) {
            const centered = (sample - 128) / 128;
            sum += centered * centered;
          }
          const volume = Math.sqrt(sum / samples.length);
          const now = window.performance.now();
          const elapsed = now - pronunciationStartedAtRef.current;

          if (volume > voiceThreshold) {
            const firstSpeech = !pronunciationHasSpeechRef.current;
            pronunciationHasSpeechRef.current = true;
            pronunciationNoSpeechRoundRef.current = 0;
            pronunciationSilenceStartedAtRef.current = null;
            if (firstSpeech) {
              setPronunciationStatus("Te escucho…");
            }
          } else if (pronunciationHasSpeechRef.current && elapsed > minListenMs) {
            if (!pronunciationSilenceStartedAtRef.current) {
              pronunciationSilenceStartedAtRef.current = now;
            }
            if (now - pronunciationSilenceStartedAtRef.current >= silenceMs) {
              setPronunciationStatus("Checking...");
              stopPronunciationCapture({ shouldScore: true });
              return;
            }
          }

          if (!pronunciationHasSpeechRef.current) {
            if (elapsed >= NO_SPEECH_LISTEN_MS) {
              stopPronunciationCapture({ shouldScore: false });
              handlePronunciationNoSpeech();
              return;
            }
          } else if (elapsed >= maxListenMs) {
            setPronunciationStatus("Checking...");
            stopPronunciationCapture({ shouldScore: true });
            return;
          }

          pronunciationMonitorRef.current = window.requestAnimationFrame(monitor);
        };

        pronunciationMonitorRef.current = window.requestAnimationFrame(monitor);
        pronunciationTimeoutRef.current = window.setTimeout(() => {
          if (pronunciationRecorderRef.current && pronunciationRecorderRef.current.state !== "inactive") {
            if (!pronunciationHasSpeechRef.current) {
              stopPronunciationCapture({ shouldScore: false });
              handlePronunciationNoSpeech();
              return;
            }
          }
        }, NO_SPEECH_LISTEN_MS);
      } catch (error) {
        if (!isCurrent()) return;
        stopPronunciationCapture({ shouldScore: false });
        setPronunciationError(error.message || "Could not start recording.");
        setPronunciationStatus("Recording failed.");
      }
    };

    const modelOptions = {
      voiceMode: "prompt",
      wordByWord: true,
      splitIngWords: true,
      repeatFullAfter: false,
      bufferedCourseAudio: isMobile,
      wordPauseMs: isRetry ? 300 : 220,
      wordPartPauseMs: isRetry ? 180 : 140,
      rate: isRetry ? 0.56 : 0.62,
      pitch: isRetry ? 1.04 : undefined,
      onPartStart: (part) => {
        if (!isCurrent()) return;
        setModelSpeechPart({ ...part, optionId: activePronunciationOption?.id });
      },
      onEnd: () => {
        setModelSpeechPart(null);
        scheduleListeningStart(isRetry ? 240 : 140);
      },
    };
    let speechDelay = 0;
    if (missionRecall && !isRetry) {
      // The mission already played the visitor's question. Open the microphone
      // without a second question or an answer-model playback.
      modelOptions.onEnd();
    } else if (currentCard.audio_turns?.length) {
      if (turnSequence) {
        speechDelay = playCourseTurnSequence(turnSequence, modelOptions);
      } else {
        console.info("Course audio turn contract rejected", currentCard.prompt);
        modelOptions.onEnd();
      }
    } else {
      speechDelay = speakText(activePronunciationPrompt, {
        ...modelOptions,
        audioAssetId: cardAudioAsset(currentCard, {
          text: activePronunciationPrompt,
          mode: "pronunciation_slow",
          variant: "split-ing",
        })?.id || MISSING_CARD_AUDIO_ASSET_ID,
      });
    }
    const startDelay = Math.min(Math.max(speechDelay + 8000, 10000), 16000);
    pronunciationStartTimeoutRef.current = window.setTimeout(missionRecall ? () => {
      if (!listeningStarted) setPronunciationError("No se pudo escuchar la pregunta. Inténtalo otra vez.");
    } : startListening, startDelay);
  };
  beginPronunciationRecordingRef.current = beginPronunciationRecording;

  const saveProfile = async (profileToSave = draftProfile) => {
    const displayName = String(profileToSave.displayName || loginName || "").trim();
    if (!displayName) {
      setProfileSaveError("Escribe tu nombre para continuar.");
      return;
    }

    let nextProfile = {
      ...DEFAULT_PROFILE,
      ...profileToSave,
      displayName,
    };
    setProfileSaveError("");
    setIsSavingProfile(true);

    try {
      const savedUser = await saveLearnerProfile(nextProfile);
      nextProfile = {
        ...savedUser.profile,
        userId: savedUser.id,
        displayName: savedUser.display_name,
      };
    } catch (error) {
      console.error("Could not save learner profile", error);
      setProfileSaveError(
        "No pude guardar el perfil. Revisa que el backend de Render este activo y que Vercel tenga NEXT_PUBLIC_API_BASE_URL configurado."
      );
      setIsSavingProfile(false);
      return;
    }

    if (typeof window !== "undefined") {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(nextProfile));
    }
    setProfile(nextProfile);
    setDraftProfile(nextProfile);
    setLoginName(nextProfile.displayName || "");
    setIsCreatingProfile(false);
    setStarted(false);
    setIsSavingProfile(false);
  };

  const startEditingProfile = () => {
    setDraftProfile(profile || {});
    setProfile(null);
    setIsCreatingProfile(true);
    setOnboardingStepIndex(-1);
    setStarted(false);
    resetProgress();
  };

  const startNewUser = () => {
    const name = loginName.trim();
    setProfile(null);
    setLoginError("");
    setDraftProfile({
      ...DEFAULT_PROFILE,
      displayName: name,
    });
    setIsCreatingProfile(true);
    setOnboardingStepIndex(-1);
    setStarted(false);
    resetProgress();

    if (name) {
      saveProfile({
        ...DEFAULT_PROFILE,
        displayName: name,
      });
    }
  };

  const loginExistingUser = async () => {
    const name = loginName.trim();
    if (!name) {
      setLoginError("Escribe tu nombre para entrar.");
      return;
    }

    setLoginError("");

    try {
      const savedUser = await getLearnerByName(name);
      const nextProfile = {
        ...savedUser.profile,
        userId: savedUser.id,
        displayName: savedUser.display_name,
      };
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(nextProfile));
      setProfile(nextProfile);
      setDraftProfile(nextProfile);
      setIsCreatingProfile(false);
      setOnboardingStepIndex(-1);
    } catch (error) {
      console.error("Could not find learner profile", error);
      setLoginError("No encontramos ese usuario. Toca Nuevo usuario para crear un perfil.");
    }
  };

  const startLesson = async (lessonId = activeLesson.id, fresh = false) => {
    let lessonToStart = activeLesson;
    setLessonLoadError("");

    if (lessonId !== activeLesson.id) {
      setLoadingLessonId(lessonId);
      try {
        lessonToStart = await getLesson(lessonId);
        setActiveLesson(lessonToStart);
      } catch (error) {
        console.error("Could not load selected lesson", error);
        setLessonLoadError("No pudimos cargar esa leccion. Intentalo otra vez.");
        setLoadingLessonId(null);
        return;
      }
      setLoadingLessonId(null);
    }

    resetProgress();
    const userId = profile?.userId || profile?.displayName || "qa";
    let saved = null;
    let storedResult = null;
    if (!testMode && !fresh) {
      try {
        const key = `spanglish-lesson-resume-v1:${progressScope(userId)}:${lessonToStart.id}`;
        if (accountProfile) await loadAccountCheckpoint(userId, lessonToStart.id, key);
        saved = parseSavedLessonRun(window.localStorage.getItem(key), lessonToStart.cards.length, lessonToStart.content_revision);
        storedResult = await lessonResults.latest(userId, lessonToStart.id, lessonToStart.cards.length, lessonToStart.content_revision, saved?.sessionId || undefined);
      } catch { setLessonLoadError("No pudimos leer tu progreso guardado. Inténtalo otra vez."); return; }
    }
    const runId = storedResult?.id || saved?.sessionId || newLessonRunId();
    setLessonSessionId(runId);
    earnedCardsRef.current = new Set(saved?.earnedCards || []);
    completedCardsRef.current = new Set(saved?.completedCards || []);
    setScore(saved?.score || 0);
    setCardIndex(saved?.cardIndex || 0);
    setWrongAttempts(Object.fromEntries((saved?.wrongCards || []).map((index) => [index, true])));
    const pendingReview = storedResult ? remainingReviewCards(storedResult) : [];
    const restoringReview = Boolean(saved?.reviewQueue?.length && saved.resultId === storedResult?.id && !saved.completionPending && pendingReview.length);
    setReviewQueue(restoringReview ? pendingReview : []);
    if (restoringReview) setCardIndex(pendingReview.includes(saved.cardIndex) ? saved.cardIndex : pendingReview[0]);
    lessonResultRef.current = storedResult;
    setLessonResult(storedResult);
    setIsComplete(restoringReview ? false : Boolean(storedResult || saved?.completionPending));
    setMissionCompletionAcknowledged(Boolean(storedResult));
    if (storedResult || saved?.cardIndex > 0) setMissionIntroComplete(true);
    if (!testMode && profile?.userId) {
      void startLessonSession({ id: runId, userId: profile.userId, lessonId: lessonToStart.id,
        totalCards: lessonToStart.cards.length }).catch(() => undefined);
    }
    setStarted(true);
  };

  const handleOnboardingChoice = (optionId) => {
    if (!activeOnboardingStep) {
      return;
    }

    if (activeOnboardingStep.multiSelect) {
      const exclusiveOptions = new Set(["everything", "unsure"]);
      const currentSelections = getStoredValueAsList(draftProfile[activeOnboardingStep.id]);
      const isSelected = currentSelections.includes(optionId);

      let nextSelections;
      if (isSelected) {
        nextSelections = currentSelections.filter((item) => item !== optionId);
      } else if (exclusiveOptions.has(optionId)) {
        nextSelections = [optionId];
      } else {
        nextSelections = [...currentSelections.filter((item) => !exclusiveOptions.has(item)), optionId];
      }

      setDraftProfile((current) => ({
        ...current,
        [activeOnboardingStep.id]: nextSelections,
      }));
      return;
    }

    const nextProfile = {
      ...draftProfile,
      [activeOnboardingStep.id]: optionId,
    };

    setDraftProfile(nextProfile);
    if (onboardingStepIndex >= ONBOARDING_STEPS.length - 1) {
      setOnboardingStepIndex(ONBOARDING_STEPS.length);
      return;
    }

    setOnboardingStepIndex((current) => current + 1);
  };

  const evaluateChoiceSelection = (nextSelectedOptionIds) => {
    if (awaitingConstructionRetry(currentCard, lastResult)) return;
    const correctOptionIds = orderedCorrectOptionIds(currentCard);
    const finalOptionId = nextSelectedOptionIds.at(-1) || null;
    setSelectedOptionId(finalOptionId);
    setSelectedOptionIds(nextSelectedOptionIds);
    setLastResult(null);
    if (nextSelectedOptionIds.length < correctOptionIds.length || (isSentenceCard && nextSelectedOptionIds.includes(""))) {
      return;
    }

    const isUnorderedMission = currentCard?.mission_game?.validation === "unordered";
    const isCorrect = isSentenceCard ? sentenceIsCorrect(currentCard, nextSelectedOptionIds)
      : isUnorderedMission
      ? nextSelectedOptionIds.length === correctOptionIds.length
        && nextSelectedOptionIds.every((selectedId) => correctOptionIds.includes(selectedId))
      : nextSelectedOptionIds.every((selectedId, index) => selectedId === correctOptionIds[index]);
    const selectedOptionKey = nextSelectedOptionIds.join("|");
    const correctOptionKey = correctOptionIds.join("|");
    const firstTry = !wrongAttempts[cardIndex];

    if (profile?.userId && lessonSessionId) {
      logCardAttempt({
        sessionId: lessonSessionId,
        userId: profile.userId,
        lessonId: activeLesson.id,
        cardIndex,
        prompt: currentCard.prompt,
        selectedOptionId: selectedOptionKey,
        correctOptionId: correctOptionKey,
        isCorrect,
        firstTry,
      }).catch((error) => console.error("Could not log card attempt", error));
    }

    if (isCorrect) {
      const selectedActionVideo = lessonActionVideo(
        currentCard.options.find((option) => option.id === finalOptionId)?.image_url,
        currentCard.options.length
      );
      setLastResult("correct");
      setAutoAdvanceDelayMs(
        Math.max(currentCard.answer_audio_text ? 2600 : 1000, selectedActionVideo ? 2600 : 0)
      );
      completeScoredCard(firstTry);

      const praise = PRAISE_PHRASES[Math.floor(Math.random() * PRAISE_PHRASES.length)];
      const praisePitch = [1.0, 1.1, 1.2, 1.28][Math.floor(Math.random() * 4)];
      if (!currentCard.mission_game || currentCard.mission_game.kind === "voice-gate" || isMissionDecision) playUiSfx(
        "pageRestored",
        {
          debounceMs: 240,
          volume: isMissionExperience && currentCard.interaction_type === "mission-finale" ? 0.68 : 0.5,
        }
      );
      if (isMissionDecision) return;
      if (currentCard.success_audio_turns?.length) {
        playConstructionResponse();
        return;
      }
      if (currentCard.answer_audio_text) {
        window.setTimeout(() => {
          if (tutor.visibleRef.current) return;
          const answerTurns = cardAudioTurnSequence(currentCard, "answer");
          let answerSpeechMs = 0;
          if (currentCard.answer_audio_turns?.length) {
            if (answerTurns) {
              const successTurns = cardAudioTurnSequence(currentCard, "success") || [];
              answerSpeechMs = playCourseTurnSequence([...answerTurns, ...successTurns], {
                voiceMode: "answer",
                rate: 0.74,
                volume: 1,
                onEnd: () => setAutoAdvanceDelayMs(450),
              });
            } else {
              console.info("Course answer audio turn contract rejected", currentCard.prompt);
            }
          } else {
            answerSpeechMs = speakText(currentCard.answer_audio_text, {
              audioAssetId: cardAudioAsset(currentCard, { purpose: "answer" })?.id || MISSING_CARD_AUDIO_ASSET_ID,
              voiceMode: "answer",
              rate: 0.74,
              volume: 1,
            });
          }
          setAutoAdvanceDelayMs(Math.max(1800, answerSpeechMs + 450));
        }, 0);
      } else if (!isMissionGameExperience) {
        window.setTimeout(() => {
          if (tutor.visibleRef.current) return;
          speakText(praise, {
            rate: 0.75,
            pitch: praisePitch,
            volume: 1,
            voiceMode: "feedback",
          });
        }, 0);
      }
      return;
    }

    setAutoAdvanceDelayMs(700);
    setWrongAttempts((current) => ({ ...current, [cardIndex]: true }));
    setLastResult("wrong");
    window.setTimeout(() => {
      if (tutor.visibleRef.current) return;
      playUiSfx("tryAgain", { debounceMs: 280, volume: 0.48 });
      if (!isMissionDecision) speakText("Try again", { voiceMode: "feedback", rate: 0.72, pitch: 0.94 });
    }, 0);
  };

  const handleChoice = (optionId) => {
    if (replyScenePending) return;
    if (awaitingConstructionRetry(currentCard, lastResult)) return;
    if (lastResult === "correct") return;

    const correctOptionIds = orderedCorrectOptionIds(currentCard);
    const isMultiBlankCompletion = correctOptionIds.length > 1;
    const continuingSelection = isMultiBlankCompletion && lastResult !== "wrong"
      ? selectedOptionIds
      : [];
    if (isMultiBlankCompletion && continuingSelection.includes(optionId)) return;

    const nextSelectedOptionIds = isMultiBlankCompletion
      ? [...continuingSelection, optionId]
      : [optionId];
    if (isMissionExperience && isMissionTileCard) {
      playUiSfx("tilePlace", { debounceMs: 80, volume: 0.42 });
    }
    evaluateChoiceSelection(nextSelectedOptionIds);
  };

  const completeMissionGame = (optionIds) => {
    if (lastResult === "correct" || !Array.isArray(optionIds) || !optionIds.length) return;
    evaluateChoiceSelection(optionIds);
  };

  const advanceMissionDecision = () => {
    if (decisionPausedRef.current) return;
    const nextIndex = reviewQueue.length ? reviewQueue[reviewQueue.indexOf(cardIndex) + 1] : cardIndex + 1;
    if (nextIndex === undefined || nextIndex >= totalCards) {
      setCelebrateResult(true);
      setIsComplete(true);
      setSelectedOptionId(null);
      setSelectedOptionIds([]);
      setLastResult(null);
    } else {
      startPageTurn(1, () => {
        setCardIndex(nextIndex);
        setSelectedOptionId(null);
        setSelectedOptionIds([]);
        setLastResult(null);
      });
    }
  };

  const recordMissionMisstep = (attemptedIds = []) => {
    if (lastResult === "correct") return;
    if (currentCard.mission_game?.tutorial_mode === "guided-no-fail") {
      playUiSfx("tryAgain", { debounceMs: 280, volume: 0.42 });
      return;
    }
    const firstTry = !wrongAttempts[cardIndex];
    const correctOptionKey = orderedCorrectOptionIds(currentCard).join("|");
    const selectedOptionKey = attemptedIds.join("|") || "invalid-placement";
    if (profile?.userId && lessonSessionId) {
      logCardAttempt({
        sessionId: lessonSessionId,
        userId: profile.userId,
        lessonId: activeLesson.id,
        cardIndex,
        prompt: currentCard.prompt,
        selectedOptionId: selectedOptionKey,
        correctOptionId: correctOptionKey,
        isCorrect: false,
        firstTry,
      }).catch((error) => console.error("Could not log mission misstep", error));
    }
    setWrongAttempts((current) => ({ ...current, [cardIndex]: true }));
    playUiSfx("tryAgain", { debounceMs: 280, volume: 0.42 });
  };

  const undoMissionSelection = () => {
    if (lastResult === "correct" || selectedOptionIds.length === 0) return;
    const next = selectedOptionIds.slice(0, -1);
    setSelectedOptionIds(next);
    setSelectedOptionId(next.length ? next[next.length - 1] : null);
    setLastResult(null);
  };

  const resetMissionSelection = () => {
    if (lastResult === "correct" || selectedOptionIds.length === 0) return;
    setSelectedOptionIds([]);
    setSelectedOptionId(null);
    setLastResult(null);
  };

  const playCurrentCardPrompt = () => {
    if (tutor.visibleRef.current) return;
    help.interact();
    setHelpAudioReadyKey("");
    if (isPronunciationCard) {
      playPronunciationModel(activePronunciationPrompt);
      return;
    }
    if (correctRecognizeReplayText) {
      const answerTurns = cardAudioTurnSequence(currentCard, "answer");
      if (currentCard.answer_audio_turns?.length) {
        if (answerTurns) playCourseTurnSequence(answerTurns, { voiceMode: "answer" });
        else console.info("Course answer audio turn contract rejected", currentCard.prompt);
      } else {
        speakText(correctRecognizeReplayText, {
          audioAssetId: cardAudioAsset(currentCard, { purpose: "answer", text: correctRecognizeReplayText })?.id || MISSING_CARD_AUDIO_ASSET_ID,
          voiceMode: "answer",
        });
      }
      return;
    }
    if (!cardPromptText.trim()) return;
    if (replyImage) {
      setActiveTurnImageUrl(null);
      setReplyImageAttempt((attempt) => attempt + 1);
    }
    const turns = cardAudioTurnSequence(currentCard, "prompt");
    if (currentCard.audio_turns?.length) {
      if (turns) playCourseTurnSequence(turns, { voiceMode: cardPromptVoiceMode, onEnd: () => setHelpAudioReadyKey(helpCardKey) });
      else console.info("Course audio turn contract rejected", currentCard.prompt);
      return;
    }
    speakText(cardPromptText, {
      audioAssetId: cardAudioAsset(currentCard, { purpose: "prompt" })?.id || MISSING_CARD_AUDIO_ASSET_ID,
      voiceMode: cardPromptVoiceMode,
      completionFullText: cardCompletionFullText,
      completionBlankText: cardCompletionBlankText,
      onEnd: () => setHelpAudioReadyKey(helpCardKey),
      onAudioCompleted: () => { if (replyImage) setActiveTurnImageUrl(replyImage); },
    });
  };

  const cardStyleFor = (optionId) => {
    const style = { ...styles.cardButton };
    const isSelected = selectedOptionIds.length
      ? selectedOptionIds.includes(optionId)
      : selectedOptionId === optionId;
    if (isSelected && lastResult === null) {
      style.border = "4px solid #d6a83b";
      style.boxShadow = "0 0 0 6px rgba(255, 214, 102, 0.24), 0 12px 30px rgba(22, 33, 39, 0.08)";
    }
    if (isSelected && lastResult === "correct") {
      style.border = "4px solid var(--green)";
      style.boxShadow = "0 0 0 6px var(--green-soft), 0 12px 30px rgba(22, 33, 39, 0.08)";
    }
    if (isSelected && lastResult === "wrong") {
      style.border = "4px solid var(--red)";
      style.boxShadow = "0 0 0 6px var(--red-soft), 0 12px 30px rgba(22, 33, 39, 0.08)";
    }
    return style;
  };

  const canContinueOnboarding = activeOnboardingStep?.multiSelect
    ? getStoredValueAsList(draftProfile[activeOnboardingStep.id]).length > 0
    : true;
  const hasProfileName = Boolean(profile?.displayName?.trim());
  const hasDraftProfileName = Boolean(draftProfile.displayName?.trim());

  useEffect(() => {
    if (!isComplete || lessonResultRef.current) return;
    const earned = earnedCardsRef.current;
    const next = { id: lessonSessionId || newLessonRunId(), userId: profile?.userId || profile?.displayName || "qa",
      lessonId: activeLesson.id, contentRevision: activeLesson.content_revision, totalCards,
      initialScore: score, reviewAvailable: earned.size === score,
      missedCards: earned.size !== score ? [] : activeLesson.cards.map((_, index) => index).filter((index) => !earned.has(index)),
      ungradedCards: [], recoveredCards: [], completedAt: new Date().toISOString() };
    void persistResult(next);
  }, [activeLesson, isComplete, lessonSessionId, persistResult, profile?.userId, profile?.displayName, score, totalCards]);

  const leaveResult = async (destination) => {
    if (!lessonResultRef.current || !await persistResult(lessonResultRef.current)) return;
    stopPronunciationCapture();
    stopSpeech();
    stopUiSfx();
    destination();
  };
  const startErrorReview = () => {
    const queue = remainingReviewCards(lessonResultRef.current);
    if (!queue.length) return;
    setReviewQueue(queue);
    completedCardsRef.current = new Set();
    pronunciationRejectedRef.current = new Set();
    setWrongAttempts({});
    setCardIndex(queue[0]);
    setSelectedOptionId(null);
    setSelectedOptionIds([]);
    setLastResult(null);
    setIsComplete(false);
    setMissionIntroComplete(true);
    setMissionCompletionAcknowledged(true);
    resetPronunciationPractice();
  };
  const nextLesson = nextCourseLesson(lessons, activeLesson.id);

  if (!profileLoaded) {
    return null;
  }

  if (!profile && !isCreatingProfile) {
    const canLogin = Boolean(loginName.trim());

    return (
      <div style={styles.page}>
        <div style={{ maxWidth: "720px", margin: "0 auto", display: "grid", gap: "20px" }}>
          <section style={heroStyle}>
            <SpanGlishLogo compact={isMobile} onClick={goToPublicHome} />
            <div style={{ fontSize: 13, letterSpacing: "0.08em", textTransform: "uppercase", opacity: 0.9 }}>
              Bienvenido
            </div>
            <h1 style={sloganStyle}>Aprende ingles de forma natural</h1>
            <p style={{ margin: "0 auto", maxWidth: 560, opacity: 0.95, lineHeight: 1.6 }}>
              Entra con tu nombre para continuar tu practica.
            </p>
          </section>

          <section style={boardStyle}>
            <div style={{ display: "grid", gap: "16px" }}>
              <label style={{ display: "grid", gap: "8px", fontWeight: 700 }}>
                Nombre
                <input
                  type="text"
                  value={loginName}
                  onChange={(event) => {
                    setLoginName(event.target.value);
                    setLoginError("");
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && canLogin) {
                      loginExistingUser();
                    }
                  }}
                  placeholder="Tu nombre"
                  autoComplete="name"
                  style={{
                    border: "1px solid var(--line)",
                    borderRadius: "16px",
                    padding: "14px 16px",
                    font: "inherit",
                    background: "#fff",
                  }}
                />
              </label>

              {loginError ? <div style={{ color: "var(--red)", fontWeight: 700 }}>{loginError}</div> : null}

              <div style={{ display: "grid", gap: "12px", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr" }}>
                <button
                  type="button"
                  style={{
                    ...styles.primaryButton,
                    opacity: canLogin ? 1 : 0.55,
                    cursor: canLogin ? "pointer" : "not-allowed",
                  }}
                  disabled={!canLogin}
                  onClick={loginExistingUser}
                >
                  Entrar
                </button>
                <button type="button" style={styles.subtleButton} onClick={startNewUser}>
                  Nuevo usuario
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    );
  }

  if (!profile) {
    const canCreateProfile = Boolean(String(draftProfile.displayName || "").trim());

    return (
      <div style={styles.page}>
        <div style={{ maxWidth: "720px", margin: "0 auto", display: "grid", gap: "20px" }}>
          <section style={heroStyle}>
            <SpanGlishLogo compact={isMobile} onClick={goToPublicHome} />
            <div style={{ fontSize: 13, letterSpacing: "0.08em", textTransform: "uppercase", opacity: 0.9 }}>
              Nuevo usuario
            </div>
            <h1 style={sloganStyle}>Crea tu perfil</h1>
            <p style={{ margin: "0 auto", maxWidth: 560, opacity: 0.95, lineHeight: 1.6 }}>
              Solo necesitamos tu nombre para empezar.
            </p>
          </section>

          <section style={boardStyle}>
            <div style={{ display: "grid", gap: "18px" }}>
              <label style={{ display: "grid", gap: "8px", fontWeight: 700 }}>
                Nombre
                <input
                  type="text"
                  value={draftProfile.displayName || ""}
                  onChange={(event) => {
                    setProfileSaveError("");
                    setDraftProfile((current) => ({
                      ...DEFAULT_PROFILE,
                      ...current,
                      displayName: event.target.value,
                    }));
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && canCreateProfile && !isSavingProfile) {
                      saveProfile();
                    }
                  }}
                  placeholder="Tu nombre"
                  autoComplete="name"
                  required
                  style={{
                    border: "1px solid var(--line)",
                    borderRadius: "16px",
                    padding: "14px 16px",
                    font: "inherit",
                    background: "#fff",
                  }}
                />
              </label>
              {profileSaveError ? (
                <div style={{ color: "var(--red)", fontWeight: 700, lineHeight: 1.5 }}>
                  {profileSaveError}
                </div>
              ) : null}
              <div style={{ display: "grid", gap: "12px", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr" }}>
                <button
                  type="button"
                  style={styles.subtleButton}
                  onClick={() => {
                    setIsCreatingProfile(false);
                    setProfileSaveError("");
                  }}
                >
                  Atras
                </button>
                <button
                  type="button"
                  style={{
                    ...styles.primaryButton,
                    opacity: canCreateProfile && !isSavingProfile ? 1 : 0.55,
                    cursor: canCreateProfile && !isSavingProfile ? "pointer" : "not-allowed",
                  }}
                  disabled={!canCreateProfile || isSavingProfile}
                  onClick={() => saveProfile()}
                >
                  {isSavingProfile ? "Guardando..." : "Continuar"}
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    );
  }

  if (!started) {
    return (
      <div style={styles.page}>
        <div style={{ maxWidth: "980px", margin: "0 auto", display: "grid", gap: "20px" }}>
          <section style={heroStyle}>
            <SpanGlishLogo compact={isMobile} onClick={goToLessons} />
            <div style={{ fontSize: 13, letterSpacing: "0.08em", textTransform: "uppercase", opacity: 0.9 }}>
              Tu ruta
            </div>
            <h1 style={sloganStyle}>Lecciones para empezar con claridad</h1>
            <p style={{ margin: "0 auto", maxWidth: 620, opacity: 0.95, lineHeight: 1.6 }}>
              {getRecommendation(profile)}
            </p>
            <div style={{ marginTop: 8, fontSize: 12, color: "var(--muted)" }}>
              Las voces de practica pueden ser generadas con IA.
            </div>
          </section>

          <section style={{ display: "grid", gap: "18px" }}>
            <div
              style={{
                background: "var(--surface)",
                border: "1px solid var(--line)",
                borderRadius: "24px",
                padding: isMobile ? "16px" : "22px 24px",
                boxShadow: "0 14px 34px rgba(22, 33, 39, 0.06)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "12px",
              }}
            >
              <div style={{ fontSize: isMobile ? 18 : 22, fontWeight: 700 }}>
                Welcome {profile.displayName || "Student"}
              </div>
              <button
                type="button"
                style={styles.profileIconButton}
                onClick={startEditingProfile}
                aria-label="Ajustar mi perfil"
                title="Ajustar mi perfil"
              >
                <UserIcon />
              </button>
            </div>

            {lessonLoadError ? <div style={{ color: "var(--red)", fontWeight: 700 }}>{lessonLoadError}</div> : null}

            {availableCourses.length > 1 ? <div role="tablist" aria-label="Cursos" style={{display: 'flex', gap: '12px'}}>
              {availableCourses.map(course => <button key={course.id} type="button" role="tab"
                aria-selected={course.id === activeCourseId}
                onClick={() => { setSelectedCourseId(course.id); setSelectedUnitId(null); }}
                style={{padding: '10px 16px', borderRadius: '16px', border: '1px solid var(--line)',
                  background: course.id === activeCourseId ? '#d9eee8' : 'var(--surface)'}}>{course.title}</button>)}
            </div> : null}
            {selectedUnitId ? (
              <button
                type="button"
                onClick={() => setSelectedUnitId(null)}
                style={{
                  justifySelf: "start",
                  border: "1px solid var(--line)",
                  borderRadius: "999px",
                  background: "var(--surface)",
                  padding: "10px 16px",
                  color: "var(--teal)",
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                ← Todas las unidades
              </button>
            ) : null}

            {curriculumUnits.filter((unit) => !selectedUnitId || unit.id === selectedUnitId).map((unit) => {
              const unitVisual = getUnitVisual(unit.id, unit.summary);

              return (
                <section key={unit.id} style={{ display: "grid", gap: "16px" }}>
                  <button
                    type="button"
                    onClick={() => setSelectedUnitId(unit.id)}
                    style={{
                      border: "1px solid var(--line)",
                      borderRadius: "28px",
                      background: `linear-gradient(135deg, ${unitVisual.accent}, #fffdf8 58%, #e7f7f3)`,
                      boxShadow: "0 18px 42px rgba(22, 33, 39, 0.08)",
                      padding: isMobile ? "18px" : "24px",
                      display: "grid",
                      gridTemplateColumns: isMobile ? "1fr" : "1.1fr 0.9fr",
                      gap: "20px",
                      alignItems: "center",
                      overflow: "hidden",
                      width: "100%",
                      textAlign: "left",
                      color: "inherit",
                      font: "inherit",
                      cursor: selectedUnitId ? "default" : "pointer",
                    }}
                    aria-label={`${unit.title}: ${unitVisual.title}. Ver lecciones`}
                  >
                    <div style={{ display: "grid", gap: "10px" }}>
                      <div style={{ fontSize: 12, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--muted)" }}>
                        {unit.title}
                      </div>
                      <div style={{ fontSize: isMobile ? 28 : 34, fontWeight: 800, lineHeight: 1.08 }}>
                        {unitVisual.title}
                      </div>
                      <p style={{ margin: 0, color: "var(--muted)", lineHeight: 1.55, maxWidth: 560 }}>
                        {unitVisual.description}
                      </p>
                    </div>

                    <div
                      style={{
                        minHeight: isMobile ? 142 : 188,
                        position: "relative",
                      }}
                      aria-hidden="true"
                    >
                      {unitVisual.images.map((imageName, imageIndex) => (
                        <img
                          key={imageName}
                          src={menuImageSrc(imageName)}
                          alt=""
                          style={{
                            position: "absolute",
                            width: isMobile ? "42%" : "44%",
                            aspectRatio: "3 / 2",
                            objectFit: "cover",
                            objectPosition: "center",
                            borderRadius: "18px",
                            border: "5px solid rgba(255, 255, 255, 0.82)",
                            boxShadow: "0 16px 28px rgba(22, 33, 39, 0.15)",
                            left: imageIndex === 0 ? "0%" : imageIndex === 1 ? "28%" : "55%",
                            top: imageIndex === 0 ? "30%" : imageIndex === 1 ? "3%" : "38%",
                            transform: imageIndex === 0 ? "rotate(-5deg)" : imageIndex === 1 ? "rotate(3deg)" : "rotate(6deg)",
                            background: "var(--surface-2)",
                          }}
                        />
                      ))}
                    </div>
                  </button>

                  {selectedUnitId === unit.id && practiceAvailable(lessons.find(item => item.unit_id === unit.id)) ?
                    <LessonPracticeEntry key={unit.id} lesson={lessons.find(item => item.unit_id === unit.id)}
                      scope={profile.userId + ":" + unit.id} disabled={!accountProfile} /> : null}

                  {selectedUnitId === unit.id ? unit.lessons.map((lessonGroup) => {
                    const lessonVisual = getLessonVisual(lessonGroup.id, unit.id, lessonGroup.subLessons[0]);

                    return (
                      <section key={lessonGroup.id} style={{ display: "grid", gap: "12px" }}>
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: isMobile ? "1fr" : "auto 1fr",
                            alignItems: "center",
                            gap: "14px",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              gap: "8px",
                              minWidth: isMobile ? "unset" : "150px",
                            }}
                            aria-hidden="true"
                          >
                            {lessonVisual.images.map((imageName) => (
                              <img
                                key={imageName}
                                src={menuImageSrc(imageName)}
                                alt=""
                                style={{
                                  width: 68,
                                  height: 52,
                                  objectFit: "cover",
                                  objectPosition: "center",
                                  background: "var(--surface-2)",
                                  borderRadius: "14px",
                                  border: "3px solid #fff",
                                  boxShadow: "0 10px 18px rgba(22, 33, 39, 0.12)",
                                }}
                              />
                            ))}
                          </div>
                          <div style={{ display: "grid", gap: "4px" }}>
                            <div style={{ fontSize: isMobile ? 21 : 24, fontWeight: 800 }}>{lessonGroup.title}</div>
                            <div style={{ color: "var(--muted)", lineHeight: 1.45 }}>{lessonVisual.description}</div>
                          </div>
                        </div>

                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: isMobile ? "1fr" : "repeat(3, minmax(0, 1fr))",
                            gap: "14px",
                          }}
                        >
                          {lessonGroup.subLessons.map((lessonSummary) => {
                            const subLessonVisual = getSubLessonVisual(lessonSummary.id, unit.id, lessonSummary);
                            const subLessonTitle = `${lessonSummary.sub_lesson_id || lessonSummary.title} ${lessonSummary.sub_lesson_title || ""}`;

                            return (
                              <button
                                key={lessonSummary.id}
                                type="button"
                                onClick={hasProfileName ? () => startLesson(lessonSummary.id) : startEditingProfile}
                                style={{
                                  textAlign: "left",
                                  border: "1px solid var(--line)",
                                  borderRadius: "22px",
                                  background: "var(--surface)",
                                  padding: "10px",
                                  cursor: hasProfileName ? "pointer" : "not-allowed",
                                  opacity: hasProfileName ? 1 : 0.6,
                                  boxShadow: "0 12px 30px rgba(22, 33, 39, 0.06)",
                                  overflow: "hidden",
                                  display: "grid",
                                  gap: "12px",
                                }}
                                aria-disabled={!hasProfileName}
                                disabled={loadingLessonId === lessonSummary.id}
                              >
                                <div
                                  style={{
                                    minHeight: 140,
                                    borderRadius: "16px",
                                    background: subLessonVisual.accent,
                                    overflow: "hidden",
                                    position: "relative",
                                  }}
                                >
                                  {subLessonVisual.missionRoute ? (
                                    <div
                                      aria-hidden="true"
                                      style={{
                                        alignItems: "center",
                                        background: "linear-gradient(145deg, #24564e, #4a8f76 58%, #efae4e)",
                                        color: "#fff",
                                        display: "grid",
                                        gap: 10,
                                        height: "100%",
                                        justifyItems: "center",
                                        minHeight: 140,
                                        padding: 16,
                                      }}
                                    >
                                      <div style={{ display: "flex", gap: 7 }}>
                                        {["◉", "∿", "➤", "✕", "✦"].map((symbol, index) => (
                                          <span
                                            key={`${symbol}-${index}`}
                                            style={{
                                              alignItems: "center",
                                              background: index === 0 ? "#efae4e" : "rgba(255,255,255,0.18)",
                                              border: "2px solid rgba(255,255,255,0.8)",
                                              borderRadius: 999,
                                              display: "inline-flex",
                                              fontSize: 16,
                                              height: 32,
                                              justifyContent: "center",
                                              width: 32,
                                            }}
                                          >
                                            {symbol}
                                          </span>
                                        ))}
                                      </div>
                                      <strong style={{ fontSize: 18, letterSpacing: "0.04em", textAlign: "center" }}>
                                        22 retos · 1 misión
                                      </strong>
                                    </div>
                                  ) : (
                                    <img
                                      src={menuImageSrc(subLessonVisual.fallbackImage || subLessonVisual.image)}
                                      alt=""
                                      style={{
                                        width: "100%",
                                        height: "100%",
                                        minHeight: 140,
                                        objectFit: "cover",
                                        objectPosition: "center",
                                        display: "block",
                                      }}
                                    />
                                  )}
                                  <div
                                    style={{
                                      position: "absolute",
                                      inset: 0,
                                      background: "linear-gradient(180deg, transparent 45%, rgba(22, 33, 39, 0.54))",
                                    }}
                                  />
                                  <div
                                    style={{
                                      position: "absolute",
                                      left: 12,
                                      bottom: 10,
                                      color: "#fff",
                                      fontSize: 12,
                                      letterSpacing: "0.08em",
                                      textTransform: "uppercase",
                                      fontWeight: 800,
                                    }}
                                  >
                                    {lessonSummary.level}
                                  </div>
                                </div>

                                <div style={{ display: "grid", gap: "7px", padding: "0 4px 6px" }}>
                                  <div style={{ fontSize: isMobile ? 22 : 24, fontWeight: 800, lineHeight: 1.08 }}>
                                    {subLessonTitle}
                                  </div>
                                  <div style={{ color: "var(--muted)", lineHeight: 1.45 }}>
                                    {subLessonVisual.description}
                                  </div>
                                  <div style={{ color: "var(--teal)", fontWeight: 800, marginTop: 2 }}>
                                    {hasProfileName
                                      ? loadingLessonId === lessonSummary.id
                                        ? "Cargando..."
                                        : "Empezar"
                                      : "Agrega tu nombre"}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </section>
                    );
                  }) : null}
                </section>
              );
            })}
          </section>
        </div>
      </div>
    );
  }

  if (showGoodbye) return <LessonGoodbye onDone={goToLessons} />;

  if ((isComplete || !currentCard) && isMissionExperience && !missionCompletionAcknowledged) {
    return (
      <div style={{ ...styles.page, padding: isMobile ? "10px" : styles.page.padding }}>
        <main style={{ margin: "0 auto", maxWidth: 920 }}>
          <div style={{ marginBottom: isMobile ? 8 : 12 }}>
            <MiniSpanGlishLogo onClick={goToLessons} />
          </div>
          <MissionCompletion
            finalImageUrl={finalMissionImageUrl ? lessonOptionImageSrc(finalMissionImageUrl) : ""}
            isMobile={isMobile}
            lesson={activeLesson}
            onExit={() => setMissionCompletionAcknowledged(true)}
            showFinalImage={!isMissionGameExperience}
          />
        </main>
      </div>
    );
  }

  if (isComplete || !currentCard) {
    return lessonResult ? <LessonResultScreen result={lessonResult} lesson={activeLesson} catalog={lessons}
      lessonLabel={`UNIT ${activeLesson.unit_id?.match(/\d+/)?.[0] || "1"} | LESSON ${activeLesson.sub_lesson_id || activeLesson.title}`}
      hasNext={Boolean(nextLesson)} nextLessonName={nextLesson ? courseLessonName(nextLesson) : ""} celebrate={celebrateResult} saving={resultSaving} error={resultError}
      onRetrySave={() => void persistResult(lessonResult)}
      onNext={() => void leaveResult(() => nextLesson && void startLesson(nextLesson.id))}
      onLessons={() => void leaveResult(goToLessons)}
      onRestart={() => void leaveResult(() => void startLesson(activeLesson.id, true))}
      onReview={() => void leaveResult(startErrorReview)}
      onExit={() => void leaveResult(() => setShowGoodbye(true))} /> : <p role="status">Guardando tu resultado…</p>;
  }

  const openTutor = () => {
    if (!tutorContext || isPageTurning) return;
    tutorInterruptionRef.current++;
    courseTurnRunRef.current++;
    help.dismiss();
    spokenPromptKeyRef.current = "";
    pronunciationFeedbackCueKeyRef.current = "";
    if (isPronunciationCard && !pronunciationResult) {
      pronunciationCardKeyRef.current = "";
      setPronunciationAttempt(value => Math.max(0, value - 1));
    }
    stopPronunciationCapture({ shouldScore: false });
    setIsPronunciationRecording(false);
    setIsPronunciationScoring(false);
    stopSpeech(); stopUiSfx();
    primeTutorAudio();
    tutor.open();
  };
  const tutorSheet = tutorContext ? <LessonTutor tutor={tutor} context={tutorContext}
    title={`Lección ${activeLesson.sub_lesson_id} · ${{Learn:'Aprende',Recognize:'Reconoce',Listen:'Escucha',Speak:'Habla',Use:'Completa'}[currentCard.stage] || ''}`}
    answer={tutorSubmittedAnswer(currentCard, tutorContext)} /> : null;

  const helpPopup = <LessonHelpPopup mode={help.mode}
    message={currentCard.mission_game?.instruction_es || (awaitingConstructionRetry(currentCard, lastResult)
      ? COMPLETION_RETRY_HELP : lessonHelpText(currentCard, isSentenceCard ? "translation-on-tap" : "replay-on-tap"))}
    onDismiss={help.dismiss} onSuppress={help.suppress} />;

  if (isMissionGameExperience) {
    return (
      <div onPointerDownCapture={help.touchStart} onPointerUpCapture={help.touchEnd}
        onPointerCancelCapture={help.touchEnd} onKeyDownCapture={help.interact} ref={pageRef} data-lesson-page inert={isPageTurning} style={{ ...styles.page, padding: isMobile ? "8px" : "20px" }}>
        {helpPopup}
        {tutorSheet}
        {tutorContext ? <FloatingTutorButton key={activeLesson.id} anchorRef={missionTutorAnchor} onClick={openTutor}
          visible={missionIntroComplete && helpDocumentVisible && !showHelp && !tutor.visible && !isPageTurning} /> : null}
        <CelebrationMission
          key={currentCard.slide_id}
          paused={tutor.visible || showHelp || !helpDocumentVisible || isPageTurning}
          onTutor={openTutor}
          onTutorFocus={setTutorMission}
          tutorAnchorRef={missionTutorAnchor}
          cueOrder={missionOrder}
          card={currentCard}
          cardIndex={cardIndex}
          imageSrc={isMissionDecision ? lessonOptionImageSrc(playingTurnImageUrl || currentCard.prompt_image_url || "")
            : currentCard.prompt_image_url ? lessonOptionImageSrc(currentCard.prompt_image_url) : ""}
          interactionReady={missionInstructionReady}
          cueUnavailable={missionDecisionAudioUnavailable}
          clockCues={visualClockCues}
          onDecisionResponse={() => playDecisionSequence("answer")}
          onDecisionAdvance={advanceMissionDecision}
          onDecisionRetry={resetMissionSelection}
          introComplete={missionIntroComplete}
          introReady={missionIntroReady}
          isMobile={isMobile}
          lastResult={lastResult}
          lesson={activeLesson}
          onBegin={() => {
            stopSpeech();
            setMissionIntroComplete(true);
          }}
          onComplete={completeMissionGame}
          onExit={confirmLessonExit}
          onHelp={help.open}
          onMisstep={recordMissionMisstep}
          onPrepareSpeech={prepareMissionSpeech}
          onReplayEnglish={(cueIndex) => { missionCuePosition.current = { card: currentCard.slide_id, index: cueIndex }; playMissionDirections(cueIndex); }}
          onReplayIntro={playMissionIntroNarration}
          onRetrySpeech={() => beginPronunciationRecording({ isRetry: true })}
          onScenePlacement={() => playUiSfx("tilePlace", { debounceMs: 140, volume: 0.64 })}
          resolveImage={lessonOptionImageSrc}
          speech={{
            asking: !missionInstructionReady || (!isPronunciationRecording && !isPronunciationScoring
              && !pronunciationResult && pronunciationStatus === "Listen..."),
            error: pronunciationError,
            outcome: pronunciationOutcome,
            ready: missionSpeechReady,
            recording: isPronunciationRecording,
            result: pronunciationResult,
            scoring: isPronunciationScoring,
            status: pronunciationStatus,
          }}
        />
      </div>
    );
  }

  return (
    <div onPointerDownCapture={help.touchStart} onPointerUpCapture={help.touchEnd}
      onPointerCancelCapture={help.touchEnd} onKeyDownCapture={help.interact}
      inert={isPageTurning} ref={writtenRecognitionPageRef} style={{ ...styles.page, padding: isMobile ? "10px 10px 18px" : styles.page.padding }}>
      {helpPopup}
      {tutorSheet}
      {tutorContext ? <FloatingTutorButton key={activeLesson.id} anchorRef={pageRef} onClick={openTutor}
        visible={started && helpDocumentVisible && !showHelp && !tutor.visible && !isPageTurning} /> : null}
      <div style={shellStyle}>
          <main style={{ ...styles.main, gap: isMobile ? "10px" : styles.main.gap }}>
          <section style={heroStyle}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: compactPracticeHeader ? "8px" : "12px",
              }}
            >
              <MiniSpanGlishLogo onClick={confirmLessonExit} />
              {compactPracticeHeader ? (
                <button
                  type="button"
                  onClick={() =>
                    playPronunciationModel(activePronunciationPrompt)
                  }
                  style={{
                    border: 0,
                    background: "transparent",
                    color: "var(--text)",
                    padding: 0,
                    margin: 0,
                    cursor: "pointer",
                    minWidth: 0,
                    flex: "1 1 auto",
                    textAlign: "center",
                  }}
                  aria-label={`Play pronunciation for ${activePronunciationPrompt}`}
                >
                  <div
                    style={{
                      color: "#8b765d",
                      fontSize: isMobile ? 8 : 9,
                      fontWeight: 900,
                      letterSpacing: "0.08em",
                      lineHeight: 1.1,
                    }}
                  >
                    {lessonLocationLabel(activeLesson)}
                  </div>
                  <h1
                    style={{
                      ...titleStyle,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {pronunciationInstruction()}
                  </h1>
                </button>
              ) : null}
              <button
                type="button"
                aria-label={showHelp ? "Ocultar ayuda" : "Mostrar ayuda"}
                style={{
                  width: isMissionExperience ? 44 : compactPracticeHeader ? (isMobile ? 30 : 36) : isMobile ? 34 : 44,
                  height: isMissionExperience ? 44 : compactPracticeHeader ? (isMobile ? 30 : 36) : isMobile ? 34 : 44,
                  borderRadius: "999px",
                  border: "2px solid rgba(218, 178, 119, 0.58)",
                  background: showHelp ? "#F4C95D" : "rgba(255,255,255,0.74)",
                  color: "#24333A",
                  fontSize: isMissionExperience ? 22 : compactPracticeHeader ? (isMobile ? 16 : 20) : isMobile ? 18 : 24,
                  fontWeight: 700,
                  lineHeight: 1,
                  cursor: "pointer",
                  display: "grid",
                  placeItems: "center",
                  boxShadow: showHelp ? "0 8px 20px rgba(244, 201, 93, 0.28)" : "none",
                }}
                onClick={help.open}
              >
                ?
              </button>
            </div>
            {isMissionExperience ? (
              <>
                <MissionJourney cardIndex={cardIndex} isMobile={isMobile} lastResult={lastResult} lesson={activeLesson} />
                <button
                  aria-label={cardPromptText.trim() ? `Escuchar pista: ${cardPromptText}` : "Pista visual de la misión"}
                  disabled={!cardPromptText.trim()}
                  onClick={playCurrentCardPrompt}
                  style={{
                    background: "rgba(255, 250, 240, 0.96)",
                    border: "1px solid rgba(244, 201, 93, 0.76)",
                    borderRadius: isMobile ? 12 : 16,
                    color: "#24333a",
                    cursor: cardPromptText.trim() ? "pointer" : "default",
                    marginTop: isMobile ? 10 : 14,
                    minHeight: 48,
                    opacity: 1,
                    padding: isMobile ? "9px 11px" : "11px 14px",
                    width: "100%",
                  }}
                  type="button"
                >
                  <span style={{ color: "#8c5700", display: "block", fontSize: 11, fontWeight: 950, letterSpacing: "0.08em", textTransform: "uppercase" }}>
                    Pista actual
                  </span>
                  <span style={{ display: "block", fontSize: isMobile ? "1.18rem" : "1.45rem", fontWeight: 950, lineHeight: 1.15, marginTop: 3 }}>
                    {currentCard.prompt?.trim()
                      ? renderHighlightedTitle(currentCard.prompt)
                      : cardPromptText.trim()
                        ? "Escucha la pista"
                        : "Sigue la instrucción de la misión"}
                  </span>
                </button>
              </>
            ) : learnTranslation.enabled || manualCompletionTranslation ? (
              <div data-learn-translation-prompt style={{ position: "relative", textAlign: "center" }}>
                <div style={{ color: "#8b765d", fontSize: 12, fontWeight: 900 }}>
                  {lessonLocationLabel(activeLesson)} · {lessonStageLabel(activeLesson.id, currentCard.stage)}
                </div>
                <button type="button" onClick={openTeachingTranslation}
                  aria-label={`Ver traducción de ${currentCard.prompt}`}
                  style={{ border: 0, background: "transparent", color: "var(--text)", width: "100%", padding: "0 48px", cursor: "pointer" }}>
                  <h1 style={titleStyle}>{renderHighlightedTitle(currentCard.stage === "Learn" && playingVisualTurn?.spanish_translation ? playingVisualTurn.text : currentCard.prompt)}</h1>
                  {learnTranslation.enabled || teachingTranslationVisible ? <span data-learn-translation aria-hidden={!teachingTranslationVisible}
                    aria-live={manualCompletionTranslation ? "polite" : undefined}
                    style={{ display: "block", minHeight: 20, fontSize: 14, lineHeight: "20px",
                      color: "#58656b", fontWeight: 700, visibility: teachingTranslationVisible ? "visible" : "hidden" }}>
                    {learnTranslationText(currentCard, playingVisualTurn?.spanish_translation || currentCard.spanish_translation,
                      manualTeachingTranslationKey === teachingCardKey)}
                  </span> : null}
                </button>
                <button type="button" aria-label={`Repetir: ${cardReplayText}`} onClick={playCurrentCardPrompt}
                  style={{ position: "absolute", right: 0, top: "30%", width: 48, height: 48,
                    border: 0, borderRadius: "50%", background: "#278d70", color: "white", cursor: "pointer" }}>
                  <svg aria-hidden="true" viewBox="0 0 28 28" width="28" height="28">
                    <path d="M7 11h3l4-3v12l-4-3H7z" fill="currentColor" />
                    <path d="M17 10q4 4 0 8m3-10q6 6 0 12" fill="none" stroke="currentColor" strokeWidth="1.4" />
                  </svg>
                </button>
              </div>
            ) : !compactPracticeHeader && !isSentenceCard ? (
              <button
                type="button"
                disabled={!isPronunciationCard && !cardReplayText.trim()}
                onClick={playCurrentCardPrompt}
                style={{
                  border: 0,
                  background: "transparent",
                  color: "var(--text)",
                  padding: isWrittenRecognize(currentCard) ? "0 36px" : 0,
                  margin: 0,
                  position: isWrittenRecognize(currentCard) ? "relative" : undefined,
                  cursor: isPronunciationCard || cardReplayText.trim() ? "pointer" : "default",
                  width: "100%",
                }}
                aria-label={
                  isPronunciationCard || cardReplayText.trim()
                    ? `Play pronunciation for ${isPronunciationCard ? activePronunciationPrompt : cardReplayText}`
                    : currentCard.prompt?.trim() || lessonStageLabel(activeLesson.id, currentCard.stage)
                }
              >
                {isWrittenRecognize(currentCard) && cardReplayText.trim() ? (
                  <span aria-hidden="true" data-written-prompt-speaker style={{ position: "absolute", right: -8, top: "50%", transform: "translateY(-50%)", width: 44, height: 44, display: "grid", placeItems: "center" }}>
                    <svg viewBox="0 0 28 28" width="28" height="28">
                      <circle cx="14" cy="14" r="14" fill="#278d70" />
                      <path d="M7 11h3l4-3v12l-4-3H7z" fill="white" />
                      <path d="M17 10q4 4 0 8m3-10q6 6 0 12" fill="none" stroke="white" strokeWidth="1.4" strokeLinecap="round" />
                    </svg>
                  </span>
                ) : null}
                <div
                  style={{
                    color: "#8b765d",
                    fontSize: isMobile ? 8 : 9,
                    fontWeight: 900,
                    letterSpacing: "0.08em",
                    lineHeight: 1.1,
                    textTransform: "uppercase",
                  }}
                >
                  {lessonLocationLabel(activeLesson)}
                </div>
                {currentCard.stage ? (
                  <div
                    style={{
                      marginTop: isMobile ? 4 : 6,
                      fontSize: isMobile ? 11 : 12,
                      letterSpacing: "0.08em",
                      textTransform: "uppercase",
                      color: "var(--muted)",
                      fontWeight: 800,
                    }}
                  >
                    {lessonStageLabel(activeLesson.id, currentCard.stage)}
                  </div>
                ) : null}
                <h1 style={titleStyle}>
                  {/* Section instructions are Spanish in every unit, shared with the app header. */}
                  {isPronunciationCard
                    ? pronunciationInstruction()
                    : usesCompactListenInstruction(currentCard.stage, currentCard.prompt || "")
                      ? listeningChoiceInstruction(currentCard.options)
                      : usesCompactRecognizeInstruction(currentCard.stage, currentCard.prompt || "")
                        ? lessonHeaderPromptText(activeLesson.id, currentCard.stage, "", currentCard.options)
                        : renderHighlightedTitle(currentCard.prompt)}
                </h1>
              </button>
            ) : null}
            {showOptionTranslateButton && !isSentenceCard ? (
              <button type="button" data-option-translate onClick={() => { help.interact(); optionTranslation.open(); }}
                aria-label="Traducir las opciones al español"
                style={{ display: "inline-flex", alignItems: "center", gap: 6, margin: "6px auto 0", minHeight: 32,
                  padding: "4px 14px", borderRadius: 16, cursor: "pointer", fontSize: 14, fontWeight: 800,
                  color: "#176b5d", background: optionTranslationsVisible ? "#d6efe8" : "#eef7f4",
                  border: `1px solid ${optionTranslationsVisible ? "#23856f" : "#9fcfc2"}` }}>
                <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16">
                  <path d="M4 5h9M8.5 3v2M6 5c0 4 3 7 6 8M11 5c-1 4-4 7-7 8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  <path d="M13 21l4-10 4 10M14.5 17.5h5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {OPTION_TRANSLATION_BUTTON_LABEL}
              </button>
            ) : null}
          </section>

          {currentCard.context_es ? <p data-lesson-story-context aria-live="polite"
            style={{ color: "#4d5559", fontSize: 14, lineHeight: 1.35, textAlign: "center", margin: "6px 10px" }}>
            {currentCard.context_es}
          </p> : null}
          {isSentenceCard ? <SentenceConstruction key={cardIndex} card={currentCard} vocabulary={activeLesson.vocabulary || []} surfaceRef={pageRef}
            selected={selectedOptionIds} result={lastResult} location={lessonLocationLabel(activeLesson)} showHelp={false} helpOpen={showHelp || tutor.visible}
            onTutor={tutorContext ? openTutor : undefined}
            playbackError={constructionReplyState === "error"}
            onChange={evaluateChoiceSelection} onReplay={lastResult === "correct" && currentCard.success_audio_turns?.length ? playConstructionResponse : playCurrentCardPrompt} onRetry={resetMissionSelection}
            clockCues={visualClockCues} imageSrc={lessonOptionImageSrc(playingTurnImageUrl || currentCard.prompt_image_url)}
            imageUrl={playingTurnImageUrl || currentCard.prompt_image_url} speakerRole={visualSpeakerRole} /> : (
          <section ref={pageRef} data-lesson-page style={boardStyle}>
            {activeTurnImageUrl || currentCard.prompt_image_url ? (
              <div
                style={{
                  width: isMissionTileCard
                    ? "min(100%, 400px)"
                    : useCompactCompletionTiles
                      ? "min(100%, 450px)"
                      : "min(100%, 760px)",
                  margin: isMobile ? "0 auto 10px" : "0 auto 16px",
                  borderRadius: isMobile ? "18px" : "22px",
                  overflow: "hidden",
                  border: "3px solid rgba(36, 51, 58, 0.12)",
                  background: "#f2ebde",
                  boxShadow: "0 14px 30px rgba(22, 33, 39, 0.1)",
                  position: "relative",
                }}
              >
                <img
                  key={replyImage ? promptImageLoadKey : undefined}
                  src={lessonOptionImageSrc(activeTurnImageUrl || currentCard.prompt_image_url)}
                  onLoad={replyImage ? onPromptImageReady : undefined}
                  alt={currentCard.prompt || (isMissionExperience ? `Escena visual del reto ${cardIndex + 1}` : "")}
                  data-written-recognition-media={fitWrittenRecognition ? true : undefined}
                  style={{
                    display: "block",
                    width: "100%",
                    aspectRatio: "3 / 2",
                    filter: isLockedMissionFinale ? "blur(9px) saturate(0.28) brightness(0.7)" : "none",
                    objectFit: "cover",
                    objectPosition: "center",
                    transform: isLockedMissionFinale ? "scale(1.04)" : "none",
                    ...(fitWrittenRecognition && writtenMediaHeight !== null
                      ? { height: writtenMediaHeight, aspectRatio: "auto", objectFit: "contain" }
                      : {}),
                  }}
                />
                <SpeakerBubble imageUrl={activeTurnImageUrl || currentCard.prompt_image_url} speakerRole={visualSpeakerRole} />
                <TeachingClocks cues={visualClockCues} />
                {isLockedMissionFinale ? (
                  <div
                    aria-hidden="true"
                    style={{
                      alignItems: "center",
                      background: "rgba(23, 63, 67, 0.42)",
                      color: "#fffaf0",
                      display: "flex",
                      fontSize: isMobile ? 13 : 16,
                      fontWeight: 950,
                      inset: 0,
                      justifyContent: "center",
                      letterSpacing: "0.04em",
                      padding: 16,
                      position: "absolute",
                      textAlign: "center",
                      textShadow: "0 2px 8px rgba(0,0,0,0.42)",
                    }}
                  >
                    Encuentro final bloqueado · Completa el último reto
                  </div>
                ) : null}
              </div>
            ) : null}
            {isMissionTileCard ? (
              <div style={{ margin: "0 auto 9px", maxWidth: 620, minWidth: 0, width: "100%" }}>
                <div
                  style={{ color: "#6a4c25", fontSize: 13, fontWeight: 900, marginBottom: 5, textAlign: "center" }}
                >
                  {currentCard.interaction_type === "mission-word-parts"
                    ? "Forma la palabra"
                    : "Ordena la oración"}
                </div>
                <div
                  aria-label={`Respuesta: ${optionLabelsForIds(currentCard, selectedOptionIds).join(
                    currentCard.interaction_type === "mission-word-parts" ? "-" : " "
                  ) || "vacia"}`}
                  aria-live="polite"
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    const optionId = event.dataTransfer.getData("text/plain");
                    if (optionId) handleChoice(optionId);
                  }}
                  style={{
                    alignItems: "center",
                    background: lastResult === "correct"
                      ? "var(--green-soft)"
                      : lastResult === "wrong"
                        ? "var(--red-soft)"
                        : "#fff9e9",
                    border: `2px ${lastResult ? "solid" : "dashed"} ${
                      lastResult === "correct" ? "var(--green)" : lastResult === "wrong" ? "var(--red)" : "#d6b65a"
                    }`,
                    borderRadius: 16,
                    display: "grid",
                    gap: isMobile ? 5 : 8,
                    gridTemplateColumns: missionTileGridColumns,
                    maxWidth: "100%",
                    minHeight: isMobile ? 58 : 68,
                    minWidth: 0,
                    padding: isMobile ? 6 : 8,
                    width: "100%",
                  }}
                >
                  {orderedCorrectOptionIds(currentCard).map((optionId, index) => (
                    <div
                      key={`${optionId}-${index}`}
                      style={{
                        alignItems: "center",
                        background: "#fff",
                        borderBottom: "3px solid #9b7a39",
                        borderRadius: 8,
                        color: "#1d5f54",
                        display: "flex",
                        fontSize: "clamp(0.95rem, 3.8vw, 1.3rem)",
                        fontWeight: 900,
                        justifyContent: "center",
                        minHeight: 48,
                        minWidth: 0,
                        overflowWrap: "anywhere",
                        padding: "5px 6px",
                        wordBreak: "normal",
                        whiteSpace: "normal",
                      }}
                    >
                      {optionLabelsForIds(currentCard, selectedOptionIds)[index] || "___"}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            <div style={choiceGridStyle}>
              {currentCard.options.map((option, optionIndex) => {
                const optionPrompt = optionPracticePrompt(option);
                const optionLabel = option.label || optionPrompt || option.id;
                const hasOptionImage = Boolean(option.image_url);
                const actionVideoName = !teachingImageUrl && !isPronunciationCard && !useStillOnlyLesson17Comparison
                  ? lessonActionVideo(option.image_url, currentCard.options.length)
                  : null;
                const actionPosterSrc = currentCard.options.length === 2 && actionVideoName
                  ? lessonTwoCardActionPosterSrc(option.image_url)
                  : null;
                const optionImageStyle = hasOptionImage
                  ? { ...responsiveImageStyle, objectPosition: optionMediaObjectPosition(option.image_url) }
                  : responsiveImageStyle;
                const isSelectedChoice = selectedOptionIds.length
                  ? selectedOptionIds.includes(option.id)
                  : selectedOptionId === option.id;
                const isPartialSequenceSelection = orderedCorrectOptionIds(currentCard).length > 1
                  && lastResult === null
                  && isSelectedChoice;
                const showActionVideo = Boolean(actionVideoName) && (
                  currentCard.options.length === 1 ||
                  (isSelectedChoice && lastResult === "correct")
                );
                const isActivePronunciationOption =
                  isPronunciationCard && optionIndex === activePronunciationOptionIndex && lastResult !== "correct";
                const isCompletedPronunciationOption =
                  isPronunciationCard && completedPronunciationOptions.includes(option.id);
                const completedPronunciationResult = isPronunciationCard ? completedPronunciationResults[option.id] : null;
                const completedPronunciationSummary = completedPronunciationResult
                  ? summarizePronunciationScore(completedPronunciationResult)
                  : null;
                const pronunciationCardStyle = isPronunciationCard
                  ? {
                      cursor: "default",
                      border: isActivePronunciationOption
                        ? "4px solid var(--text)"
                        : isCompletedPronunciationOption
                          ? "3px solid rgba(47, 143, 98, 0.32)"
                          : "3px solid rgba(36, 51, 58, 0.12)",
                      boxShadow: isActivePronunciationOption
                        ? "0 14px 30px rgba(22, 33, 39, 0.14)"
                        : isCompletedPronunciationOption
                          ? "0 10px 24px rgba(47, 143, 98, 0.12)"
                          : styles.cardButton.boxShadow,
                    }
                  : {};
                const CardTag = isPronunciationCard ? "div" : "button";

                return (
                  <CardTag
                    key={option.id}
                    {...(isPronunciationCard ? { role: "group" } : { type: "button", disabled: replyScenePending })}
                    aria-pressed={!isPronunciationCard && isMissionTileCard ? isSelectedChoice : undefined}
                    style={{
                      ...cardStyleFor(option.id),
                      ...pronunciationCardStyle,
                      ...(isThreeOptionCard && !useCompactCompletionTiles && !isMobile && optionIndex === 2
                        ? centeredThirdOptionStyle
                        : {}),
                      borderRadius: isMobile ? "18px" : styles.cardButton.borderRadius,
                      padding: isPronunciationCard
                        ? isMobile
                          ? "8px"
                          : "10px"
                        : isFourOptionCard
                          ? isMobile
                            ? "4px"
                            : "6px"
                          : isMobile
                            ? "6px"
                            : styles.cardButton.padding,
                      ...(isMissionTileCard
                        ? { maxWidth: "100%", minHeight: 44, minWidth: 0, width: "100%" }
                        : {}),
                    }}
                    onClick={isPronunciationCard ? undefined : () => handleChoice(option.id)}
                    draggable={isMissionTileCard && !isSelectedChoice && lastResult !== "correct"}
                    onDragStart={isMissionTileCard
                      ? (event) => {
                          event.dataTransfer.effectAllowed = "move";
                          event.dataTransfer.setData("text/plain", option.id);
                        }
                      : undefined}
                    {...(!isPronunciationCard
                      ? { disabled: lastResult === "correct" || isPartialSequenceSelection || awaitingConstructionRetry(currentCard, lastResult) }
                      : {})}
                  >
                    {isPronunciationCard ? (
                      <div
                        style={{
                          border: "1px solid var(--line)",
                          borderRadius: "16px",
                          background: isCompletedPronunciationOption
                              ? "#ecfff3"
                              : "#fff",
                          padding: isMobile ? "7px" : "10px",
                          marginBottom: isMobile ? 7 : 10,
                          display: "grid",
                          gap: isMobile ? "6px" : "8px",
                          minHeight: isMobile ? 0 : 92,
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: isMobile ? "8px" : "12px",
                            fontSize: isMobile ? 18 : 22,
                            fontWeight: 800,
                            lineHeight: 1.15,
                            color: "var(--text)",
                            textAlign: "left",
                          }}
                        >
                          <button
                            type="button"
                            style={{
                              border: 0,
                              background: "transparent",
                              color: "inherit",
                              padding: 0,
                              margin: 0,
                              minWidth: 0,
                              textAlign: "left",
                              font: "inherit",
                              fontWeight: "inherit",
                              cursor: "pointer",
                            }}
                            aria-label={`Escuchar frase ${optionPrompt}`}
                            title={`Escuchar frase ${optionPrompt}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              playPronunciationModel(optionPrompt, option.id);
                            }}
                          >
                            {renderPronunciationPromptHeader(optionPrompt, option.id, isActivePronunciationOption)}
                          </button>
                          {isActivePronunciationOption ? (
                            <span style={{ flex: "0 0 auto" }}>{renderListeningCue()}</span>
                          ) : null}
                        </div>
                        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: isMobile ? "6px" : "8px" }}>
                          {isActivePronunciationOption && isPronunciationRecording
                            ? renderLivePronunciationSyllableProgress()
                            : isActivePronunciationOption
                            ? renderPronunciationPhrase(optionPrompt, pronunciationSummary, pronunciationResult, {
                                interactive: true,
                                optionId: option.id,
                              })
                            : completedPronunciationResult
                              ? renderPronunciationPhrase(
                                  optionPrompt,
                                  completedPronunciationSummary,
                                  completedPronunciationResult,
                                  { interactive: true, optionId: option.id }
                                )
                              : renderEmptyPronunciationPhrase(optionPrompt, { interactive: true, optionId: option.id })}
                        </div>
                        {isActivePronunciationOption && pronunciationResult ? (
                          <div
                            className={pronunciationOutcome.accepted ? "pronunciation-success-message" : undefined}
                            style={{
                              color: pronunciationOutcome.accepted ? "var(--green)" : "#7a4d00",
                              fontSize: 13,
                              fontWeight: 700,
                              lineHeight: 1.35,
                              textAlign: "left",
                            }}
                          >
                            {pronunciationOutcome.accepted ? "✨ " : ""}
                            {pronunciationOutcome.message}
                            {pronunciationOutcome.accepted ? " ✨" : ""}
                            {!pronunciationOutcome.accepted && pronunciationAttempt >= 2
                              ? " Seguimos practicando en la próxima tarjeta."
                              : ""}
                          </div>
                        ) : null}
                        {isActivePronunciationOption && (pronunciationError || (pronunciationResult && !pronunciationOutcome.accepted)) ? (
                          <div
                            style={{
                              display: "flex",
                              flexWrap: "wrap",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: isMobile ? 8 : 10,
                            }}
                          >
                            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, flex: "1 1 260px" }}>
                              {pronunciationError ? (
                                <div style={{ color: "var(--red)", fontWeight: 700, lineHeight: 1.35, textAlign: "left" }}>
                                  {pronunciationError}
                                </div>
                              ) : null}
                              {pronunciationNoSpeechFailure ? (
                                <button
                                  type="button"
                                  disabled={isPronunciationRecording || isPronunciationScoring}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    void beginPronunciationRecording({ isRetry: true });
                                  }}
                                  style={{
                                    border: 0,
                                    borderRadius: 999,
                                    background: "var(--green)",
                                    color: "#fff",
                                    cursor: isPronunciationRecording || isPronunciationScoring ? "default" : "pointer",
                                    font: "inherit",
                                    fontWeight: 800,
                                    padding: "9px 16px",
                                    opacity: isPronunciationRecording || isPronunciationScoring ? 0.6 : 1,
                                  }}
                                >
                                  Reintentar
                                </button>
                              ) : null}
                            </div>
                            {pronunciationResult && !pronunciationOutcome.accepted ? renderMouthCoach(pronunciationSummary) : null}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                    {hasOptionImage ? (
                      showActionVideo ? (
                        <LessonActionMedia
                          alt={optionLabel}
                          imageUrl={option.image_url}
                          posterSrc={actionPosterSrc}
                          style={optionImageStyle}
                          videoName={actionVideoName}
                        />
                      ) : (
                        <><img src={actionPosterSrc || lessonOptionImageSrc(teachingImageUrl || option.image_url)} alt={optionLabel}
                          onLoad={learnTranslation.enabled ? () => setLoadedTeachingImageKey(teachingCardKey) : undefined}
                          data-written-recognition-media={fitWrittenRecognition ? true : undefined} style={optionImageStyle} />
                          <SpeakerBubble imageUrl={teachingImageUrl || option.image_url}
                            speakerRole={currentCard.options.length === 1 ? visualSpeakerRole : optionSpeaker(currentCard, option.image_url)} />
                          <TeachingClocks cues={currentCard.options.length === 1 ? visualClockCues : visibleClockCues(currentCard, option.clock_cues, lastResult === 'correct')} /></>
                      )
                    ) : (
                      <div
                        style={{
                          boxSizing: "border-box",
                          height: "100%",
                          minHeight: compactWrittenRecognitionChoices ? 44 : isMissionTileCard
                            ? (isMobile ? 72 : 88)
                            : useCompactCompletionTiles ? (isMobile ? 64 : 82) : isMobile ? 116 : 172,
                          display: "grid",
                          placeItems: "center",
                          borderRadius: isMobile ? "14px" : "18px",
                          background: "linear-gradient(135deg, #fffdf9, #fff4df)",
                          border: "1px solid rgba(218, 178, 119, 0.56)",
                          color: "var(--text)",
                          fontSize: compactWrittenRecognitionChoices ? "clamp(20px, 6vw, 24px)" : isMissionTileCard
                            ? isMobile
                              ? "clamp(0.88rem, 4.2vw, 1.05rem)"
                              : "clamp(1rem, 2.2vw, 1.35rem)"
                            : useCompactCompletionTiles ? (isMobile ? 22 : 30) : isMobile ? 26 : 38,
                          fontWeight: 900,
                          lineHeight: 1.12,
                          overflowWrap: isMissionTileCard ? "anywhere" : undefined,
                          textAlign: "center",
                          padding: compactWrittenRecognitionChoices ? "8px 12px" : isMissionTileCard
                            ? (isMobile ? "12px 9px" : "15px 12px")
                            : isMobile ? "18px 14px" : "28px 20px",
                        }}
                      >
                        <span>
                          {renderVocabulary(optionLabel)}
                          {optionTranslationText(option, optionTranslationsVisible) ? (
                            <span data-option-translation aria-live="polite"
                              style={{ display: "block", marginTop: 4, color: "#4d5a60", fontWeight: 700,
                                fontSize: isMobile ? 15 : 19, lineHeight: 1.25 }}>
                              {optionTranslationText(option, optionTranslationsVisible)}
                            </span>
                          ) : null}
                        </span>
                      </div>
                    )}
                  </CardTag>
                );
              })}
            </div>
            {isMissionTileCard ? (
              <div style={{ display: "grid", gap: 5, justifyItems: "center", marginTop: 8 }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center", maxWidth: "100%" }}>
                  <button
                    aria-label="Deshacer ultima ficha"
                    disabled={lastResult === "correct" || selectedOptionIds.length === 0}
                    onClick={undoMissionSelection}
                    style={{
                      ...styles.subtleButton,
                      minHeight: 48,
                      opacity: lastResult === "correct" || selectedOptionIds.length === 0 ? 0.45 : 1,
                      padding: "8px 14px",
                      width: "auto",
                    }}
                    type="button"
                  >
                    Deshacer
                  </button>
                  <button
                    aria-label="Reiniciar respuesta"
                    disabled={lastResult === "correct" || selectedOptionIds.length === 0}
                    onClick={resetMissionSelection}
                    style={{
                      ...styles.subtleButton,
                      minHeight: 48,
                      opacity: lastResult === "correct" || selectedOptionIds.length === 0 ? 0.45 : 1,
                      padding: "8px 14px",
                      width: "auto",
                    }}
                    type="button"
                  >
                    Reiniciar
                  </button>
                </div>
                <div style={{ color: "var(--muted)", fontSize: 12, fontWeight: 700 }}>
                  Toca o arrastra las fichas en orden.
                </div>
              </div>
            ) : null}

            <div style={{ marginTop: fitWrittenRecognition ? 8 : 20, minHeight: fitWrittenRecognition ? 88 : undefined }}>
              {lastResult === "correct" ? (
                <div style={{ ...styles.feedback, ...(fitWrittenRecognition ? { padding: "8px 10px" } : {}), background: "var(--green-soft)", color: "var(--green)" }}>
                  {isWrittenRecognize(currentCard) && currentCard.answer_audio_text?.trim()
                    ? <div>{currentCard.answer_audio_text}</div> : null}
                  Correcto. Vamos a la siguiente tarjeta...
                </div>
              ) : null}
              {lastResult === "wrong" ? (
                <div style={{ ...styles.feedback, ...(fitWrittenRecognition ? { padding: "8px 10px" } : {}), background: "var(--red-soft)", color: "var(--red)" }}>
                  <div>{WRONG_FEEDBACK}</div>
                  <div
                    style={{
                      color: "#6f4b24",
                      fontSize: isMobile ? 13 : 15,
                      fontWeight: 750,
                      lineHeight: 1.35,
                      marginTop: 4,
                    }}
                  >
                    {getLessonMistakeHint(currentCard, selectedOptionIds.length ? selectedOptionIds : selectedOptionId)}
                  </div>
                  {tutorContext ? <TutorButton more onClick={openTutor} /> : null}
                  {awaitingConstructionRetry(currentCard, lastResult) ? <button type="button"
                    onClick={resetMissionSelection} style={{ ...styles.subtleButton, minHeight: 48, marginTop: 8 }}>Reintentar</button> : null}
                </div>
              ) : null}
            </div>

            {isMissionExperience ? (
              <div
                style={{
                  alignItems: "center",
                  background: "#ecf6f1",
                  border: "1px solid #b8d9ce",
                  borderRadius: isMobile ? 14 : 18,
                  display: "flex",
                  gap: 12,
                  justifyContent: "space-between",
                  marginTop: isMobile ? 10 : 20,
                  padding: isMobile ? "8px 10px" : "12px 16px",
                }}
              >
                <div style={{ textAlign: "left" }}>
                  <div style={{ color: "#1b6658", fontSize: 11, fontWeight: 900, letterSpacing: "0.07em", textTransform: "uppercase" }}>
                    Misión en progreso
                  </div>
                  <div style={{ color: "var(--text)", fontSize: isMobile ? 14 : 16, fontWeight: 850 }}>
                    Reto {cardIndex + 1} de {totalCards}
                  </div>
                </div>
                <button
                  aria-label="Salir de la misión"
                  onClick={confirmLessonExit}
                  style={isMobile
                    ? { ...styles.iconOnlyButton, height: 44, minWidth: 44, width: 44 }
                    : { ...styles.subtleButton, minHeight: 48, width: "auto", padding: "10px 14px" }}
                  title="Salir de la misión"
                  type="button"
                >
                  {isMobile ? <HomeIcon /> : "Salir de la misión"}
                </button>
              </div>
            ) : (
              <div
                style={{
                  marginTop: isMobile ? 10 : 20,
                  padding: isMobile ? "8px 10px" : "14px 18px",
                  borderRadius: isMobile ? "14px" : "18px",
                  background: "var(--surface-2)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: isMobile ? 10 : 14,
                }}
              >
                <div>
                  <div style={{ fontSize: 11, letterSpacing: "0.06em", color: "var(--muted)", textTransform: "uppercase" }}>
                    Progreso
                  </div>
                  <div style={{ fontSize: isMobile ? 18 : 22, fontWeight: 700 }}>{progressLabel}</div>
                </div>
                <div>
                  <div style={{ fontSize: 11, letterSpacing: "0.06em", color: "var(--muted)", textTransform: "uppercase" }}>
                    Puntaje
                  </div>
                  <div style={{ fontSize: isMobile ? 18 : 22, fontWeight: 700 }}>{reviewQueue.length && lessonResult ? `${resultSummary(lessonResult).percentage}%` : score}</div>
                </div>
                {!isMobile ? (
                  <div style={{ color: "var(--muted)", fontSize: 12 }}>Voz de practica generada con IA.</div>
                ) : null}
                <button
                  type="button"
                  style={isMobile ? styles.iconOnlyButton : { ...styles.subtleButton, width: "auto", padding: "10px 14px" }}
                  aria-label="Volver a lecciones"
                  title="Volver a lecciones"
                  onClick={confirmLessonExit}
                >
                  {isMobile ? <HomeIcon /> : "Lecciones"}
                </button>
              </div>
            )}
          </section>)}
        </main>
      </div>
    </div>
  );
}
