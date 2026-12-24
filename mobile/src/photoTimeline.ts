import type { PhotoTimeline } from './types';

/**
 * A Learn card that teaches a past sentence shows three photos read left to
 * right as yesterday, today and tomorrow; the day being spoken about is the
 * bigger one (user decision 2026-11-29). Tomorrow is shown faded and is never
 * the focus until the future is taught.
 */
export type TimelineDay = 'yesterday' | 'today' | 'tomorrow';
export type TimelineFocus = 'yesterday' | 'today';

export const TIMELINE_DAYS: readonly TimelineDay[] = ['yesterday', 'today', 'tomorrow'];

/**
 * Day names in the learner's own language, for screen readers only: no writing is drawn on the
 * photos, which serve every course and help language (user decision 2026-12-04).
 */
export const TIMELINE_LABELS: Record<'es' | 'en' | 'de' | 'fr', Record<TimelineDay, string>> = {
  es: { yesterday: 'ayer', today: 'hoy', tomorrow: 'mañana' },
  en: { yesterday: 'yesterday', today: 'today', tomorrow: 'tomorrow' },
  de: { yesterday: 'gestern', today: 'heute', tomorrow: 'morgen' },
  fr: { yesterday: 'hier', today: "aujourd'hui", tomorrow: 'demain' },
};

/** The day the current voice is talking about; the authored focus when no voice is playing. */
export function timelineFocus(timeline: PhotoTimeline, playingTurnImageUrl?: string | null): TimelineFocus {
  if (playingTurnImageUrl === timeline.yesterday) return 'yesterday';
  if (playingTurnImageUrl === timeline.today) return 'today';
  return timeline.focus;
}

export const TIMELINE_GAP = 8;

/** Square sides that fill the frame's width: the focused photo is twice the side of the others. */
export function timelineSquares(frameWidth: number, frameHeight: number) {
  const byWidth = (frameWidth - 2 * TIMELINE_GAP) / 2;
  const byHeight = frameHeight;
  const big = Math.max(0, Math.floor(Math.min(byWidth, byHeight)));
  return { big, small: Math.floor(big / 2) };
}
