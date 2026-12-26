import { File, Paths } from 'expo-file-system';
import { useCallback, useEffect, useRef, useState } from 'react';

import { validCoachReply, type CoachRequest } from '../lessonCoach';
import type { SectionHostVoice } from '../sectionHost';
import { askCoach } from '../tutorApi';

const COACH_TIMEOUT_MS = 25_000;

/** `loading` while the message is being written; `failed` means the recorded closing speaks. */
export type CoachMessage = { status: 'loading' | 'failed' } | { status: 'ready'; voice: SectionHostVoice };

/**
 * Asks for the live end-of-lesson message ahead of time, on the last card. A
 * different answer on that card asks again; the same request is never paid twice.
 */
export function useLessonCoach() {
  const [message, setMessage] = useState<CoachMessage | null>(null);
  const asked = useRef('');
  const stop = useRef<AbortController | null>(null);
  const clip = useRef<File | null>(null);

  const forget = useCallback(() => {
    stop.current?.abort();
    stop.current = null;
    asked.current = '';
    try { clip.current?.delete(); } catch { /* The cache may already be empty. */ }
    clip.current = null;
  }, []);
  const reset = useCallback(() => { forget(); setMessage(null); }, [forget]);
  useEffect(() => forget, [forget]);

  const prepare = useCallback((request: CoachRequest | null) => {
    if (!request) {
      // Going offline never throws away a message already on its way.
      if (!asked.current) setMessage({ status: 'failed' });
      return;
    }
    const key = JSON.stringify(request);
    if (asked.current === key) return;
    forget();
    asked.current = key;
    const controller = new AbortController();
    stop.current = controller;
    setMessage({ status: 'loading' });
    const timer = setTimeout(() => controller.abort(), COACH_TIMEOUT_MS);
    void askCoach(request, controller.signal).then((answer) => {
      const reply = validCoachReply(answer);
      if (stop.current !== controller) return;
      if (!reply) throw new Error('Invalid coach reply');
      const file = new File(Paths.cache, `lesson-coach-${Date.now()}.mp3`);
      file.write(reply.audio, { encoding: 'base64' });
      clip.current = file;
      setMessage({ status: 'ready', voice: { text: reply.text, starts: reply.starts, end: reply.end, audio: { uri: file.uri } } });
    }).catch(() => {
      if (stop.current === controller) setMessage({ status: 'failed' });
    }).finally(() => clearTimeout(timer));
  }, [forget]);

  return { message, prepare, reset };
}
