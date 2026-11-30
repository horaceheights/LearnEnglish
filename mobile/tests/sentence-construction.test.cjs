const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const test = require('node:test');
const source = fs.readFileSync(path.join(__dirname, '../src/sentenceConstruction.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const api = {};
const teaching = {};
const german = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/germanTeaching.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: german });
const spanish = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/spanishTeaching.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: spanish });
const portuguese = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/portugueseTeaching.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: portuguese });
const french = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/frenchTeaching.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: french });
const courseTeachers = { './germanTeaching': german, './spanishTeaching': spanish, './frenchTeaching': french, './portugueseTeaching': portuguese };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/constructionTeaching.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: teaching, require: id => { assert.ok(id in courseTeachers, id); return courseTeachers[id]; } });
vm.runInNewContext(compiled, { exports: api, require: id => { assert.equal(id, './constructionTeaching'); return teaching; } });
const lesson = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/generated/lesson-1-people-actions.json')));
const pilots = lesson.cards.filter(api.isSentenceConstruction);
const rollout = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/generated/a1-course.json')))
  .filter(lesson => lesson.sub_lesson_id !== '1.1' && lesson.lesson_kind !== 'mission')
  .flatMap(lesson => lesson.cards.filter(api.isSentenceConstruction));

test('three ordinary completions lead to four constructions with only required words', () => {
  assert.deepEqual(pilots.map(card => card.slide_id), ['U4', 'U5', 'U6', 'U7']);
  assert.deepEqual(pilots.map(card => card.options.length), [4, 6, 4, 6]);
  for (const card of pilots) {
    assert.doesNotMatch(card.prompt, /[a-z]/i);
    assert.equal(card.options.length, card.correct_option_ids.length);
    assert.equal(card.audio_text, card.answer_audio_text);
    assert.equal(card.audio_assets.find(a => a.purpose === 'prompt').variant, 'prompt');
  }
  for (const card of lesson.cards.filter(c => ['U1', 'U2', 'U3'].includes(c.slide_id))) {
    assert.equal(api.isSentenceConstruction(card), false);
    assert.equal(card.audio_assets[0].variant, 'prompt');
  }
});

test('tap, arbitrary drop, outside drop, removal and repair share ordered validation', () => {
  // 227 since the Unit 5 rebuild: its "Yes, please." card keeps the comma in the prompt and
  // offers two whole words, so it is an ordinary completion rather than a construction.
  // 230 since the Unit 1 rebuild: lessons 1.4-1.6 end with four constructions each (was 4 + 5).
  // 242 since the Unit 2 rebuild: the new 2.7 lesson and the 40-card extensions add 12 constructions.
  // 246 since 2026-09-24: the new 2.10 These and Those and the colors rebuild add four.
  // 263 since 2026-09-25: the engine-built Unit 3 (14 lessons, four new) adds 17.
  // 275 since 2026-09-26: the engine-built Unit 4 has four whole-sentence constructions in each
  // of its ten teaching lessons (40, up from 28).
  // 286 since 2026-09-26: the engine-built Unit 5 has four in each of its ten teaching lessons
  // (40, up from 29).
  // 288 since 2026-09-27: the engine-built Unit 6 has four in each of its eight teaching lessons
  // (32, up from 30).
  // 293 since 2026-09-27: the engine-built Unit 7 has four in each of its eight teaching lessons
  // (32, up from 27).
  // 296 since the 2026-10-08 Unit 5 service revision: the coffee-and-eggs and water
  // thank-you constructions replace the old single U5 construction (net +1).
  // Unit 6's approved 14-lesson story rebuild adds 23 full constructions.
  // 2026-10-19: Unit 7's approved guided-to-independent progression adds 12.
  // 345 since 2026-11-14: A1 2.11 Big and Small has four and the extended Unit 2 review one more.
  // 350 since 2026-11-14: A1 4.11 Everyday Verbs has four and the extended Unit 4 review one more.
  // 355 since 2026-11-14: A1 4.12 Tomorrow and the Week has four and the extended Unit 4 review one more.
  // 363 since 2026-11-14/15: A1 5.11 Buying Things with its four review constructions.
  // 369 since 2026-11-14/15: A1 5.12 Numbers 30 to 100 with its two review constructions.
  // 369 since 2026-11-14/15: A1 5.12 Numbers 30 to 100 with its two review constructions.
  // 375 since 2026-11-14/15: A1 3.13 Phone Number and Address with its two review constructions.
  // 381 since 2026-11-14/15: A1 2.12 In the Classroom with its eight review cards.
  // 389 since 2026-11-14/15: A1 2.13 More Colors with its five review cards.
  // 405 since 2026-11-14/15: A1 4.13 to 4.15 (months and more at home) with sixteen review cards.
  // 421 since 2026-11-14/15: A1 5.13 More Food and 5.14 At the Table with eight review constructions.
  // 458 since 2026-11-14/15: The last seven gap lessons (3.14, 6.13, 7.9 to 7.13).
  assert.equal(rollout.length, 458);
  for (const card of [...pilots, ...rollout]) {
    let selected = api.sentenceSlots(card, []);
    const expected = card.correct_option_ids;
    const dropIndex = Math.min(2, expected.length - 1);
    selected = api.placeSentenceWord(card, selected, expected[dropIndex], dropIndex);
    assert.equal(selected[dropIndex], expected[dropIndex]);
    assert.equal(api.sentenceIsCorrect(card, selected), false);
    assert.deepEqual(api.placeSentenceWord(card, selected, expected[0], -1), selected);
    const replaced = api.placeSentenceWord(card, selected, expected[0], dropIndex);
    assert.equal(replaced[dropIndex], expected[0]);
    assert.ok(api.availableSentenceWords(card, replaced).some(word => word.id === expected[dropIndex]));
    const moved = api.placeSentenceWord(card, selected, expected[dropIndex], 0);
    assert.equal(moved[0], expected[dropIndex]);
    assert.equal(moved[dropIndex], '');
    for (const id of expected) if (!selected.includes(id)) selected = api.placeSentenceWord(card, selected, id);
    assert.equal(api.sentenceIsCorrect(card, selected), true);
    [selected[0], selected[1]] = [selected[1], selected[0]];
    assert.equal(api.sentenceIsCorrect(card, selected), false);
    const preserved = selected.slice(2);
    selected[0] = ''; selected[1] = '';
    selected = api.placeSentenceWord(card, selected, expected[0], 0);
    selected = api.placeSentenceWord(card, selected, expected[1], 1);
    assert.deepEqual(selected.slice(2), preserved);
    assert.equal(api.sentenceIsCorrect(card, selected), true);
  }
});

