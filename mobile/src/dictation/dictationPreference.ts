// "No me interesa" turns the dictation offer off for this learner on this device.
// The profile's Dictado switch turns it back on. It never touches progress.
type Storage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

const key = (userId: string) => `neoglot-dictation-declined:${userId || 'guest'}`;

export function createDictationPreference(storage: Storage) {
  return {
    declined: async (userId: string) => (await storage.getItem(key(userId)).catch(() => null)) === 'true',
    setDeclined: async (userId: string, declined: boolean) => {
      await (declined ? storage.setItem(key(userId), 'true') : storage.removeItem(key(userId))).catch(() => undefined);
    },
  };
}
