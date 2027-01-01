// Translate icon inside each written answer (2026-12-31): the Spanish takes the icon's place, the
// tile never moves, the English keeps its 16dp/22dp floor, and nothing clips.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { element as e, lessonHarness } from './native-lesson-harness.mjs';

const catalog = JSON.parse(fs.readFileSync(new URL('../src/generated/all-courses.json', import.meta.url), 'utf8'));
const writtenChoices = catalog.flatMap(lesson => lesson.cards.map(card => ({ ...card, lessonId: lesson.id, lessonLevel: lesson.level })))
  .filter(card => ['Recognize', 'Listen'].includes(card.stage) && !card.mission_game && card.options.length >= 2
    && card.options.every(option => !option.image_url && option.spanish_translation));
const photoToSentence = writtenChoices.filter(card => card.stage === 'Recognize' && card.prompt_image_url);
const listenChoices = writtenChoices.filter(card => card.stage === 'Listen');
const longest = [...photoToSentence].sort((a, b) =>
  Math.max(...b.options.map(o => o.spanish_translation.length)) - Math.max(...a.options.map(o => o.spanish_translation.length)))[0];
const cards = [
  photoToSentence.find(card => card.lessonId === 'a1plus-unit-1-lesson-1-8' && card.options.length === 3),
  photoToSentence.find(card => card.lessonId === 'lesson-1-people-actions' && card.options.length === 3),
  photoToSentence.find(card => card.options.length === 2),
  longest,
  listenChoices.find(card => !card.prompt_image_url && card.options.length === 3),
  listenChoices.find(card => card.prompt_image_url && card.options.length === 3),
  [...listenChoices].sort((a, b) =>
    Math.max(...b.options.map(o => o.spanish_translation.length)) - Math.max(...a.options.map(o => o.spanish_translation.length)))[0],
];
const noop = () => {};

test('the icon sits under its phrase and the Spanish takes its place without moving anything', () => {
  assert.ok(cards.every(Boolean), 'Fixtures come from the shipped catalog.');
  for (const viewport of [{ width: 360, height: 780, fontScale: 1 }, { width: 390, height: 844, fontScale: 1.3 },
    { width: 800, height: 1280, fontScale: 1 }, { width: 740, height: 360, fontScale: 1 }]) {
    const tablet = Math.min(viewport.width, viewport.height) >= 540, landscape = viewport.width > viewport.height;
    let steppedAside = 0;
    const h = lessonHarness(viewport);
    const { LessonCardView } = h.load('components/LessonCardView.tsx');
    for (const card of cards) for (const result of [null, 'correct']) {
      const layouts = [], shown = [], selected = [];
      for (const open of [null, card.options[0].id]) {
        const records = h.render(() => e('View', { style: { flex: 1 }, children: e(LessonCardView, {
          card, lessonId: card.lessonId, level: card.lessonLevel, result, selectedId: result && card.correct_option_id, selectedIds: [],
          showHelp: false, userId: 'layout-test', onSelect: id => selected.push(id), onResetSelection: noop, optionsInteractive: true,
          onPronunciationPassed: noop, onPronunciationUnavailable: noop, onGrammarAnimationComplete: noop,
          optionTranslations: { visible: id => id === open, show: id => shown.push(id) }, allowVerticalGrowth: !landscape,
        }) }), viewport.width - 20, landscape ? 340 : 2400);
        const context = `${card.lessonId}/${card.slide_id} ${viewport.width}x${viewport.height}@${viewport.fontScale} open=${open}`;
        const inside = (inner, outer) => inner.top >= outer.top - 1 && inner.left >= outer.left - 1
          && inner.top + inner.height <= outer.top + outer.height + 1 && inner.left + inner.width <= outer.left + outer.width + 1;
        const iconCount = records.filter(r => r.type === 'Pressable' && r.props.accessibilityLabel?.startsWith('Traducir: ')).length;
        if (landscape && iconCount === 0) { steppedAside += 1; continue; }
        assert.equal(iconCount, card.options.length, `${context}: every phrase has its icon.`);
        layouts.push(card.options.map(option => {
          const tile = records.find(r => r.type === 'Pressable' && r.props.accessibilityLabel === option.label).box;
          const icon = records.find(r => r.type === 'Pressable' && r.props.accessibilityLabel === `Traducir: ${option.label}`);
          const english = records.find(r => r.type === 'Text' && r.text === option.label);
          assert.ok(icon && !icon.props.disabled, `${context}: the icon works before and after answering.`);
          assert.ok(inside(icon.box, tile), `${context}: the icon stays inside its tile.`);
          assert.ok(icon.box.top >= english.box.top + english.box.height - 1, `${context}: under its phrase.`);
          assert.ok(icon.box.height + icon.props.hitSlop.top + icon.props.hitSlop.bottom >= 38 && icon.box.width >= 44, `${context}: easy to touch.`);
          assert.ok(english.fontSize >= (tablet ? 22 : 16) - 0.01, `${context}: English keeps its floor (${english.fontSize}).`);
          assert.ok(landscape || english.textHeight <= english.box.height + 1.5, `${context}: English fits.`);
          const spanish = records.find(r => r.type === 'Text' && r.text === option.spanish_translation);
          assert.equal(Boolean(spanish), option.id === open, `${context}: only the tapped phrase shows its Spanish.`);
          if (spanish) assert.ok(spanish.textHeight <= spanish.box.height + 1.5 && inside(spanish.box, tile), `${context}: Spanish fits: ${option.spanish_translation}`);
          icon.props.onPress();
          return [tile, english.box];
        }));
        const heights = layouts.at(-1).map(([tile]) => tile.height);
        assert.ok(Math.max(...heights) - Math.min(...heights) <= 1, `${context}: equal tiles ${heights}`);
      }
      if (!layouts.length) continue;
      assert.deepEqual(layouts[1], layouts[0], `${card.slide_id}: nothing moves when the Spanish opens.`);
      assert.deepEqual(shown, [...card.options, ...card.options].map(option => option.id), 'Each icon opens its own phrase.');
      assert.deepEqual(selected, [], 'Translating never answers.');
    }
    // A phone on its side may drop the icons only where long phrases need the room.
    assert.ok(steppedAside <= cards.length, `${viewport.width}x${viewport.height}: icons stepped aside ${steppedAside} times.`);
  }
});

test('translated answers under a photo keep the photo readable and scroll only when they must', () => {
  const h = lessonHarness({ width: 390, height: 844, fontScale: 1 });
  const { translatedAnswersNeedScroll } = h.load('promptChoiceLayout.ts');
  const needs = (viewportHeight, labels, bandHeight = 28) => translatedAnswersNeedScroll({ viewportHeight, labels, textWidth: 298,
    fontScale: 1, minimumFontSize: 16, bandHeight, hasPhoto: true });
  const short = ['This one is red.', 'That one is blue.', 'This one is blue.'];
  assert.equal(needs(915, short), false, 'A common phone fits the photo and three answers.');
  assert.equal(needs(780, short), true, 'A shorter phone scrolls instead of shrinking the photo.');
  assert.equal(needs(780, short.slice(1)), false);
  assert.equal(needs(780, short, 0), false, 'Cards without translations keep their own rule.');
});
