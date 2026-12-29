// Neo conversation pilot (user decision 2026-12-03): a live talking face for
// practice after a unit's lessons. The server decides who may use it and how
// often; this module only names the units that show the entry and its words.
// No imports, so the vm-based tests can load it.
// Unit 1 of every language course (user go-ahead 2026-12-06); the server holds the same list.
export const NEO_PILOT_UNITS: readonly string[] = ['unit-1', 'es-a1-unit-1', 'de-a1-unit-1', 'fr-a1-unit-1', 'pt-a1-unit-1', 'it-a1-unit-1'];
export type NeoStatus = { available: boolean; remaining: number; limit: number; reply_limit: number };
type UnitLesson = { id: string; unit_id?: string };
export const neoUnit = (lesson?: UnitLesson) => lesson?.unit_id && NEO_PILOT_UNITS.includes(lesson.unit_id) ? lesson.unit_id : '';
type SequenceLesson = { id: string; course_id: string; sub_lesson_id?: string | null };
/** The lessons of this lesson's unit, in order, from the sequence that holds every language course. */
export function neoUnitLessons(lesson: { id: string }, sequence: readonly SequenceLesson[]): string[] {
  const unitOf = (item: SequenceLesson) => `${item.course_id}:${item.sub_lesson_id?.split('.')[0]}`;
  const own = sequence.find(item => item.id === lesson.id);
  return own ? sequence.filter(item => unitOf(item) === unitOf(own)).map(item => item.id) : [];
}
/** The unit to offer after this lesson: only after the unit's last lesson. */
export function neoAfterLesson(lesson: UnitLesson, sequence: readonly SequenceLesson[]) {
  const unit = neoUnit(lesson);
  return unit && neoUnitLessons(lesson, sequence).at(-1) === lesson.id ? unit : '';
}
/** Neo opens once every lesson of the unit is passed (user decision 2026-12-29). */
export function neoUnitProgress(lessonIds: readonly string[], progress: Readonly<Record<string, { passed: boolean } | undefined>>) {
  const done = lessonIds.filter(id => progress[id]?.passed).length;
  return { done, total: lessonIds.length, finished: lessonIds.length > 0 && done === lessonIds.length };
}
export const neoUnitNumber = (unitId: string) => unitId.match(/\d+/)?.[0] || '';
export const NEO_COPY = {
  es: { chip: 'PRUEBA · NEO', title: 'Practica la Unidad {n} con Neo', button: 'Llamar a Neo', opening: 'Llamando…',
    body: 'Neo es una IA. Te muestra fotos de la unidad y conversa contigo unos minutos sobre lo que aprendiste. No cambia tu progreso.',
    left: 'Te quedan {remaining} de {limit} conversaciones esta semana.', none: 'Ya usaste tus {limit} conversaciones de esta semana.',
    note: 'Neo necesita tu micrófono.',
    locked: 'Termina la Unidad {n} para llamar a Neo',
    lockedStart: 'Son {total} lecciones. ¡Empieza con la primera!',
    lockedLeft: 'Llevas {done} de {total} lecciones. ¡Te faltan {left}!',
    lockedLast: 'Llevas {done} de {total} lecciones. ¡Solo te falta 1!',
    error: 'No pudimos abrir a Neo. Revisa tu conexión e inténtalo otra vez.' },
  en: { chip: 'TRIAL · NEO', title: 'Practice Unit {n} with Neo', button: 'Call Neo', opening: 'Calling…',
    body: 'Neo is an AI. He shows you photos from the unit and talks with you for a few minutes about what you learned. It does not change your progress.',
    left: 'You have {remaining} of {limit} conversations left this week.', none: 'You have used your {limit} conversations this week.',
    note: 'Neo needs your microphone.',
    locked: 'Finish Unit {n} to call Neo',
    lockedStart: 'It has {total} lessons. Start with the first one!',
    lockedLeft: 'You have done {done} of {total} lessons. {left} to go!',
    lockedLast: 'You have done {done} of {total} lessons. Just 1 to go!',
    error: 'We couldn’t open Neo. Check your connection and try again.' },
} as const;
export const neoText = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));
/** How far the learner is from calling Neo, while the unit is unfinished. */
export const neoLockedLine = ({ done, total }: { done: number; total: number }, copy: { lockedStart: string; lockedLeft: string; lockedLast: string }) =>
  neoText(done === 0 ? copy.lockedStart : total - done === 1 ? copy.lockedLast : copy.lockedLeft, { done, total, left: total - done });
/** The entry shows only for an account the server allows; with no conversations left it stays visible but closed. */
export const neoVisible = (status: NeoStatus | null) => Boolean(status?.available);
/** The week's count, or nothing while the server sets no weekly limit (limit 0). */
export const neoCountLine = (status: NeoStatus | null, copy: { left: string; none: string }) =>
  status?.limit ? neoText(neoCanStart(status) ? copy.left : copy.none, { remaining: status.remaining, limit: status.limit }) : '';
export const neoCanStart = (status: NeoStatus | null) => neoVisible(status) && (status?.remaining ?? 0) > 0;
