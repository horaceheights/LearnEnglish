// This phone's place on the server that sends practice reminders (user decision
// 2026-12-30, docs/planning/server-reminders-plan.md). The server's reminders replace
// the phone's own alarms, never add to them. Storage, network and token come from
// phoneRegistration.ts, so the tests can run every outcome.
export type ServerReminderRequest = {
  platform: 'android' | 'ios';
  timezone: string;
  days: number[];
  hour: number;
  minute: number;
  target: string;
  help: string;
};
/** `next` is in epoch seconds. */
export type ServerReminderAnswer = { sending: boolean; next: number | null };

type Storage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};
type Server = {
  register: (request: ServerReminderRequest & { token: string }) => Promise<ServerReminderAnswer>;
  remove: (token: string) => Promise<unknown>;
};
/** `active`: the server last said that it sends to this phone. `removing`: it still has to be told to stop. */
type Phone = { token: string; active: boolean; removing: boolean };

const KEY = 'neoglot-reminder-phone-v1';

export function createServerReminders(storage: Storage, server: Server, getToken: () => Promise<string | null>) {
  // One at a time and in order, so a removal always follows the registration it undoes.
  let queue: Promise<unknown> = Promise.resolve();
  const inOrder = <T>(work: () => Promise<T>): Promise<T> => {
    const result = queue.then(work);
    queue = result.catch(() => undefined);
    return result;
  };
  const read = async (): Promise<Phone | null> => {
    try {
      const value = JSON.parse(await storage.getItem(KEY) || 'null');
      return typeof value?.token === 'string' ? { token: value.token, active: value.active === true, removing: value.removing === true } : null;
    } catch { return null; }
  };
  const write = (phone: Phone) => storage.setItem(KEY, JSON.stringify(phone));

  const removeNow = async () => {
    const phone = await read();
    if (!phone) return;
    // Written first: a phone without internet tells the server the next time it can.
    await write({ ...phone, removing: true });
    await server.remove(phone.token);
    await storage.removeItem(KEY);
  };

  return {
    active: () => inOrder(async () => (await read())?.active === true),

    /**
     * Saves the schedule on the server. `active` says who reminds now: the server,
     * or the phone's own alarms. Without an answer it stays as the server last said.
     */
    register: (request: ServerReminderRequest) => inOrder(async (): Promise<{ active: boolean; next: Date | null }> => {
      const phone = await read();
      const token = await getToken().catch(() => null) || phone?.token;
      if (!token) return { active: false, next: null };
      try {
        const answer = await server.register({ ...request, token });
        await write({ token, active: answer.sending, removing: false });
        return { active: answer.sending, next: answer.next === null ? null : new Date(answer.next * 1000) };
      } catch {
        // Wanted again before an earlier removal got through.
        if (phone?.removing) await write({ ...phone, removing: false });
        return { active: phone?.active === true, next: null };
      }
    }).catch(() => ({ active: false, next: null })),

    /** Reminders off, permission withdrawn, signed out or profile deleted. */
    remove: () => inOrder(removeNow).catch(() => undefined),

    /** Finishes a removal that had no internet, even with nobody signed in. */
    retryRemoval: () => inOrder(async () => { if ((await read())?.removing) await removeNow(); }).catch(() => undefined),
  };
}
