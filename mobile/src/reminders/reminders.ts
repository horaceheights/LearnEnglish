import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

import type { LearnerLanguage } from '../learnerLanguages';
import { ui, type UiLanguage } from '../uiText';
import { plannedReminders, reminderMessage, type ReminderSettings } from './reminderPlan';
import { createReminderStore } from './reminderStore';

// expo-notifications is a native module added with app version 1.10.0. Builds made
// before it do not carry it and an update must never crash them, so it is looked
// up optionally and reminders are simply not offered without it.
const installed = Platform.OS !== 'web' && Boolean(requireOptionalNativeModule('ExpoNotificationScheduler'));
const notifications = () => require('expo-notifications') as typeof import('expo-notifications');
const CHANNEL = 'practice-reminders';

export const reminderStore = createReminderStore(AsyncStorage);
export const remindersAvailable = () => installed;

// Android shows the permission question only once a channel exists, and lists
// the channel by this name in the phone's settings.
async function prepareChannel(lang: UiLanguage) {
  if (Platform.OS !== 'android') return;
  const { AndroidImportance, setNotificationChannelAsync } = notifications();
  await setNotificationChannelAsync(CHANNEL, { name: ui(lang, 'Recordatorios de práctica'), importance: AndroidImportance.DEFAULT });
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

let queue: Promise<void> = Promise.resolve();
let latest = 0;

/**
 * Replaces every reminder waiting on the phone with the next two weeks for the
 * language studied now. Calls run one after another, and only the newest one
 * counts, so a quick series of changes cannot leave two schedules behind.
 * The app schedules no other notification, so clearing all of them is safe.
 */
export function scheduleReminders(settings: ReminderSettings | null, language: LearnerLanguage | null, goalMetToday: boolean): Promise<void> {
  if (!installed) return Promise.resolve();
  const request = ++latest;
  queue = queue.then(async () => {
    if (request !== latest) return;
    const { SchedulableTriggerInputTypes, cancelAllScheduledNotificationsAsync, scheduleNotificationAsync } = notifications();
    await cancelAllScheduledNotificationsAsync();
    if (!settings?.on || !language || !(await reminderPermission())) return;
    await prepareChannel(language.help);
    for (const moment of plannedReminders(settings, new Date(), goalMetToday)) {
      if (request !== latest) return;
      await scheduleNotificationAsync({
        content: { ...reminderMessage(language.help, language.target, language.dailyMinutes, moment), sound: 'default' },
        trigger: { type: SchedulableTriggerInputTypes.DATE, date: moment, channelId: CHANNEL },
      });
    }
  }).catch(() => undefined);
  return queue;
}

/** Signing out or deleting the profile leaves nothing waiting on the phone. */
export const cancelReminders = () => scheduleReminders(null, null, false);
