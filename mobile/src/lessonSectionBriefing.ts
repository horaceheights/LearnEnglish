import { lessonStageLabel } from './lessonInstructions';
import { isMissionLesson } from './missionExperience';
import { lessonStageColorForSegment } from './lessonStageTheme';
import type { Lesson, LessonCard } from './types';
import type { UiLanguage } from './uiText';

// A briefing is derived from the authored stage boundaries, never authored as a
// card. Lesson card counts are pinned by the backend structure tests and the
// release-integrity course fingerprint, so this surface must not change them.
// What the squirrel says there comes from sectionHost.ts.

export type SectionBriefingKind = 'opening' | 'bridge';

export type SectionBriefing = {
  accentColor: string;
  doneSegmentIndex: number | null;
  doneStage: string | null;
  kind: SectionBriefingKind;
  nextCardIndex: number;
  nextCount: number;
  /** How the next section works, as a Spanish `ui()` text; null for a stage outside the five-stage shell. */
  nextHint: string | null;
  nextLabel: string;
  nextStage: string;
};

const STAGE_HINTS: Record<string, string> = {
  Learn: 'Esta sección avanza sola',
  Listen: 'Escucha y elige',
  Recognize: 'Elige la opción correcta',
  Speak: 'Escucha y repite',
  Use: 'Completa la frase',
};

type StageSegment = { end: number; index: number; stage: string; start: number };

export function lessonStageSegments(cards: readonly LessonCard[]): StageSegment[] {
  const segments: StageSegment[] = [];
  cards.forEach((card, cardIndex) => {
    const previous = segments[segments.length - 1];
    if (previous && previous.stage === card.stage) {
      previous.end = cardIndex;
      return;
    }
    segments.push({ end: cardIndex, index: segments.length, stage: card.stage, start: cardIndex });
  });
  return segments;
}

function segmentAt(segments: StageSegment[], cardIndex: number): StageSegment | null {
  return segments.find((segment) => cardIndex >= segment.start && cardIndex <= segment.end) || null;
}

export function sectionBriefingForBoundary(
  lesson: Lesson | null | undefined,
  fromIndex: number | null,
  language: UiLanguage = 'es',
): SectionBriefing | null {
  if (!lesson || !Array.isArray(lesson.cards) || lesson.cards.length === 0) return null;
  // Missions present one continuous story and must never show the stage journey.
  if (isMissionLesson(lesson)) return null;

  const segments = lessonStageSegments(lesson.cards);
  if (segments.length < 2) return null;

  const isOpening = fromIndex === null;
  const nextCardIndex = isOpening ? 0 : fromIndex + 1;
  if (!isOpening) {
    const current = lesson.cards[fromIndex];
    const next = lesson.cards[nextCardIndex];
    if (!current || !next || current.stage === next.stage) return null;
  }

  const nextSegment = segmentAt(segments, nextCardIndex);
  if (!nextSegment) return null;

  const doneSegment = isOpening ? null : segmentAt(segments, fromIndex);

  return {
    accentColor: lessonStageColorForSegment(nextSegment.index),
    doneSegmentIndex: doneSegment ? doneSegment.index : null,
    doneStage: doneSegment ? doneSegment.stage : null,
    kind: isOpening ? 'opening' : 'bridge',
    nextCardIndex,
    nextCount: nextSegment.end - nextSegment.start + 1,
    nextHint: STAGE_HINTS[nextSegment.stage] ?? null,
    nextLabel: lessonStageLabel(lesson.id, nextSegment.stage, language),
    nextStage: nextSegment.stage,
  };
}