test('identical woman occurrences are interchangeable but one tile cannot be reused', () => {
  const card = pilots[3];
  const ids = [...card.correct_option_ids];
  [ids[1], ids[5]] = [ids[5], ids[1]];
  assert.equal(api.sentenceIsCorrect(card, ids), true);
  ids[5] = ids[1];
  assert.equal(api.sentenceIsCorrect(card, ids), false);
});

test('long measured feedback enables scrolling before the Retry control can be clipped', () => {
  assert.equal(api.sentenceLayout(304, 600, 1, 4, 240).scrollBank, true);
  assert.ok(api.sentenceLayout(304, 600, 1, 4, 240).imageHeight < api.sentenceLayout(304, 600, 1, 4, 24).imageHeight);
});

test('phone, tablet, landscape and accessibility sizes retain target and label floors', () => {
  for (const [w, h] of [[320, 568], [360, 800], [412, 915], [740, 360], [800, 1280], [1280, 800], [1440, 900]]) {
    for (const scale of [1, 1.3, 1.5, 2]) {
      for (const count of [4, 6, 8]) {
        const layout = api.sentenceLayout(w - 56, h - 230, scale, count);
        assert.ok(layout.tileWidth >= 48);
        assert.ok(layout.tileHeight >= 48);
        assert.ok(layout.tileWidth >= 5 * layout.textSize * 0.62 * scale + 20);
        assert.ok(layout.columns >= 1 && layout.rows * layout.columns >= count);
        assert.ok(layout.imageHeight >= 0);
      }
    }
  }
});

test('a placed word travels from the bank into its slot', () => {
  const bank = { x: 40, y: 600, width: 90, height: 50 };
  const slot = { x: 150, y: 200, width: 120, height: 56 };
  const path = api.tileFlightPath(bank, slot, { x: 10, y: 20 });

  // The flying view is anchored on the destination, in root-relative space.
  assert.equal(path.left, 140);
  assert.equal(path.top, 180);
  assert.equal(path.width, 120);
  assert.equal(path.height, 56);
  // It starts over the bank tile at the bank tile's size, then settles to 0/1.
  assert.equal(path.translateX, (40 + 45) - (150 + 60));
  assert.equal(path.translateY, (600 + 25) - (200 + 28));
  assert.ok(Math.abs(path.scaleX - 90 / 120) < 1e-9);
  assert.ok(Math.abs(path.scaleY - 50 / 56) < 1e-9);
});

test('an unmeasurable or already-arrived placement skips the flight', () => {
  const slot = { x: 150, y: 200, width: 120, height: 56 };
  assert.equal(api.tileFlightPath(null, slot), null);
  assert.equal(api.tileFlightPath(undefined, slot), null);
  assert.equal(api.tileFlightPath(slot, null), null);
  assert.equal(api.tileFlightPath({ x: 0, y: 0, width: 0, height: 10 }, slot), null);
  assert.equal(api.tileFlightPath({ x: NaN, y: 0, width: 10, height: 10 }, slot), null);
  // Same centre: nothing to animate.
  assert.equal(api.tileFlightPath({ x: 155, y: 202, width: 110, height: 52 }, slot), null);
});

