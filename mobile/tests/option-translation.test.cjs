// A translate icon in every written answer the learner can pick (user decision 2026-12-31,
// replacing the single Traducir button of 2026-11-18): Reconoce and Escucha text choices and
// mission conversation replies. Each icon shows only its own phrase's Spanish, in the icon's
// place, for three seconds, before or after answering. Completa keeps its own sentence tap.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

const root = path.join(__dirname, '..');
const api = {};
new Function('exports', ts.transpileModule(fs.readFileSync(path.join(root, 'src/optionTranslations.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText)(api);
const {
  OPTION_TRANSLATION_ICON_HEIGHT,
  OPTION_TRANSLATION_MAX_LINES,
  optionTranslationBand,
  optionTranslationLineCount,
  optionTranslationsAvailable,
  writtenChoiceCard,
} = api;

const written = (...pairs) => pairs.map(([label, spanish_translation], index) => (
  { id: String(index), image_url: '', label, spanish_translation }));
const card = (overrides = {}) => ({
  stage: 'Recognize', prompt: '', prompt_image_url: '/lesson-assets/a1_bag.webp',
  options: written(['It is a bag.', 'Es una bolsa.'], ['It is a pen.', 'Es un bolígrafo.']),
  ...overrides,
});

test('every written-choice Recognize, Listen or reply card whose choices have Spanish offers Traducir', () => {
  assert.equal(optionTranslationsAvailable(card()), true);
  assert.equal(optionTranslationsAvailable(card({ prompt: 'What is it?' })), true,
    'A question above the photo still offers the choices in Spanish.');
  assert.equal(optionTranslationsAvailable(card({ stage: 'Listen', prompt_image_url: '' })), true,
    'Escucha written choices offer Traducir too.');
  assert.equal(optionTranslationsAvailable(card({ prompt_image_url: '' })), true);
  assert.equal(optionTranslationsAvailable(card({ stage: 'Listen', mission_game: { kind: 'conversation-decision' } })), true,
    'Mission conversation replies offer Traducir.');
  assert.equal(optionTranslationsAvailable(card({ stage: 'Listen', mission_game: { kind: 'crowd-search' } })), false,
    'Scene searches answer by tapping the photo, not text.');
  assert.equal(optionTranslationsAvailable(card({ stage: 'Use' })), false, 'Completa keeps its sentence tap.');
  assert.equal(optionTranslationsAvailable(card({
    options: written(['It is a bag.', 'Es una bolsa.'], ['It is a pen.', '']),
  })), false, 'A missing translation hides the button rather than showing a fallback.');
  assert.equal(optionTranslationsAvailable(card({
    options: [{ id: 'a', image_url: '/a.webp', label: 'A bag', spanish_translation: 'Una bolsa' },
      { id: 'b', image_url: '/b.webp', label: 'A pen', spanish_translation: 'Un bolígrafo' }],
  })), false, 'Picture choices are not written choices.');
  assert.equal(optionTranslationsAvailable(null), false);
});

test('every tile reserves one band that holds the icon and the longest Spanish', () => {
  assert.equal(optionTranslationLineCount(card().options, 300, 15), 1);
  const long = written(['Who are they? They are the grandparents. They are sitting and sleeping. They are not talking.',
    '¿Quiénes son ellos? Son los abuelos. Están sentados y durmiendo. No están hablando.'], ['Short.', 'Corta.']);
  const lines = optionTranslationLineCount(long, 280, 15);
  assert.ok(lines >= 2 && lines <= OPTION_TRANSLATION_MAX_LINES, `${lines} lines for the longest Spanish`);
  assert.equal(optionTranslationLineCount(written(['A', '']), 280, 15), 0);
  assert.equal(optionTranslationBand(card().options, 300, false, 1).height, OPTION_TRANSLATION_ICON_HEIGHT);
  assert.ok(optionTranslationBand(long, 280, false, 1).height >= lines * 19);
  assert.equal(optionTranslationBand(written(['A', '']), 280, false, 1).height, 0);
});

test('every catalog written-choice card offers Traducir with distinct Spanish', () => {
  const catalog = JSON.parse(fs.readFileSync(path.join(root, 'src/generated/all-courses.json'), 'utf8'));
  const counts = { Recognize: 0, Listen: 0, decision: 0 };
  for (const lesson of catalog) {
    for (const current of lesson.cards) {
      if (!writtenChoiceCard(current)) continue;
      counts[current.mission_game ? 'decision' : current.stage] += 1;
      assert.equal(optionTranslationsAvailable(current), true, `${lesson.id}/${current.slide_id}`);
      const spanish = current.options.map(option => option.spanish_translation.trim());
      assert.equal(new Set(spanish).size, spanish.length, `${lesson.id}/${current.slide_id}: distinct Spanish`);
      for (const value of spanish) {
        assert.doesNotMatch(value, /^¡?Elige|Traducción no disponible/, `${lesson.id}/${current.slide_id}`);
      }
    }
  }
  // The A1+ Unit 1 mission was rebuilt on 2026-11-18 as 1.13 with voice gates instead of conversation
  // decisions (A1+ standards D4), so no catalog card uses them now; mission-conversation-decision.test.cjs
  // keeps their Traducir surface tested on both clients. Any decision card that returns is still checked above.
  assert.ok(counts.Recognize > 600 && counts.Listen > 550, JSON.stringify(counts));
});

test('each phrase opens alone, for its own three seconds, and never carries over to another card', () => {
  const hook = {}, slots = [], timers = [];
  let cursor = 0;
  const react = {
    useState(initial) { const i = cursor++; slots[i] ??= { value: initial }; return [slots[i].value, next => { slots[i].value = typeof next === 'function' ? next(slots[i].value) : next; }]; },
    useRef(initial) { return slots[cursor++] ??= { current: initial }; },
    useCallback: fn => fn,
    useEffect(fn, [key]) { const i = cursor++; if (slots[i]?.key === key) return; slots[i]?.cleanup?.(); slots[i] = { key, cleanup: fn() }; },
  };
  new Function('exports', 'require', 'setTimeout', 'clearTimeout', ts.transpileModule(fs.readFileSync(path.join(root, 'src/hooks/useOptionTranslations.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText)(hook, () => react, (fn, delay) => { timers.push({ fn, delay }); return timers.length - 1; }, id => { if (timers[id]) timers[id].fn = () => {}; });
  const render = key => { cursor = 0; const value = hook.useOptionTranslations(key); cursor = 0; return hook.useOptionTranslations(key) ?? value; };
  const open = key => ['a', 'b'].filter(render(key).visible).join('');
  assert.equal(open('one'), '', 'Nothing opens by itself.');
  render('one').show('a'); assert.equal(open('one'), 'a', 'Only the tapped phrase opens.');
  render('one').show('b'); assert.equal(open('one'), 'ab');
  assert.deepEqual(timers.map(timer => timer.delay), [3000, 3000]);
  render('one').show('a'); timers[0].fn(); assert.equal(open('one'), 'ba'.split('').sort().join(''), 'A second tap restarts the three seconds.');
  timers[1].fn(); assert.equal(open('one'), 'a', 'Each phrase closes on its own.');
  assert.equal(open('two'), ''); assert.equal(open('one'), '', 'Coming back to a card starts closed.');
});

test('both clients put the icon beside the answer button and removed the instruction-box button', () => {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const screen = read('src/screens/LessonScreen.tsx'), cardView = read('src/components/LessonCardView.tsx');
  const web = read('../frontend/components/LessonPlayer.js');
  const decisions = [read('src/components/MissionConversationDecision.tsx'), read('../frontend/components/MissionConversationDecision.js')];
  for (const source of decisions) {
    assert.match(source, /const translations = useOptionTranslations\(card\.slide_id\)/);
    assert.match(source, /optionTranslationsAvailable\(card\)/);
  }
  for (const source of [screen, web]) assert.match(source, /optionTranslationsAvailable\(currentCard\)/);
  for (const source of [cardView, web, ...decisions]) {
    assert.match(source, /\{tile\}\s*<OptionTranslation /, 'The icon is a sibling of the answer button, so it can never answer.');
  }
  for (const source of [screen, cardView, web, ...decisions]) {
    assert.doesNotMatch(source, /Traducir las opciones|OPTION_TRANSLATION_BUTTON_LABEL|optionTranslationButtonLabel/);
  }
  assert.match(screen, /!\(optionsTranslate && currentCard\.stage === 'Listen'\)/, 'A Listen prompt is the heard cue and is never translated.');
  assert.match(cardView, /const effectiveTextOptionHeight = optionTranslationReserve \+/, 'Every tile keeps the same band, open or closed.');
});
