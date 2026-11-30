const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const mod = { exports: {} };
new Function('exports', 'module', ts.transpileModule(read('src/photoTimeline.ts'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText)(mod.exports, mod);
const { TIMELINE_DAYS, TIMELINE_LABELS, timelineFocus, timelineSquares } = mod.exports;

const timeline = { yesterday: '/y.webp', today: '/t.webp', tomorrow: '/t.webp', focus: 'today' };

test('the timeline reads left to right as yesterday, today, tomorrow', () => {
  assert.deepEqual([...TIMELINE_DAYS], ['yesterday', 'today', 'tomorrow']);
  assert.deepEqual(TIMELINE_LABELS.es, { yesterday: 'ayer', today: 'hoy', tomorrow: 'mañana' });
  for (const language of ['es', 'en', 'de', 'fr']) {
    assert.equal(new Set(Object.values(TIMELINE_LABELS[language])).size, 3);
  }
});

test('the bigger photo follows the voice and falls back to the authored day', () => {
  assert.equal(timelineFocus(timeline), 'today');
  assert.equal(timelineFocus(timeline, '/t.webp'), 'today');
  assert.equal(timelineFocus(timeline, '/y.webp'), 'yesterday');
  assert.equal(timelineFocus(timeline, '/another.webp'), 'today');
  assert.equal(timelineFocus({ ...timeline, focus: 'yesterday' }, null), 'yesterday');
});

test('tomorrow is never the focus while the future is not taught', () => {
  const sameAsTomorrow = { yesterday: '/y.webp', today: '/t.webp', tomorrow: '/m.webp', focus: 'yesterday' };
  assert.equal(timelineFocus(sameAsTomorrow, '/m.webp'), 'yesterday');
});

test('the focused square is twice the others and the row fits its frame', () => {
  for (const [width, height] of [[340, 227], [300, 200], [600, 400], [220, 147]]) {
    const { big, small } = timelineSquares(width, height);
    assert.equal(small, Math.floor(big / 2));
    assert.ok(big + 2 * small + 16 <= width, `${width}: row is too wide`);
    assert.ok(big + 18 <= height, `${height}: row is too tall`);
    assert.ok(big >= width * 0.4, `${width}: the focused photo is too small`);
  }
  assert.deepEqual(timelineSquares(0, 0), { big: 0, small: 0 });
});

test('the Learn card draws the timeline in place of its single photo', () => {
  const card = read('src/components/LessonCardView.tsx');
  assert.match(card, /card\.photo_timeline && card\.stage === 'Learn' && card\.options\.length === 1/);
  assert.match(card, /focus=\{timelineFocus\(card\.photo_timeline, playingTurnImageUrl\)\}/);
  const component = read('src/components/PhotoTimeline.tsx');
  assert.match(component, /day === 'tomorrow' \? styles\.notTaughtYet : null/);
  assert.match(component, /notTaughtYet: \{ opacity: 0\.35 \}/);
});

test('every installed timeline names bundled photos and keeps its Learn photo on the focused day', () => {
  const generated = path.join(__dirname, '../src/generated');
  let seen = 0;
  for (const file of fs.readdirSync(generated).filter(name => name.endsWith('.json'))) {
    const lesson = JSON.parse(fs.readFileSync(path.join(generated, file), 'utf8'));
    for (const card of lesson.cards || []) {
      if (!card.photo_timeline) continue;
      seen += 1;
      const days = card.photo_timeline;
      assert.equal(card.stage, 'Learn', `${file} ${card.slide_id}`);
      assert.notEqual(days.yesterday, days.today, `${file} ${card.slide_id}`);
      assert.equal(card.options[0].image_url, days[days.focus], `${file} ${card.slide_id}`);
      for (const day of TIMELINE_DAYS) {
        const asset = path.join(__dirname, '../assets', days[day].replace(/^\//, ''));
        assert.ok(fs.existsSync(asset), `${file} ${card.slide_id}: ${days[day]} is not bundled`);
      }
      for (const turn of card.audio_turns || []) {
        assert.ok([days.yesterday, days.today].includes(turn.image_url), `${file} ${card.slide_id}`);
      }
    }
  }
  assert.ok(seen >= 4, 'A1+ 4.7 teaches the past with four timeline cards');
});
