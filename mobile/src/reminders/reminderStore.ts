import { parseReminderSettings, type ReminderSettings } from './reminderPlan';

type Storage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

const key = (userId: string) => `neoglot-reminders-v1:${userId}`;

/**
 * Reminder settings per learner on this phone, because the permission belongs to
 * the phone. Nothing stored means the learner was never asked; "Ahora no" stores
 * settings that are off, so the offer comes only once.
 */
export function createReminderStore(storage: Storage) {
  return {
    async load(userId: string): Promise<ReminderSettings | null> {
      try { return parseReminderSettings(JSON.parse(await storage.getItem(key(userId)) || 'null')); } catch { return null; }
    },
    save: (userId: string, settings: ReminderSettings) => storage.setItem(key(userId), JSON.stringify(settings)),
    clear: (userId: string) => storage.removeItem(key(userId)),
  };
}
