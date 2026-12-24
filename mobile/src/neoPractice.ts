// Neo conversation pilot (user decision 2026-12-03): a live talking face for
// practice after a unit's lessons. The server decides who may use it and how
// often; this module only names the units that show the entry and its words.
// No imports, so the vm-based tests can load it.
// Unit 1 of every language course (user go-ahead 2026-12-06); the server holds the same list.
export const NEO_PILOT_UNITS: readonly string[] = ['unit-1', 'es-a1-unit-1', 'de-a1-unit-1', 'fr-a1-unit-1', 'pt-a1-unit-1', 'it-a1-unit-1'];
export type NeoStatus = { available: boolean; remaining: number; limit: number; reply_limit: number };
type UnitLesson = { id: string; unit_id?: string };
export const neoUnit = (lesson?: UnitLesson) => lesson?.unit_id && NEO_PILOT_UNITS.includes(lesson.unit_id) ? lesson.unit_id : '';
/** The unit to offer after this lesson: only after the unit's last lesson. */
export function neoAfterLesson(lesson: UnitLesson, catalog: UnitLesson[]) {
  const unit = neoUnit(lesson);
  return unit && catalog.filter(item => item.unit_id === unit).at(-1)?.id === lesson.id ? unit : '';
}
export const neoUnitNumber = (unitId: string) => unitId.match(/\d+/)?.[0] || '';
export const NEO_COPY = {
  es: { chip: 'PRUEBA · NEO', title: 'Practica la Unidad {n} con Neo', button: 'Llamar a Neo', opening: 'Llamando…',
    body: 'Neo es una IA. Te muestra fotos de la unidad y conversa contigo unos minutos sobre lo que aprendiste. No cambia tu progreso.',
    left: 'Te quedan {remaining} de {limit} conversaciones esta semana.', none: 'Ya usaste tus {limit} conversaciones de esta semana.',
    note: 'Neo necesita tu micrófono.',
    error: 'No pudimos abrir a Neo. Revisa tu conexión e inténtalo otra vez.' },
  en: { chip: 'TRIAL · NEO', title: 'Practice Unit {n} with Neo', button: 'Call Neo', opening: 'Calling…',
    body: 'Neo is an AI. He shows you photos from the unit and talks with you for a few minutes about what you learned. It does not change your progress.',
    left: 'You have {remaining} of {limit} conversations left this week.', none: 'You have used your {limit} conversations this week.',
    note: 'Neo needs your microphone.',
    error: 'We couldn’t open Neo. Check your connection and try again.' },
} as const;
export const neoText = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));
/** The entry shows only for an account the server allows; with no conversations left it stays visible but closed. */
export const neoVisible = (status: NeoStatus | null) => Boolean(status?.available);
/** The week's count, or nothing while the server sets no weekly limit (limit 0). */
export const neoCountLine = (status: NeoStatus | null, copy: { left: string; none: string }) =>
  status?.limit ? neoText(neoCanStart(status) ? copy.left : copy.none, { remaining: status.remaining, limit: status.limit }) : '';
export const neoCanStart = (status: NeoStatus | null) => neoVisible(status) && (status?.remaining ?? 0) > 0;
