const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

// The memory bubble (user design 2026-12-03): a person today, small in a lower corner,
// remembering the scene in a big thought bubble; past on the left, future on the right.
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const mod = { exports: {} };
new Function('exports', 'module', ts.transpileModule(read('src/memoryBubble.ts'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText)(mod.exports, mod);
const { memoryBubbleLayout, personCrop, memoryLabel } = mod.exports;

// Teaching photo frames: phone portrait and landscape, small phone, tablet.
const FRAMES = [[340, 227], [300, 200], [220, 147], [600, 400], [480, 260]];
const inside = (box, width, height) => box.left >= 0 && box.top >= 0
  && box.left + (box.width ?? box.size) <= width && box.top + (box.height ?? box.size) <= height;

test('a flashback has the bubble on the left and the person at the lower right; the future mirrors it', () => {
  for (const [width, height] of FRAMES) {
    const past = memoryBubbleLayout(width, height, 'past');
    const future = memoryBubbleLayout(width, height, 'future');
    assert.ok(past.bubble.left < width - past.bubble.left - past.bubble.width, `${width}: past bubble is not on the left`);
    assert.ok(past.person.left > width / 2 && past.person.top > height / 2, `${width}: past person is not at the lower right`);
    assert.ok(future.bubble.left > width - future.bubble.left - future.bubble.width, `${width}: future bubble is not on the right`);
    assert.ok(future.person.left < width / 2 && future.person.top > height / 2, `${width}: future person is not at the lower left`);
    assert.equal(past.bubble.left + past.bubble.width + future.bubble.left, width, `${width}: the two layouts are not mirrors`);
  }
});

test('the bubble is most of the card and everything stays inside the frame', () => {
  for (const [width, height] of FRAMES) {
    for (const direction of ['past', 'future']) {
      const layout = memoryBubbleLayout(width, height, direction);
      assert.ok(inside(layout.bubble, width, height), `${width}x${height} ${direction}: bubble`);
      assert.ok(inside(layout.person, width, height), `${width}x${height} ${direction}: person`);
      for (const dot of layout.dots) assert.ok(inside(dot, width, height), `${width}x${height} ${direction}: dot`);
      const inner = (width - 12) * (height - 12);
      assert.ok(layout.bubble.width * layout.bubble.height >= 0.48 * inner, `${width}x${height}: bubble too small`);
      assert.ok(layout.person.size >= 0.2 * height, `${width}x${height}: person too small to recognize`);
    }
  }
  assert.equal(memoryBubbleLayout(0, 0, 'past').person.size, 0);
});

test('the thought dots run all the way from the bubble to the person, shrinking toward the head', () => {
  // User, 2026-12-04: the bubble's connection must reach the person's head.
  for (const [width, height] of FRAMES) {
    for (const direction of ['past', 'future']) {
      const { bubble, person, dots, radius } = memoryBubbleLayout(width, height, direction);
      assert.ok(dots.length >= 3, `${width} ${direction}: a trail needs at least three dots`);
      const center = { x: person.left + person.size / 2, y: person.top + person.size / 2 };
      const mid = dot => ({ x: dot.left + dot.size / 2, y: dot.top + dot.size / 2 });
      const distance = (dot, point) => Math.hypot(mid(dot).x - point.x, mid(dot).y - point.y);
      for (let i = 1; i < dots.length; i++) {
        assert.ok(dots[i - 1].size >= dots[i].size, `${width} ${direction}: dots do not shrink toward the person`);
        assert.ok(distance(dots[i - 1], center) > distance(dots[i], center), `${width} ${direction}: dots do not lead to the person`);
        const gap = distance(dots[i - 1], mid(dots[i])) - dots[i - 1].size / 2 - dots[i].size / 2;
        assert.ok(gap >= 0 && gap <= person.size * 0.3, `${width} ${direction}: dots overlap or leave a hole (${gap})`);
      }
      const last = dots[dots.length - 1];
      const toCircle = distance(last, center) - person.size / 2 - last.size / 2;
      assert.ok(toCircle >= -1 && toCircle <= 3, `${width} ${direction}: the last dot does not reach the person (${toCircle})`);
      const inset = radius * (1 - Math.SQRT1_2);
      const corner = { x: direction === 'past' ? bubble.left + bubble.width - inset : bubble.left + inset, y: bubble.top + bubble.height - inset };
      assert.ok(distance(dots[0], corner) <= dots[0].size / 2 + 3, `${width} ${direction}: the first dot does not touch the bubble`);
    }
  }
});

test('no writing is drawn on the bubble or the timeline, only screen-reader labels', () => {
  // User decision 2026-12-04: the pictures serve every course and help language.
  for (const file of ['src/components/MemoryBubble.tsx', 'src/components/PhotoTimeline.tsx']) {
    const source = read(file);
    assert.doesNotMatch(source, /<Text\b/, `${file} draws text`);
    assert.match(source, /accessibilityLabel=/, `${file} lost its screen-reader label`);
  }
});

test('the person photo fills its circle with the authored face in the middle', () => {
  for (const focus of [[0.5, 0.4], [0.1, 0.1], [0.9, 0.8]]) {
    const crop = personCrop(80, 1.5, focus, 2);
    assert.ok(crop.left <= 0 && crop.top <= 0);
    assert.ok(crop.left + crop.width >= 80 && crop.top + crop.height >= 80, `${focus}: an empty edge shows`);
  }
  const centered = personCrop(80, 1.5, [0.5, 0.5], 2);
  assert.equal(Math.round(centered.left + 0.5 * centered.width), 40);
});

test('the screen-reader label follows the help language and falls back to Spanish', () => {
  const bubble = { scene: '/a.webp', person: '/b.webp', direction: 'past', labels: { es: 'hace 20 años', en: '20 years ago' } };
  assert.equal(memoryLabel(bubble, 'en'), '20 years ago');
  assert.equal(memoryLabel(bubble, 'de'), 'hace 20 años');
});

test('the Learn card draws the bubble in place of its single photo', () => {
  const card = read('src/components/LessonCardView.tsx');
  assert.match(card, /card\.memory_bubble && card\.stage === 'Learn' && card\.options\.length === 1/);
  assert.match(card, /<MemoryBubble bubble=\{card\.memory_bubble\}/);
});

test('every installed bubble shows bundled photos and keeps its Learn photo as the scene', () => {
  const generated = path.join(__dirname, '../src/generated');
  for (const file of fs.readdirSync(generated).filter(name => name.endsWith('.json'))) {
    const lesson = JSON.parse(fs.readFileSync(path.join(generated, file), 'utf8'));
    for (const card of lesson.cards || []) {
      const bubble = card.memory_bubble;
      if (!bubble) continue;
      assert.equal(card.stage, 'Learn', `${file} ${card.slide_id}`);
      assert.equal(card.options[0].image_url, bubble.scene, `${file} ${card.slide_id}`);
      assert.notEqual(bubble.scene, bubble.person, `${file} ${card.slide_id}`);
      assert.equal(bubble.direction, 'past', `${file} ${card.slide_id}: the future is not taught yet`);
      assert.ok(bubble.labels.es, `${file} ${card.slide_id}: Spanish label`);
      for (const photo of [bubble.scene, bubble.person]) {
        assert.ok(fs.existsSync(path.join(__dirname, '../assets', photo.replace(/^\//, ''))), `${file} ${card.slide_id}: ${photo} is not bundled`);
      }
    }
  }
});