test('the flight is decorative: placement commits first and reduced motion skips it', () => {
  const component = fs.readFileSync(path.join(__dirname, '../src/components/SentenceConstruction.tsx'), 'utf8');
  assert.match(
    component,
    /onChange\(next\); return true;[\s\S]*?if \(commit\(next\) && !reduceMotion\) startFlight\(id, target, from\);/,
    'The answer must be committed and validated before the decorative flight starts.',
  );
  assert.match(component, /useReducedMotion/);
  assert.match(component, /pointerEvents="none"/, 'The flying word must not intercept touches.');
  assert.match(component, /useNativeDriver: true/);
  assert.match(
    component,
    /flightAnimation\.current\?\.stop\(\)/,
    'A resize, rotation or new card must end the flight instead of replaying it.',
  );
});

test('both Completa formats support correction without duplicate or lost occurrences', () => {
  const course = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/generated/a1-course.json')));
  const cards = course.flatMap(lesson => lesson.cards.filter(api.isWordConstruction));
  assert.ok(cards.some(card => card.interaction_type === 'complete2'));
  for (const card of cards) {
    const expected = card.correct_option_ids;
    assert.equal(api.sentenceParts(card).filter(part => 'slot' in part).length, expected.length);
    const original = [...expected];
    const swapped = api.placeSentenceWord(card, original, expected[0], 1);
    assert.equal(swapped[0], expected[1]);
    assert.equal(swapped[1], expected[0]);
    assert.deepEqual(original, expected, 'A move does not mutate the prior state used by Undo.');
    assert.equal(api.availableSentenceWords(card, swapped).length, card.options.length - expected.length);
    const returned = api.returnSentenceWord(card, swapped, expected[0]);
    assert.equal(returned[1], '');
    assert.equal(returned[0], expected[1]);
    assert.equal(api.sentenceIsCorrect(card, returned), false, 'A hole in a fixed-size array is incomplete.');
    assert.ok(api.availableSentenceWords(card, returned).some(word => word.id === expected[0]));
    const repaired = api.placeSentenceWord(card, api.placeSentenceWord(card, returned, expected[1], 1), expected[0], 0);
    assert.equal(api.sentenceIsCorrect(card, repaired), true);
    assert.deepEqual(api.placeSentenceWord(card, repaired, 'unknown', 0), repaired);
    const ownership = [...returned.filter(Boolean), ...api.availableSentenceWords(card, returned).map(word => word.id)];
    assert.equal(new Set(ownership).size, card.options.length);
    assert.equal(ownership.length, card.options.length);
  }
});

test('the reported She/is correction keeps the scaffold and returns the used word', () => {
  const card = { stage: 'Use', interaction_type: 'complete2', prompt: '___ ___ a girl.',
    options: [{ id: 'she', label: 'She' }, { id: 'is', label: 'is' }], correct_option_ids: ['she', 'is'] };
  let slots = api.placeSentenceWord(card, [], 'is');
  assert.deepEqual(Array.from(api.availableSentenceWords(card, slots), word => word.label), ['She']);
  slots = api.returnSentenceWord(card, slots, 'is');
  assert.equal(api.availableSentenceWords(card, slots).length, 2);
  slots = api.placeSentenceWord(card, slots, 'she');
  slots = api.placeSentenceWord(card, slots, 'is');
  assert.equal(api.sentenceIsCorrect(card, slots), true);
  assert.equal(api.availableSentenceWords(card, slots).length, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(api.sentenceParts(card))), [
    { slot: 0, suffix: '' }, { slot: 1, suffix: '' }, { text: 'a' }, { text: 'girl.' },
  ]);
});

test('both clients use the shared editor for partial and full construction and omit Reset', () => {
  for (const file of ['../src/screens/LessonScreen.tsx', '../../frontend/components/LessonPlayer.js']) {
    const source = fs.readFileSync(path.join(__dirname, file), 'utf8');
    assert.match(source, /const isSentenceCard = isWordConstruction\(currentCard\)/);
    assert.match(source, /isSentenceCard && nextSelected(?:Option)?Ids\.includes\(['"]['"]\)/);
  }
  for (const file of ['../src/components/SentenceConstruction.tsx', '../../frontend/components/SentenceConstruction.js']) {
    const source = fs.readFileSync(path.join(__dirname, file), 'utf8');
    assert.doesNotMatch(source, /Reiniciar|onReset|allowDrag=\{!compact\}/);
    assert.match(source, /availableSentenceWords\(card, slots\)/);
    assert.match(source, /history\.current\.push\(\[\.\.\.slots\]\)/);
    assert.match(source, /returnSentenceWord/);
    assert.match(source, /Palabras disponibles/);
  }
});
