import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { practiceDays } from '../accountSync';
import { progressScope } from '../accountSession';
import type { LearnerLanguage } from '../learnerLanguages';
import { lessonResults } from '../localLessonResults';
import { localDay, practiceWeek } from '../practiceTime';
import { serverReminders } from '../reminders/phoneRegistration';
import { defaultReminderSettings, serverNext, type ReminderSettings } from '../reminders/reminderPlan';
import {
  askReminderPermission, cancelReminders, nextReminder, prepareReminderChannel, reminderPermission, reminderStore,
  remindersAvailable, scheduleReminders,
} from '../reminders/reminders';
import type { TargetLanguage } from '../uiText';

export type PracticeReminders = {
  /** What the profile shows; the learner's weekly goal as weekdays until they choose. */
  settings: ReminderSettings;
  /** Wanted here but refused in the phone's settings. */
  blocked: boolean;
  /** The next reminder: null when there is none, undefined until it is known. */
  next: Date | null | undefined;
  /** Today's goal is done, which is why today has no reminder. */
  goalMet: boolean;
  change: (settings: ReminderSettings) => void;
};

/**
 * Keeps the practice reminders in step with the learner (user decision 2026-12-23)
 * whenever the home or the app returns, today's goal is met, or the language, goal
 * or settings change. The server sends them (2026-12-30); the phone's own alarms are
 * used only while the server does not send to this phone, so there is never both.
 */
export function usePracticeReminders(userId: string | undefined, language: LearnerLanguage | null, atHome: boolean) {
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [waiting, setWaiting] = useState<{ next: Date | null | undefined; goalMet: boolean }>({ next: undefined, goalMet: false });
  const [finishedLesson, setFinishedLesson] = useState(false);
  // The goal may be met a moment before its minutes are stored.
  const metGoal = useRef('');
  const stopped = useRef(false);
  const newest = useRef(0);
  const { target, help, dailyMinutes, daysPerWeek } = language || {};

  useEffect(() => {
    if (!userId || !remindersAvailable()) return;
    let current = true;
    void reminderStore.load(userId).then(stored => {
      if (current) { setSettings(stored); setLoaded(true); }
    });
    return () => { current = false; };
  }, [userId]);

  const refresh = useCallback(async () => {
    if (!userId || !loaded || !language || stopped.current) return;
    const run = ++newest.current;
    const entries = await practiceDays.load(progressScope(userId)).catch(() => []);
    const goalMet = metGoal.current === `${language.target}:${localDay()}` || practiceWeek(entries, language).goalMet;
    const allowed = await reminderPermission();
    if (stopped.current || run !== newest.current) return;
    setBlocked(Boolean(settings?.on) && !allowed);
    const isCurrent = () => !stopped.current && run === newest.current;
    const useAlarms = async () => {
      await scheduleReminders(settings, language, goalMet);
      const next = settings?.on ? await nextReminder() : undefined;
      if (isCurrent()) setWaiting({ next, goalMet });
    };
    if (!settings?.on || !allowed) {
      void serverReminders.remove();
      return useAlarms();
    }
    // The server may take a while to answer, or not answer at all.
    if (!await serverReminders.active() && isCurrent()) await useAlarms();
    if (!isCurrent()) return;
    await prepareReminderChannel(language.help);
    const { days, hour, minute } = settings;
    const server = await serverReminders.register({
      platform: Platform.OS === 'ios' ? 'ios' : 'android', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      days, hour, minute, target: language.target, help: language.help,
    });
    if (!isCurrent()) return;
    if (!server.active) return useAlarms();
    await cancelReminders();
    if (isCurrent()) setWaiting({ next: serverNext(settings, server.next, new Date(), goalMet), goalMet });
    // The language object is rebuilt on every render; its values decide.
  }, [userId, loaded, settings, target, help, dailyMinutes, daysPerWeek]);

  useEffect(() => {
    void refresh();
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    return () => subscription.remove();
  }, [atHome, refresh]);

  // Offered once, on the home, after the first finished lesson.
  useEffect(() => {
    if (!userId || !loaded || settings || !atHome) return;
    let current = true;
    void lessonResults.list(userId).then(results => { if (current) setFinishedLesson(results.length > 0); }).catch(() => undefined);
    return () => { current = false; };
  }, [atHome, loaded, settings, userId]);

  const shown = settings || { ...defaultReminderSettings(daysPerWeek || 5), on: false };

  const change = (next: ReminderSettings) => {
    if (!userId || !help) return;
    const turningOn = next.on && !shown.on;
    void reminderStore.save(userId, next).catch(() => undefined);
    // The phone's question comes before the new settings schedule anything.
    if (turningOn) void askReminderPermission(help).then(() => setSettings(next));
    else setSettings(next);
  };

  return {
    offered: loaded && !settings && finishedLesson && atHome && Boolean(language),
    reminders: loaded ? { settings: shown, blocked, ...waiting, change } satisfies PracticeReminders : null,
    goalReached: (reached: TargetLanguage) => {
      metGoal.current = `${reached}:${localDay()}`;
      void refresh();
    },
    /** Signing out keeps the settings for the next sign-in; deleting the profile forgets them. */
    stop: (forget = false) => {
      stopped.current = true;
      void cancelReminders();
      void serverReminders.remove();
      if (forget && userId) void reminderStore.clear(userId).catch(() => undefined);
    },
  };
}
