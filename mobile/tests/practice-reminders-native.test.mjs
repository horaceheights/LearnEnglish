// The reminder offer and profile card keep every control reachable on small and large-text phones.
import assert from 'node:assert/strict';
import test from 'node:test';
import { element as e, lessonHarness } from './native-lesson-harness.mjs';

const settings = { on: true, days: [0, 1, 2, 3, 4], hour: 19, minute: 0 };
for (const viewport of [{ width: 390, height: 844, fontScale: 1 }, { width: 320, height: 568, fontScale: 1.3 },
  { width: 360, height: 640, fontScale: 1.6 }, { width: 740, height: 360, fontScale: 1 }]) {
  test(`reminder offer fits ${JSON.stringify(viewport)}`, () => {
    const h = lessonHarness(viewport);
    const { ReminderOffer } = h.load('components/ReminderOffer.tsx');
    const chosen = [];
    const records = h.render(() => e(ReminderOffer, { lang: 'de', initial: settings, onChoose: value => chosen.push(value) }), viewport.width, viewport.height);
    const days = records.filter(r => r.props.accessibilityRole === 'checkbox');
    assert.equal(days.length, 7);
    assert.equal(days.filter(r => r.props.accessibilityState.checked).length, 5);
    for (const day of days) {
      assert.ok(day.box.width >= 48 && day.box.height >= 48, 'day target');
      assert.ok(day.box.left >= 0 && day.box.left + day.box.width <= viewport.width + 1, 'day clipping');
    }
    const buttons = records.filter(r => r.props.accessibilityRole === 'button' && r.style.position !== 'absolute');
    const answers = buttons.slice(-2);
    for (const answer of answers) {
      assert.ok(answer.box.height >= 48);
      assert.ok(answer.box.top >= 0 && answer.box.top + answer.box.height <= viewport.height + 1, 'answers stay on screen');
    }
    answers[0].props.onPress(); answers[1].props.onPress();
    assert.deepEqual(chosen.map(value => value.on), [true, false]);
  });
}

test('the profile card shows the schedule only while on, and the way to the phone settings when blocked', () => {
  const viewport = { width: 360, height: 640, fontScale: 1.3 };
  const h = lessonHarness(viewport);
  const { ReminderSettingsCard } = h.load('components/ReminderSettingsCard.tsx');
  const draw = (on, blocked, next, goalMet = false) => h.render(() => e(ReminderSettingsCard, { lang: 'es', reminders: { settings: { ...settings, on }, blocked, next, goalMet, change: () => {} } }), 328, 640);
  const has = (records, text) => records.some(r => r.text === text);
  assert.equal(draw(false, false).filter(r => r.props.accessibilityRole === 'checkbox').length, 0);
  const on = draw(true, false);
  assert.equal(on.filter(r => r.props.accessibilityRole === 'checkbox').length, 7);
  assert.equal(has(on, 'Abrir ajustes del teléfono'), false);
  assert.equal(has(draw(true, true), 'Abrir ajustes del teléfono'), true);
  // The next reminder that waits on the phone, or why there is none today.
  const says = (records, text) => records.some(r => typeof r.text === 'string' && r.text.includes(text));
  const wednesday = new Date(2030, 0, 2, 19, 0);
  assert.ok(says(draw(true, false, wednesday), 'Próximo aviso: mié, '));
  assert.ok(says(draw(true, false, wednesday, true), 'Ya cumpliste tu meta de hoy.'));
  assert.ok(says(draw(true, false, null), 'No hay ningún aviso programado.'));
  for (const quiet of [draw(false, false, null), draw(true, true, null), draw(true, false, undefined)]) assert.ok(!says(quiet, 'aviso programado'));
});
