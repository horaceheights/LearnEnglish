/** Shared geometry and preferences for the optional lesson tutor. */
export const TUTOR_BUTTON_SIZE = 48;
export const TUTOR_DRAG_THRESHOLD = 6;
export const TUTOR_VOICE_PREFERENCE_KEY = 'spanglish:tutor:voice:v1';
let voiceIntent = false;
/** The open tutor's voice choice: when on, the server starts speaking a reply while writing it. */
export function setTutorVoiceIntent(on: boolean) { voiceIntent = on; }
export function tutorVoiceIntent() { return voiceIntent; }
export type TutorActivityState = 'available' | 'thinking' | 'listening' | 'speaking';
export type TutorPoint = { x: number; y: number };
export type TutorBounds = { left: number; top: number; right: number; bottom: number };

export function clampTutorPosition(point: TutorPoint, bounds: TutorBounds): TutorPoint {
  return {
    x: Math.max(bounds.left, Math.min(point.x, Math.max(bounds.left, bounds.right - TUTOR_BUTTON_SIZE))),
    y: Math.max(bounds.top, Math.min(point.y, Math.max(bounds.top, bounds.bottom - TUTOR_BUTTON_SIZE))),
  };
}
/** Lower-right corner of the lesson area, clear of the prompt and answers (user decision 2026-12-14). */
export function initialTutorPosition(bounds: TutorBounds): TutorPoint {
  return clampTutorPosition({ x: bounds.right - TUTOR_BUTTON_SIZE, y: bounds.bottom - TUTOR_BUTTON_SIZE }, bounds);
}
export function tutorDragMoved(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) > TUTOR_DRAG_THRESHOLD;
}
