const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

const src = path.join(__dirname, '../src');
const cache = new Map();
function load(file) {
  if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
  if (cache.has(file)) return cache.get(file);
  const exports = {};
  cache.set(file, exports);
  new Function('exports', 'require', ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText)(exports, id => load(path.resolve(path.dirname(file), id.endsWith('.json') ? id : `${id}.ts`)));
  return exports;
}
const { PAIR_WINDOWS, photoPair, playingPart } = load(path.join(src, 'photoPair.ts'));
const { bubbleLayout, optionSpeaker, speakerAnchor } = load(path.join(src, 'speakerBubble.ts'));
const { imageChoiceLayout, PHOTO_PAIR_ASPECT } = load(path.join(src, 'lessonViewportLayout.ts'));
const lessons = ['a1plus-unit-2-lesson-2-5', 'es-a1-plus-unit-2-lesson-2-5']
  .map(id => load(path.join(src, 'generated', `${id}.json`)));
const pairCards = lessons.flatMap(lesson => lesson.cards.filter(card => card.options.some(option => option.lead_image_url)));

test('both 2.5 lessons show their nine picture choices as pairs', () => {
  assert.equal(pairCards.length, 18);
  for (const card of pairCards) assert.ok(card.options.every(option => photoPair(option)), card.slide_id);
});

test('the bubble follows the part being said and never tells the choices apart', () => {
  for (const card of pairCards) {
    assert.deepEqual(card.audio_turns.map(turn => playingPart(card, turn.image_url)), [0, 1], card.slide_id);
    assert.equal(playingPart(card, null), null);
    for (const option of card.options) assert.ok(optionSpeaker(card, option.image_url), `${card.slide_id}: every choice has a bubble`);
  }
  const view = fs.readFileSync(path.join(src, 'components/LessonCardView.tsx'), 'utf8');
  // The playing part comes from the card, not from the option, so all choices move together.
  assert.match(view, /speakingPart=\{speaking \? playingPart\(card, playingTurnImageUrl\) : null\}/);
});

test('every bubble has room inside its own cropped photo', () => {
  // Pair heights from a small phone with three choices to a tablet.
  for (const height of [70, 84, 100, 130, 170, 260]) for (const card of pairCards) for (const option of card.options) {
    photoPair(option).forEach((image, part) => {
      const width = height * 1.5;
      const anchor = speakerAnchor(image, optionSpeaker(card, option.image_url));
      const [left, right] = PAIR_WINDOWS[part];
      const bubble = bubbleLayout(anchor, width, height, PAIR_WINDOWS[part]);
      const where = `${card.slide_id} ${image} at ${height}`;
      assert.ok(bubble, `${where}: no bubble`);
      assert.ok(bubble.left >= left * width && bubble.left + bubble.size <= right * width, `${where}: cut off`);
      assert.notEqual(bubble.side, 'below', `${where}: hides the thing the line is about`);
      const [headLeft, headTop, headRight, headBottom] = anchor.head;
      assert.ok(bubble.left + bubble.size <= headLeft * width || bubble.left >= headRight * width
        || bubble.top + bubble.height <= headTop * height || bubble.top >= headBottom * height, `${where}: covers the head`);
    });
  }
});

test('the whole photo is the default bubble frame', () => {
  const anchor = speakerAnchor('/lesson-assets/a1plus-unit-2-n04-e3ff5a2c75ecd73b.webp', 'ana');
  assert.deepEqual(bubbleLayout(anchor, 240, 160), bubbleLayout(anchor, 240, 160, [0, 1]));
});

test('pairs take the bigger arrangement on an upright phone and fit the space', () => {
  const shares = PAIR_WINDOWS.reduce((sum, [left, right]) => sum + right - left, 0);
  assert.ok(Math.abs(shares * 1.5 - PHOTO_PAIR_ASPECT) < 0.04, 'the frame matches its two photo windows');
  for (const [width, height] of [[332, 300], [360, 430], [384, 520]]) for (const count of [2, 3]) {
    const pairs = imageChoiceLayout(width, height, count, true, true);
    if (count === 2) assert.equal(pairs.columns, 1);
    assert.ok(pairs.optionWidth >= (count === 2 ? 190 : 125), `${width}x${height} ${count}: ${pairs.optionWidth} is too small`);
    assert.ok(pairs.height <= height + 0.01 && pairs.width <= width + 0.01, `${width}x${height} ${count}`);
  }
  assert.equal(imageChoiceLayout(360, 430, 3, true).columns, 2, 'single photos keep their grid');
});
