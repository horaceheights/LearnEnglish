import * as Sentry from '@sentry/react-native';
import { fetch } from 'expo/fetch';
import { File } from 'expo-file-system';

import { API_BASE_URL, APP_API_KEY } from './config';
import { accountHeaders, getAccountSession, setAccountSession } from './accountSession';
import type { AccountSnapshot, Checkpoint } from './accountSyncStore';
import { loadPreviewLesson } from './previewLessons';
import { getCurrentUpdateReceipt } from './updates';
import type {
  LearnerProfile,
  LessonFeedbackInput,
  Lesson,
  LessonProgress,
  LessonSummary,
  PronunciationResult,
  SavedUser,
} from './types';

const STANDARD_REQUEST_TIMEOUT_MS = 70000;
const PRONUNCIATION_REQUEST_TIMEOUT_MS = 45000;

function routeTemplate(path: string): string {
  return path
    .replace(/\/by-name\/[^/?]+/i, '/by-name/:display_name')
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, ':id');
}

function tracedHeaders(headers: HeadersInit | undefined, span: Sentry.Span): Headers {
  const traced = new Headers(headers);
  const context = span.spanContext();
  const sampled = (context.traceFlags & 1) === 1 ? '1' : '0';
  traced.set('sentry-trace', `${context.traceId}-${context.spanId}-${sampled}`);
  traced.set('X-App-Key', APP_API_KEY);
  return traced;
}

function requestError(error: unknown): Error {
  if (error instanceof Error && error.name === 'AbortError') {
    return new Error('La conexión tardó demasiado. Revisa tu internet e inténtalo otra vez.');
  }
  if (error instanceof Error && /network|fetch|internet|connection/i.test(error.message)) {
    return new Error('No pudimos conectarnos. Revisa tu internet e inténtalo otra vez.');
  }
  return error instanceof Error ? error : new Error('Ocurrió un problema de conexión. Inténtalo otra vez.');
}

async function responsePayload(response: Response): Promise<unknown> {
  const body = await response.text();
  if (!body.trim()) return null;
  try {
    return JSON.parse(body);
  } catch {
    if (!response.ok) {
      throw new Error(`El servidor no pudo completar la solicitud (${response.status}). Inténtalo otra vez.`);
    }
    throw new Error('El servidor envió una respuesta que la app no pudo interpretar.');
  }
}

async function jsonRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const method = init?.method || 'GET';
  return Sentry.startSpan(
    {
      name: `${method} ${routeTemplate(path)}`,
      op: 'http.client',
      attributes: {
        'http.request.method': method,
        'server.address': 'learnenglish-fxki.onrender.com',
      },
    },
    async (span) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), STANDARD_REQUEST_TIMEOUT_MS);
      try {
        const headers = tracedHeaders(init?.headers, span);
        for (const [name, value] of Object.entries(await accountHeaders())) headers.set(name, value);
        headers.set('Content-Type', 'application/json');
        const release = getCurrentUpdateReceipt();
        headers.set('X-App-Version', release.version);
        if (release.commit && /^[0-9a-f]{7,40}$/i.test(release.commit)) {
          headers.set('X-Release-Commit', release.commit);
        }
        const response = await fetch(`${API_BASE_URL}${path}`, {
          ...init,
          headers,
          signal: controller.signal,
        });
        span.setAttribute('http.response.status_code', response.status);
        const payload = await responsePayload(response);
        if (!response.ok) {
          const detail = payload && typeof payload === 'object' && 'detail' in payload
            ? payload.detail
            : undefined;
          throw Object.assign(new Error(typeof detail === 'string' ? detail : `Request failed (${response.status}).`), { detail, status: response.status });
        }
        return payload as T;
      } catch (error) {
        span.setAttribute('error.type', error instanceof Error ? error.name : 'unknown');
        throw requestError(error);
      } finally {
        clearTimeout(timeout);
      }
    }
  );
}

export function getLessons(): Promise<LessonSummary[]> {
  return jsonRequest('/api/lessons?catalog_version=2');
}

export async function getLesson(lessonId: string): Promise<Lesson> {
  const previewLesson = await loadPreviewLesson(lessonId);
  if (previewLesson) return previewLesson;
  return jsonRequest(`/api/lessons/${lessonId}`);
}

export function getLessonProgress(userId: string): Promise<LessonProgress[]> {
  return jsonRequest(`/api/users/${userId}/lesson-progress`);
}

export function getLearnerByName(displayName: string): Promise<SavedUser> {
  return jsonRequest(`/api/users/by-name/${encodeURIComponent(displayName)}`);
}

