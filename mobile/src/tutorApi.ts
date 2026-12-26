import { fetch } from 'expo/fetch';
import { API_BASE_URL, APP_API_KEY } from './config';
import { accountHeaders, captureAccountIdentity } from './accountSession';
import { readTutorSpeech } from './tutorSpeechStream';
import { tutorPhrase, type TutorContext, type TutorHelpLanguage, type TutorTransport } from './lessonTutor';
import { tutorVoiceIntent } from './tutorPresentation';
import type { CoachRequest } from './lessonCoach';

const MESSAGES = {
  tutor: { signIn: 'Inicia sesión para hablar con el tutor.', offline: 'No pudimos conectar con el tutor. Revisa tu conexión e inténtalo otra vez.',
    signInAgain: 'Vuelve a iniciar sesión para hablar con el tutor.', failed: 'No pudimos conectar con el tutor.' },
  dictation: { signIn: 'Inicia sesión para hacer el dictado.', offline: 'No pudimos enviar la foto. Revisa tu conexión e inténtalo otra vez.',
    signInAgain: 'Vuelve a iniciar sesión para hacer el dictado.', failed: 'No pudimos revisar la foto. Inténtalo otra vez.' },
};

/** Tutor errors in the learner's help language; the server's own messages are Spanish. */
function tutorMessages(language: TutorHelpLanguage) {
  return { signIn: tutorPhrase(language, 'signIn'), offline: tutorPhrase(language, 'offline'),
    signInAgain: tutorPhrase(language, 'signInAgain'), failed: tutorPhrase(language, 'failed') };
}

async function request<T>(path: string, body: object, signal: AbortSignal | undefined, read: (response: Response, check: () => void) => Promise<T>, service: 'tutor' | 'practice' | 'dictation' | 'coach' = 'tutor') {
  const language = (body as { help_language?: TutorHelpLanguage }).help_language || 'es';
  const say = service === 'dictation' ? MESSAGES.dictation : language === 'es' ? MESSAGES.tutor : tutorMessages(language);
  const check = captureAccountIdentity();
  const headers = await accountHeaders();
  check();
  if (!headers.Authorization) throw new Error(say.signIn);
  const response = await fetch(`${API_BASE_URL}/api/account/${service}/${path}`, {
    method: 'POST', headers: { ...headers, 'X-App-Key': APP_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body), signal,
  }).catch(() => { throw new Error(say.offline); });
  check();
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new Error(say.signInAgain);
    const payload = await response.json().catch(() => ({}));
    if (service !== 'dictation' && language !== 'es') throw new Error(response.status === 429 ? tutorPhrase(language, 'busy') : say.failed);
    throw new Error(typeof payload.detail === 'string' ? payload.detail : say.failed);
  }
  const result = await read(response, check);
  check();
  return result;
}
export const askTutor: TutorTransport = async (context, message, history, signal) =>
  request('chat', { ...context, message, history, ...(tutorVoiceIntent() ? { voice: true } : {}) }, signal, response => response.json());
export async function transcribeTutor(context: TutorContext, audio: string, format: string, signal: AbortSignal): Promise<string> {
  return (await request('transcribe', { ...context, audio, format }, signal, response => response.json())).text;
}
export async function speakTutor(context: TutorContext, text: string, signal: AbortSignal, onAudio: (base64: string) => void) {
  return request('speech-stream', { ...context, text }, signal, (response, check) => readTutorSpeech(response, signal, check, onAudio));
}

export const askPractice: TutorTransport = (context, message, history, signal) =>
  request('chat', { ...context, message, history }, signal, response => response.json(), 'practice');
export async function transcribePractice(context: TutorContext, audio: string, format: string, signal: AbortSignal): Promise<string> {
  return (await request('transcribe', { ...context, audio, format }, signal, response => response.json(), 'practice')).text;
}
export const speakPractice = (context: TutorContext, text: string, signal: AbortSignal, onAudio: (audio: string) => void) =>
  request('speech', { ...context, text }, signal, (response, check) => readTutorSpeech(response, signal, check, onAudio), 'practice');

export type DictationWord = { text: string; ok: boolean };
export type DictationGrade = {
  legible: boolean; correct: boolean; transcription: string; expected: string;
  expected_words: DictationWord[]; written_words: DictationWord[];
};
export type DictationLineGrade = Omit<DictationGrade, 'legible'>;
export type DictationSetGrade = { legible: boolean; lines: DictationLineGrade[] };
export type DictationSetRequest = {
  lesson_id: string; content_revision: number; lines: { slide_id: string; asset_id: string }[]; image: string;
};
/** One photo of a whole round; the server returns one result per line, in the order sent. */
export const gradeDictationSet = (body: DictationSetRequest, signal?: AbortSignal): Promise<DictationSetGrade> =>
  request('grade-set', body, signal, response => response.json(), 'dictation');
/** The live end-of-lesson message. Any failure plays the recorded closing instead. */
export const askCoach = (body: CoachRequest, signal: AbortSignal): Promise<unknown> =>
  request('lesson', body, signal, response => response.json(), 'coach');
