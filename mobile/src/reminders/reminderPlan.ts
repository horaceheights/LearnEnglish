// Practice reminders (user decision 2026-12-23, docs/planning/practice-reminders-plan.md).
// Everything here is plain date arithmetic so the tests can pin it; reminders.ts
// hands the result to the phone.
import type { TargetLanguage, UiLanguage } from '../uiText';
import { ui } from '../uiText';
import { LANGUAGE_FLAGS, LANGUAGE_NATIVE_NAMES } from '../learnerLanguages';

export type ReminderSettings = {
  /** The learner's wish. The phone's own permission is checked separately. */
  on: boolean;
  /** Weekdays, Monday = 0 to Sunday = 6, like the goal card's week. */
  days: number[];
  hour: number;
  minute: number;
};

/** Reminders stop by themselves after this many days without opening the app. */
export const REMINDER_WINDOW_DAYS = 14;
export const REMINDER_STEP_MINUTES = 30;
/** Android may deliver this late; until then opening the app keeps a reminder that has not arrived. */
export const REMINDER_LATE_MINUTES = 60;
const DEFAULT_HOUR = 19;

// Spread over the week; five days are Monday to Friday.
const DAYS_FOR_GOAL: readonly (readonly number[])[] = [
  [0], [0, 3], [0, 2, 4], [0, 1, 3, 4], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5, 6],
];

/** What the learner sees first: their weekly goal as weekdays, at 7:00 p.m. */
export function defaultReminderSettings(daysPerWeek: number): ReminderSettings {
  const index = Math.min(7, Math.max(1, Math.round(daysPerWeek) || 1)) - 1;
  return { on: true, days: [...DAYS_FOR_GOAL[index]], hour: DEFAULT_HOUR, minute: 0 };
}

/** Stored settings, or null when they are missing or damaged. */
export function parseReminderSettings(value: unknown): ReminderSettings | null {
  if (!value || typeof value !== 'object') return null;
  const { on, days, hour, minute } = value as ReminderSettings;
  if (typeof on !== 'boolean' || !Array.isArray(days)) return null;
  if (!Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isInteger(minute) || minute < 0 || minute > 59) return null;
  const valid = [...new Set(days)].filter(day => Number.isInteger(day) && day >= 0 && day <= 6).sort((a, b) => a - b);
  return valid.length ? { on, days: valid, hour, minute } : null;
}

/** Adds or removes a weekday; the last one stays, because switching off is the switch's job. */
export function toggleReminderDay(settings: ReminderSettings, day: number): ReminderSettings {
  const days = settings.days.includes(day)
    ? settings.days.filter(entry => entry !== day)
    : [...settings.days, day].sort((a, b) => a - b);
  return days.length ? { ...settings, days } : settings;
}

/** Moves the time by half-hour steps, around midnight if needed. */
export function shiftReminderTime(settings: ReminderSettings, steps: number): ReminderSettings {
  const total = (settings.hour * 60 + settings.minute + steps * REMINDER_STEP_MINUTES + 1440) % 1440;
  return { ...settings, hour: Math.floor(total / 60), minute: total % 60 };
}

/**
 * The moments to remind the learner in the next two weeks. Built from calendar
 * days, so a clock change keeps the chosen hour. Today is left out once its goal
 * is met or its hour has passed.
 */
export function plannedReminders(settings: ReminderSettings, now: Date, goalMetToday: boolean): Date[] {
  if (!settings.on) return [];
  const moments: Date[] = [];
  for (let offset = 0; offset < REMINDER_WINDOW_DAYS; offset += 1) {
    if (offset === 0 && goalMetToday) continue;
    const moment = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, settings.hour, settings.minute);
    if (settings.days.includes((moment.getDay() + 6) % 7) && moment.getTime() > now.getTime()) moments.push(moment);
  }
  return moments;
}

/** Today's reminder when its hour has just passed: the phone may still be about to deliver it. */
export function lateReminder(settings: ReminderSettings, now: Date, goalMetToday: boolean): Date | null {
  if (!settings.on || goalMetToday || !settings.days.includes((now.getDay() + 6) % 7)) return null;
  const moment = new Date(now.getFullYear(), now.getMonth(), now.getDate(), settings.hour, settings.minute);
  const late = now.getTime() - moment.getTime();
  return late >= 0 && late <= REMINDER_LATE_MINUTES * 60000 ? moment : null;
}

/** The next reminder to show while the server sends them; its answer may be missing or a moment behind. */
export function serverNext(settings: ReminderSettings, answered: Date | null, now: Date, goalMetToday: boolean): Date | null {
  const ahead = answered && answered.getTime() > now.getTime();
  const doneToday = goalMetToday && answered?.toDateString() === now.toDateString();
  return ahead && !doneToday ? answered : plannedReminders(settings, now, goalMetToday)[0] || null;
}

/** Friendly and short, never about a lost streak (guardrails). The text turns with the calendar day. */
export function reminderMessage(lang: UiLanguage, target: TargetLanguage, minutes: number, moment: Date): { title: string; body: string } {
  const bodies = [
    ui(lang, 'Tu meta de hoy: {minutes} minutos.', { minutes }),
    ui(lang, '¿Una lección corta? Tu curso te espera.'),
    ui(lang, 'Buen momento para practicar un poco.'),
    ui(lang, 'Unos minutos hoy te hacen avanzar.'),
  ];
  const day = Math.round(Date.UTC(moment.getFullYear(), moment.getMonth(), moment.getDate()) / 86400000);
  return { title: `${LANGUAGE_FLAGS[target]} ${LANGUAGE_NATIVE_NAMES[target]}`, body: bodies[day % bodies.length] };
}

/** The time as this phone writes it (7:00 p.m. or 19:00). */
export function reminderTimeLabel({ hour, minute }: { hour: number; minute: number }): string {
  try {
    return new Date(2000, 0, 1, hour, minute).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch {
    return `${hour}:${String(minute).padStart(2, '0')}`;
  }
}