export function saveLearnerProfile(profile: LearnerProfile): Promise<SavedUser> {
  const account = getAccountSession();
  if (account) return jsonRequest<AccountSnapshot>('/api/account/profile', {
    method: 'PUT', body: JSON.stringify({ display_name: profile.displayName, profile, version: account.profileVersion }),
  }).then(snapshot => { setAccountSession({ userId: snapshot.user.id, generation: snapshot.generation, profileVersion: snapshot.profileVersion }); return snapshot.user; });
  const path = profile.userId ? `/api/users/${profile.userId}` : '/api/users';
  return jsonRequest(path, {
    method: profile.userId ? 'PUT' : 'POST',
    body: JSON.stringify({ display_name: profile.displayName, profile }),
  });
}

export function deleteLearnerProfile(userId: string): Promise<{ deleted: boolean }> {
  if (getAccountSession()) return jsonRequest('/api/account', { method: 'DELETE' });
  return jsonRequest(`/api/users/${userId}`, { method: 'DELETE' });
}

export function getAccountSnapshot(): Promise<AccountSnapshot> { return jsonRequest('/api/account'); }
export function syncAccountCheckpoint(checkpoint: Checkpoint): Promise<Checkpoint> {
  return jsonRequest(`/api/account/checkpoints/${encodeURIComponent(checkpoint.lessonId)}`, {
    method: 'PUT', body: JSON.stringify({ run: checkpoint.run, revision: checkpoint.revision }),
  });
}

export function syncPracticeDay(day: import('./practiceTime').PracticeDay): Promise<import('./practiceTime').PracticeDay> {
  return jsonRequest('/api/account/practice', { method: 'PUT', body: JSON.stringify(day) });
}

export function registerReminderPhone(phone: import('./reminders/serverReminders').ServerReminderRequest & { token: string }) {
  return jsonRequest<import('./reminders/serverReminders').ServerReminderAnswer>('/api/account/reminder', { method: 'PUT', body: JSON.stringify(phone) });
}

/** Works signed out too: the phone's token is enough. */
export function removeReminderPhone(token: string) {
  return jsonRequest<{ removed: boolean }>('/api/reminders/remove', { method: 'POST', body: JSON.stringify({ token }) });
}

export function startLessonSession(userId: string, lessonId: string, totalCards: number, id?: string) {
  return jsonRequest<{ id: string }>('/api/sessions', {
    method: 'POST',
    body: JSON.stringify({ user_id: userId, lesson_id: lessonId, total_cards: totalCards, id }),
  });
}

export function syncLessonResult(result: import('./lessonResult').LessonResult) {
  return jsonRequest<import('./lessonResult').LessonResult>(`/api/lesson-results/${encodeURIComponent(result.id)}`, {
    method: 'PUT', body: JSON.stringify(result),
  });
}

export function finishLessonSession(sessionId: string, score: number, totalCards: number) {
  return jsonRequest(`/api/sessions/${sessionId}/finish`, {
    method: 'PATCH',
    body: JSON.stringify({ score, total_cards: totalCards }),
  });
}

export function logCardAttempt(input: {
  sessionId: string;
  userId: string;
  lessonId: string;
  cardIndex: number;
  prompt: string;
  selectedOptionId: string;
  correctOptionId: string;
  isCorrect: boolean;
  firstTry: boolean;
}) {
  return jsonRequest('/api/card-attempts', {
    method: 'POST',
    body: JSON.stringify({
      session_id: input.sessionId,
      user_id: input.userId,
      lesson_id: input.lessonId,
      card_index: input.cardIndex,
      prompt: input.prompt,
      selected_option_id: input.selectedOptionId,
      correct_option_id: input.correctOptionId,
      is_correct: input.isCorrect,
      first_try: input.firstTry,
    }),
  });
}

export function saveLessonFeedback(input: LessonFeedbackInput) {
  return jsonRequest<{ id: string; submitted_at: string }>('/api/feedback', {
    method: 'POST',
    body: JSON.stringify({
      user_id: input.userId,
      session_id: input.sessionId || null,
      lesson_id: input.lessonId,
      clarity_rating: input.clarityRating,
      learning_support: input.learningSupport,
      comment_text: input.commentText?.trim() || null,
      score: input.score,
      total_cards: input.totalCards,
      app_version: input.appVersion || null,
      update_id: input.updateId || null,
      viewport_width: Math.round(input.viewportWidth),
      viewport_height: Math.round(input.viewportHeight),
    }),
  });
}

