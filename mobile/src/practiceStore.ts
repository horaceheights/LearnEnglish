import { addPractice, mergePractice, type PracticeDay, type PracticeEntry } from './practiceTime';
import type { TargetLanguage } from './uiText';

type Storage = { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void> };

/** Account/generation-scoped practice minutes with an upload queue. Writes are
 * serialized so a tick and a sync never overwrite each other. */
export function createPracticeStore(storage: Storage) {
  let writing: Promise<unknown> = Promise.resolve();
  const key = (scope: string) => `spanglish-practice-days-v1:${scope}`;
  const read = async (scope: string): Promise<PracticeEntry[]> => {
    try {
      const entries = JSON.parse(await storage.getItem(key(scope)) || '[]');
      return Array.isArray(entries) ? entries.filter(entry => entry && typeof entry.day === 'string'
        && typeof entry.target === 'string' && Number.isFinite(entry.seconds)) : [];
    } catch { return []; }
  };
  const change = <T>(operation: () => Promise<T>) => {
    const next = writing.then(operation, operation); writing = next.catch(() => undefined); return next;
  };
  const write = (scope: string, entries: PracticeEntry[]) => storage.setItem(key(scope), JSON.stringify(entries));
  return {
    load: (scope: string) => change(() => read(scope)),
    record(scope: string, target: TargetLanguage, day: string, seconds: number) { return change(async () => {
      const entries = addPractice(await read(scope), target, day, seconds);
      await write(scope, entries); return entries;
    }); },
    importRemote(scope: string, remote: PracticeDay[]) { return change(async () => {
      const entries = mergePractice(await read(scope), remote); await write(scope, entries); return entries;
    }); },
    async sync(scope: string, upload: (day: PracticeDay) => Promise<PracticeDay>) {
      const pending = (await this.load(scope)).filter(entry => entry.dirty);
      for (const entry of pending) {
        const saved = await upload({ target: entry.target, day: entry.day, seconds: entry.seconds });
        await this.importRemote(scope, [saved]);
      }
    },
  };
}
