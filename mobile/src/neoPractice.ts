// Neo conversation pilot (user decision 2026-12-03): a live talking face for
// practice after a unit's lessons. The server decides who may use it and how
// often; this module only names the units that show the entry and its words.
// No imports, so the vm-based tests can load it.
export const NEO_PILOT_UNITS: readonly string[] = ['unit-1'];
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
  es: { chip: 'PRUEBA · NEO', title: 'Practica la Unidad {n} con Neo', button: 'Hablar con Neo', opening: 'Abriendo…',
    body: 'Neo es una IA. Conversa unos minutos en inglés sobre lo que aprendiste. No cambia tu progreso.',
    left: 'Te quedan {remaining} de {limit} conversaciones esta semana.', none: 'Ya usaste tus {limit} conversaciones de esta semana.',
    note: 'Se abre en el navegador y te pide permiso para usar el micrófono.',
    error: 'No pudimos abrir a Neo. Revisa tu conexión e inténtalo otra vez.' },
  en: { chip: 'TRIAL · NEO', title: 'Practice Unit {n} with Neo', button: 'Talk to Neo', opening: 'Opening…',
    body: 'Neo is an AI. Talk for a few minutes in English about what you learned. It does not change your progress.',
    left: 'You have {remaining} of {limit} conversations left this week.', none: 'You have used your {limit} conversations this week.',
    note: 'It opens in the browser and asks to use the microphone.',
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