export async function transcribeFeedback(recordingUri: string): Promise<string> {
  return Sentry.startSpan(
    { name: 'POST /api/feedback/transcribe', op: 'http.client' },
    async (span) => {
      const formData = new FormData();
      formData.append('locale', 'es-MX');
      formData.append('audio', new File(recordingUri), 'feedback.m4a');
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), PRONUNCIATION_REQUEST_TIMEOUT_MS);
      try {
        const response = await fetch(`${API_BASE_URL}/api/feedback/transcribe`, {
          method: 'POST',
          body: formData,
          headers: tracedHeaders(await accountHeaders(), span),
          signal: controller.signal,
        });
        span.setAttribute('http.response.status_code', response.status);
        const payload = await response.json();
        if (!response.ok) {
          const detail = typeof payload?.detail === 'string'
            ? payload.detail
            : JSON.stringify(payload?.detail || payload);
          throw new Error(detail || `Transcription failed (${response.status}).`);
        }
        return String(payload.transcript || '').trim();
      } catch (error) {
        throw requestError(error);
      } finally {
        clearTimeout(timeout);
      }
    },
  );
}

export async function scorePronunciation(
  recordingUri: string,
  phrase: string,
  userId?: string,
  clientOptions?: { recorderFinalizeMs?: number; level?: string; exerciseType?: string; locale?: string },
): Promise<PronunciationResult> {
  return Sentry.startSpan(
    {
      name: 'POST /api/pronunciation/score',
      op: 'http.client',
      attributes: {
        'http.request.method': 'POST',
        'pronunciation.provider': 'azure',
        'pronunciation.recorder_finalize_ms': clientOptions?.recorderFinalizeMs,
        'server.address': 'learnenglish-fxki.onrender.com',
      },
    },
    async (span) => {
      const requestStartedAt = Date.now();
      const formData = new FormData();
      formData.append('text', phrase);
      formData.append('provider', 'azure');
      if (userId) formData.append('user_id', userId);
      if (clientOptions?.level) formData.append('level', clientOptions.level);
      if (clientOptions?.exerciseType) formData.append('exercise_type', clientOptions.exerciseType);
      // Only a non-English course sends a locale; English keeps the server default.
      if (clientOptions?.locale) formData.append('locale', clientOptions.locale);
      const recordingName = recordingUri.toLocaleLowerCase().includes('.wav')
        ? 'pronunciation.wav'
        : 'pronunciation.m4a';
      formData.append('audio', new File(recordingUri), recordingName);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), PRONUNCIATION_REQUEST_TIMEOUT_MS);
      try {
        const response = await fetch(`${API_BASE_URL}/api/pronunciation/score`, {
          method: 'POST',
          body: formData,
          headers: tracedHeaders(await accountHeaders(), span),
          signal: controller.signal,
        });
        span.setAttribute('http.response.status_code', response.status);
        const payload = await response.json();
        if (!response.ok) {
          const detail =
            typeof payload?.detail === 'string'
              ? payload.detail
              : JSON.stringify(payload?.detail || payload);
          throw new Error(detail || `Scoring failed (${response.status}).`);
        }
        const result = payload as PronunciationResult;
        const clientRequestMs = Date.now() - requestStartedAt;
        result._timing = {
          ...result._timing,
          client_request_ms: clientRequestMs,
        };
        span.setAttribute('pronunciation.client_request_ms', clientRequestMs);
        if (typeof result._timing?.backend_total_ms === 'number') {
          span.setAttribute('pronunciation.backend_total_ms', result._timing.backend_total_ms);
        }
        if (typeof result._timing?.provider_ms === 'number') {
          span.setAttribute('pronunciation.provider_ms', result._timing.provider_ms);
        }
        return result;
      } catch (error) {
        span.setAttribute('error.type', error instanceof Error ? error.name : 'unknown');
        throw requestError(error);
      } finally {
        clearTimeout(timeout);
      }
    }
  );
}

export async function getPronunciationStreamingToken(): Promise<{
  token: string;
  region: string;
  locale: string;
}> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PRONUNCIATION_REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${API_BASE_URL}/api/pronunciation/token`, {
      signal: controller.signal,
    });
    const payload = await response.json();
    if (!response.ok) {
      const detail = typeof payload?.detail === 'string'
        ? payload.detail
        : JSON.stringify(payload?.detail || payload);
      throw new Error(detail || `Could not start live pronunciation (${response.status}).`);
    }
    return {
      token: String(payload.token || ''),
      region: String(payload.region || ''),
      locale: String(payload.locale || 'en-US'),
    };
  } catch (error) {
    throw requestError(error);
  } finally {
    clearTimeout(timeout);
  }
}
