// The dictation invitation (user request 2026-12-31): the steps are shown on a
// handwritten sheet, and the buttons stay in sight on every phone.
import assert from 'node:assert/strict';
import test from 'node:test';
import { element as e, lessonHarness } from './native-lesson-harness.mjs';

const noop = () => {};
function offer(viewport, uiLanguage, { seconds = 0, target = 'en', brief = false, declined = false } = {}) {
  const h = lessonHarness(viewport, { uiLanguage, sourceTransform: (file, source) => file.endsWith('DictationOffer.tsx')
    ? source.replace('useState(0)', `useState(${seconds})`).replace('[declined, setDeclined] = useState(false)', `[declined, setDeclined] = useState(${declined})`) : source });
  const { DictationOffer } = h.load('components/DictationOffer.tsx');
  const records = h.render(() => e(DictationOffer, { active: true, brief, target, width: viewport.width, height: viewport.height,
    onStart: noop, onSkip: noop, onDecline: noop }), viewport.width, viewport.height);
  return { h, records, cues: h.load('dictation/dictationInvite.ts').NEO_INVITES[uiLanguage]?.cues };
}
const phone = { width: 390, height: 844, fontScale: 1 };
const lines = records => records.filter(record => record.type === 'Text' && /^[12]\. (A|Un|Ein)/.test(record.text) && record.style.fontFamily === 'Caveat_700Bold');

test('the short invitation only asks, and can still show how it works', () => {
  for (const language of ['es', 'en', 'de', 'fr']) {
    const { h, records } = offer(phone, language, { brief: true });
    const { ui } = h.load('uiText.ts');
    const shown = text => records.some(record => record.text === ui(language, text, { count: 5 }));
    assert.ok(shown('¿Cómo funciona?') && shown('Muy recomendado') && shown('{count} frases, una foto y listo.'), language);
    assert.ok(!shown('Una foto aquí mismo') && !records.some(record => /^[123]\. (Escucha|Listen|Hör|Écoute)/.test(record.text)), language);
  }
});

test('after "No me interesa" both answers are in sight', () => {
  for (const viewport of [phone, { width: 320, height: 568, fontScale: 1.3 }, { width: 780, height: 360, fontScale: 1 }]) {
    const { h, records } = offer(viewport, 'es', { declined: true });
    for (const label of ['Entendido', 'Mejor sí, sigue ofreciéndolo']) {
      const button = records.find(record => record.props.accessibilityLabel === h.load('uiText.ts').ui('es', label) && record.props.onPress);
      assert.ok(button.box.top >= 0 && button.box.top + button.box.height <= viewport.height + 1, label);
    }
  }
});

test('the example is handwritten in the studied language and follows what Neo says', () => {
  const { cues } = offer(phone, 'es');
  const hidden = record => record.style.opacity === 0;
  assert.deepEqual(lines(offer(phone, 'es', { target: 'de' }).records).map(line => line.text), ['1. Ein Junge', '2. Ein Mädchen']);
  assert.deepEqual(lines(offer(phone, 'es').records).map(hidden), [true, true]);
  assert.deepEqual(lines(offer(phone, 'es', { seconds: cues.write + .05 }).records).map(hidden), [false, true]);
  // The camera frame is on screen only while he talks about the photo.
  const corners = records => records.filter(record => record.style.position === 'absolute' && record.style.width === 26 && record.style.height === 26).length;
  assert.equal(corners(offer(phone, 'es', { seconds: cues.write + .05 }).records), 0);
  assert.equal(corners(offer(phone, 'es', { seconds: cues.camera + .05 }).records), 4);
  assert.equal(corners(offer(phone, 'es', { seconds: cues.check + .05 }).records), 0);
});

for (const viewport of [phone, { width: 320, height: 568, fontScale: 1 }, { width: 360, height: 740, fontScale: 1.3 },
  { width: 780, height: 360, fontScale: 1 }, { width: 820, height: 1180, fontScale: 1 }]) {
  for (const language of ['es', 'en', 'de', 'fr']) {
    test(`the buttons are in sight and the example is whole: ${language} ${JSON.stringify(viewport)}`, () => {
      const { h, records, cues } = offer(viewport, language, { seconds: 9 });
      const { ui } = h.load('uiText.ts');
      for (const label of ['¡Sí, vamos!', 'Ahora no', 'No me interesa']) {
        const button = records.find(record => record.props.accessibilityLabel === ui(language, label) && record.props.onPress);
        assert.ok(button.box.top >= 0 && button.box.top + button.box.height <= viewport.height + 1, `${label} ends at ${button.box.top + button.box.height}`);
        assert.ok(button.box.left >= 0 && button.box.left + button.box.width <= viewport.width + 1 && button.box.height >= 48, label);
      }
      const written = lines(records);
      assert.equal(written.length, 2);
      for (const line of written) assert.ok(line.box.left >= 0 && line.box.left + line.box.width <= viewport.width, 'the paper is on screen');
      if (viewport === phone) assert.ok(written[1].box.top + written[1].box.height < viewport.height - 130, 'the example shows without scrolling');
      assert.ok(cues || ['de', 'fr'].includes(language));
    });
  }
}
