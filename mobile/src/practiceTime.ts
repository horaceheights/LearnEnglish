// Daily goal per language (user decision 2026-11-28,
// docs/product/multilingual-architecture.md): active lesson time counts per target
// language and learner-local day. Meeting the goal is celebrated without stopping
// the lesson; the home shows days met this week against the planned days.
import type { LearnerLanguage } from './learnerLanguages';
import type { TargetLanguage } from './uiText';

export type PracticeDay = { target: TargetLanguage; day: string; seconds: number };
export type PracticeEntry = PracticeDay & { dirty?: boolean };
/** One day of the current week, Monday first (2026-12-02 goal card). */
export type PracticeWeekDay = { day: string; met: boolean; today: boolean; future: boolean };
export type PracticeWeek = {
  todayMinutes: number; goalMinutes: number; goalMet: boolean;
  daysMet: number; daysPlanned: number;
  /** Monday to Sunday of this week. */
  days: PracticeWeekDay[];
  /** Days in a row that met the goal, up to today; a day not yet met today keeps yesterday's run alive. */
  streak: number;
};

/** Time without a tap after which the timer stops counting. */
export const PRACTICE_IDLE_SECONDS = 60;
export const MAX_DAY_SECONDS = 86400;

export function localDay(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function practiceSeconds(entries: PracticeDay[], target: TargetLanguage, day: string): number {
  return entries.find(entry => entry.target === target && entry.day === day)?.seconds || 0;
}

/** Adds seconds this device practiced and marks the day for upload. */
export function addPractice(entries: PracticeEntry[], target: TargetLanguage, day: string, seconds: number): PracticeEntry[] {
  if (seconds <= 0) return entries;
  const current = entries.find(entry => entry.target === target && entry.day === day);
  const total = Math.min(MAX_DAY_SECONDS, Math.round((current?.seconds || 0) + seconds));
  return [...entries.filter(entry => entry !== current), { target, day, seconds: total, dirty: true }];
}

/** Server and device totals merge to the larger one; an equal server total settles an upload. */
export function mergePractice(local: PracticeEntry[], remote: PracticeDay[]): PracticeEntry[] {
  const merged = local.map(entry => ({ ...entry }));
  for (const item of remote) {
    const current = merged.find(entry => entry.target === item.target && entry.day === item.day);
    if (!current) merged.push({ target: item.target, day: item.day, seconds: item.seconds });
    else if (item.seconds >= current.seconds) { current.seconds = item.seconds; current.dirty = false; }
  }
  return merged;
}

function mondayOf(day: string): Date {
  const [year, month, date] = day.split('-').map(Number);
  const value = new Date(year, month - 1, date);
  value.setDate(value.getDate() - ((value.getDay() + 6) % 7));
  return value;
}

export function practiceWeek(entries: PracticeDay[], language: LearnerLanguage, today = localDay()): PracticeWeek {
  const goalSeconds = language.dailyMinutes * 60;
  const monday = mondayOf(today);
  const met = (key: string) => practiceSeconds(entries, language.target, key) >= goalSeconds;
  let daysMet = 0;
  const days: PracticeWeekDay[] = [];
  for (let offset = 0; offset < 7; offset += 1) {
    const day = new Date(monday); day.setDate(monday.getDate() + offset);
    const key = localDay(day);
    const future = key > today;
    const dayMet = !future && met(key);
    if (dayMet) daysMet += 1;
    days.push({ day: key, met: dayMet, today: key === today, future });
  }
  const todaySeconds = practiceSeconds(entries, language.target, today);
  const goalMet = todaySeconds >= goalSeconds;
  let streak = 0;
  const [year, month, date] = today.split('-').map(Number);
  const cursor = new Date(year, month - 1, date);
  if (!goalMet) cursor.setDate(cursor.getDate() - 1);
  while (streak < 3650 && met(localDay(cursor))) { streak += 1; cursor.setDate(cursor.getDate() - 1); }
  return { todayMinutes: Math.floor(todaySeconds / 60), goalMinutes: language.dailyMinutes,
    goalMet, daysMet, daysPlanned: language.daysPerWeek, days, streak };
}

/** True only on the tick that carries today's total across the goal. */
export function crossesGoal(before: number, after: number, dailyMinutes: number): boolean {
  const goal = dailyMinutes * 60;
  return before < goal && after >= goal;
}

/** Seconds to count for one tick: nothing while idle or in the background. */
export function activeTick(elapsedSeconds: number, secondsSinceTouch: number, foreground: boolean): number {
  if (!foreground || secondsSinceTouch >= PRACTICE_IDLE_SECONDS) return 0;
  // A suspended JavaScript timer can report a long gap; count at most the idle window.
  return Math.max(0, Math.min(elapsedSeconds, PRACTICE_IDLE_SECONDS - secondsSinceTouch, 5));
}
