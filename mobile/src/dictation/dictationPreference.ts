// "No me interesa" turns the dictation offer off for this learner on this device.
// The profile's Dictado switch turns it back on. It never touches progress.
type Storage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

const key = (userId: string) => `neoglot-dictation-declined:${userId || 'guest'}`;
const shownKey = (userId: string) => `neoglot-dictation-shown:${userId || 'guest'}`;

/** The first invitations explain the dictation; later ones only ask (user decision 2026-12-31). */
export const FULL_INVITATIONS = 3;

export function createDictationPreference(storage: Storage) {
  return {
    declined: async (userId: string) => (await storage.getItem(key(userId)).catch(() => null)) === 'true',
    /** How many times this learner has been invited on this device. */
    shown: async (userId: string) => Number(await storage.getItem(shownKey(userId)).catch(() => null)) || 0,
    setShown: async (userId: string, count: number) => { await storage.setItem(shownKey(userId), String(count)).catch(() => undefined); },
    setDeclined: async (userId: string, declined: boolean) => {
      await (declined ? storage.setItem(key(userId), 'true') : storage.removeItem(key(userId))).catch(() => undefined);
    },
  };
}
