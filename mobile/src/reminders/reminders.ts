import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import type { LearnerLanguage } from '../learnerLanguages';
import { ui, type UiLanguage } from '../uiText';
import { lateReminder, plannedReminders, reminderMessage, type ReminderSettings } from './reminderPlan';
import { createReminderStore } from './reminderStore';

// expo-notifications is a native module added with app version 1.10.0. Builds made
// before it do not carry it and an update must never crash them, so it is looked
// up optionally and reminders are simply not offered without it.
const installed = Platform.OS !== 'web' && Boolean(requireOptionalNativeModule('ExpoNotificationScheduler'));
const notifications = () => require('expo-notifications') as typeof import('expo-notifications');
// The server names this channel in every message (backend/app/reminders.py).
// Android fixes a channel's importance when it is created, so the pop-up needed a new one.
const CHANNEL = 'practice-reminders-popup';
const QUIET_CHANNEL = 'practice-reminders';

// Like any other notification, a reminder pops up with sound, also while the app is
// open (user decision 2026-12-29). Without this the phone drops it silently.
if (installed) {
  notifications().setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
    }),
  });
}

export const reminderStore = createReminderStore(AsyncStorage);
export const remindersAvailable = () => installed;

// Android shows the permission question only once a channel exists, and lists
// the channel by this name in the phone's settings.
async function prepareChannel(lang: UiLanguage) {
  if (Platform.OS !== 'android') return;
  const { AndroidImportance, deleteNotificationChannelAsync, setNotificationChannelAsync } = notifications();
  await setNotificationChannelAsync(CHANNEL, { name: ui(lang, 'Recordatorios de práctica'), importance: AndroidImportance.HIGH });
  await deleteNotificationChannelAsync(QUIET_CHANNEL).catch(() => undefined);
}

export async function reminderPermission(): Promise<boolean> {
  if (!installed) return false;
  return notifications().getPermissionsAsync().then(status => status.granted, () => false);
}

/** Opens the phone's own question the first time; afterwards it only reports the answer. */
export async function askReminderPermission(lang: UiLanguage): Promise<boolean> {
  if (!installed) return false;
  try {
    await prepareChannel(lang);
    return (await notifications().requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: false, allowSound: true },
    })).granted;
  } catch { return false; }
}

/** This phone's address for reminders from the server, or null when it cannot have one now. */
export async function pushToken(): Promise<string | null> {
  if (!installed) return null;
  try {
    return (await notifications().getExpoPushTokenAsync({ projectId: Constants.expoConfig?.extra?.eas?.projectId })).data;
  } catch { return null; }
}

/** Android drops a server message whose channel does not exist yet. */
export const prepareReminderChannel = (lang: UiLanguage) => installed ? prepareChannel(lang).catch(() => undefined) : Promise.resolve();

// The moment is part of the name, so what waits on the phone can be read back.
const reminderId = (target: string, moment: Date) => `${CHANNEL}:${target}:${moment.getTime()}`;

let queue: Promise<void> = Promise.resolve();
let latest = 0;

/**
 * Replaces every reminder waiting on the phone with the next two weeks for the
 * language studied now. Calls run one after another, and only the newest one
 * counts, so a quick series of changes cannot leave two schedules behind.
 * Today's reminder stays when its hour has just passed and it has not arrived yet.
 * The app schedules no other notification, so clearing all the rest is safe.
 */
export function scheduleReminders(settings: ReminderSettings | null, language: LearnerLanguage | null, goalMetToday: boolean): Promise<void> {
  if (!installed) return Promise.resolve();
  const request = ++latest;
  queue = queue.then(async () => {
    if (request !== latest) return;
    const {
      SchedulableTriggerInputTypes, cancelAllScheduledNotificationsAsync, cancelScheduledNotificationAsync,
      getAllScheduledNotificationsAsync, scheduleNotificationAsync,
    } = notifications();
    const late = settings && language ? lateReminder(settings, new Date(), goalMetToday) : null;
    const kept = late && language ? reminderId(language.target, late) : '';
    if (kept) {
      for (const { identifier } of await getAllScheduledNotificationsAsync()) {
        if (identifier !== kept) await cancelScheduledNotificationAsync(identifier);
      }
    } else await cancelAllScheduledNotificationsAsync();
    if (!settings?.on || !language || !(await reminderPermission())) return;
    await prepareChannel(language.help);
    for (const moment of plannedReminders(settings, new Date(), goalMetToday)) {
      if (request !== latest) return;
      await scheduleNotificationAsync({
        identifier: reminderId(language.target, moment),
        content: { ...reminderMessage(language.help, language.target, language.dailyMinutes, moment), sound: 'default' },
        trigger: { type: SchedulableTriggerInputTypes.DATE, date: moment, channelId: CHANNEL },
      });
    }
  }).catch(() => undefined);
  return queue;
}

/** The next of the phone's own alarms, or null. */
export async function nextReminder(): Promise<Date | null> {
  if (!installed) return null;
  try {
    const moments = (await notifications().getAllScheduledNotificationsAsync())
      .map(({ identifier }) => Number(identifier.split(':').pop())).filter(moment => moment > Date.now());
    return moments.length ? new Date(Math.min(...moments)) : null;
  } catch { return null; }
}

/** Leaves nothing waiting on the phone: signed out, profile deleted, or the server reminds instead. */
export const cancelReminders = () => scheduleReminders(null, null, false);
