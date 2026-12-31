// User decisions 2026-12-29 and 2026-12-31: in every lesson of every course a tapped word is heard alone with its meaning above it,
// the whole sentence is translated by the icon below it, and one or two missed words are repeated by themselves.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import { element as e, lessonHarness } from './native-lesson-harness.mjs';

const ts = createRequire(import.meta.url)('typescript');
const read = file => fs.readFileSync(new URL(file, import.meta.url), 'utf8');
const course = name => { const data = JSON.parse(read(`../src/generated/${name}-course.json`)); return data.lessons ?? data; };
const catalogs = JSON.parse(read('../src/generated/course-catalogs.json'));
const screen = { width: 390, height: 844, fontScale: 1 };
const plain = lessonHarness(screen);
const { wordTapParts, lessonWordLanguages, partOfSpokenWord } = plain.load('wordTaps.ts');
const { WORD_MEANINGS } = plain.load('wordMeanings.ts');
const { localizeLesson } = plain.load('helpLanguage.ts');
const { uiLanguageForLesson } = plain.load('uiLanguage.ts');
const { words: WORD_AUDIO, packs: WORD_PACKS } = JSON.parse(read('../src/generated/word-audio-packs.json'));
const { wordsToRepeat, alignedWordScores } = plain.load('missedWords.ts');
const { speechTokens } = plain.load('pronunciationEngine.ts');
const tapLessons = ['a1', 'a1-plus', 'a2'].flatMap(course);
const unit1 = tapLessons.slice(0, 13);
const wordsIn = text => text.toLowerCase().match(/\p{L}+/gu) ?? [];
// German with Spanish help is ready but not offered yet, so its words are checked too.
const pairs = catalogs.flatMap(({ id, targetLanguage, helpLanguages }) => [...helpLanguages, ...(id === 'de-a1' ? ['es'] : [])]
  .map(help => ({ id, target: targetLanguage, help, lessons: course(id) })));

/** Every sentence of a course whose words can be tapped, with the translation shown beside it. */
function sentences({ target, help, lessons }) {
  const found = [];
  for (const authored of lessons) {
    const lesson = localizeLesson(authored, help, uiLanguageForLesson(authored.id));
    for (const card of lesson.cards) {
      const at = `${help} ${lesson.id}/${card.slide_id} ${card.stage}`;
      for (const text of [card.prompt, card.audio_text, card.answer_audio_text]) if (text) found.push([at, text, card.spanish_translation || '']);
      for (const option of card.options ?? []) if (option.label) found.push([at, option.label, option.spanish_translation || '']);
    }
  }
  // Control cues, never shown as sentences.
  return found.filter(([, text]) => !/^Elige|^Escucha y|^Listen and choose/.test(text) && !(target === 'en' && /[áéíóúñ¡¿]/i.test(text)));
}

test('every lesson of every course has word taps in each of its help languages', () => {
  assert.equal(new Set(pairs.map(pair => pair.id)).size, catalogs.length);
  for (const { id, target, help, lessons } of pairs) for (const lesson of lessons) {
    assert.deepEqual({ ...lessonWordLanguages(lesson.id, help) }, { target, help }, `${id} ${lesson.id}`);
  }
  assert.equal(lessonWordLanguages('lesson-1', 'de'), null, 'a help language without meanings keeps the sentence tap');
});

for (const pair of pairs) test(`${pair.id} with ${pair.help} help: every word has its own recording and a meaning`, () => {
  const missing = new Set(), { target, help } = pair;
  const meanings = WORD_MEANINGS[target][help];
  for (const [at, text] of sentences(pair)) {
    const parts = wordTapParts(text, '', pair);
    for (const part of parts) if (/\p{L}/u.test(part.text) && !(part.word && WORD_AUDIO[target][part.word])) missing.add(`${at}: ${part.text} (${text})`);
    for (const [index, token] of speechTokens(text).entries()) if (!partOfSpokenWord(parts, index)?.word) missing.add(`${at}: ${token} (${text})`);
  }
  assert.deepEqual([...missing].slice(0, 40), [], 'add the lesson\'s new words to scripts/word_audio*.json');
  assert.deepEqual(Object.keys(WORD_AUDIO[target]).sort(), Object.keys(meanings).sort());
  for (const [word, forms] of Object.entries(meanings)) assert.ok(forms.length && forms.every(form => form.trim()), word);
});

test('the words of every Unit 1 play without a download', () => {
  for (const { id, target, help, lessons } of pairs) {
    if (target !== 'en' && !id.endsWith('-a1')) continue;
    for (const [at, text] of sentences({ target, help, lessons: lessons.filter(lesson => lesson.unit_id === lessons[0].unit_id) })) {
      for (const { word } of wordTapParts(text, '', { target, help })) if (word) assert.ok(WORD_PACKS[WORD_AUDIO[target][word].pack].bundled, `${at}: ${word}`);
    }
  }
});

test('a tapped word shows the meaning its own sentence uses', () => {
  const english = { target: 'en', help: 'es' };
  const shown = (text, translation, languages = english) => wordTapParts(text, translation, languages).filter(part => part.word).map(part => part.meaning);
  assert.deepEqual([...shown('They are friends.', 'Ellas son amigas.')], ['ellas', 'son', 'amigas']);
  assert.deepEqual([...shown('They are friends.', 'Ellos son amigos.')], ['ellos', 'son', 'amigos']);
  assert.equal(shown('They', 'Ellos / Ellas')[0], 'Ellos / Ellas');
  // A meaning can be several words, and names keep their capital.
  assert.deepEqual([...shown('Ana runs once a week.', 'Ana corre una vez por semana.')], ['Ana', 'corre', 'una vez', 'una', 'semana']);
  assert.deepEqual([...shown('Turn left at the traffic light.', 'Da vuelta a la izquierda en el semáforo.')].slice(-2), ['semáforo', 'semáforo']);
  // `a.m.` and `T-shirt` are one word, never the article `a` or a letter.
  const pieces = (text, translation) => wordTapParts(text, translation, english).filter(part => part.word).map(part => [part.text, part.word, part.meaning]);
  assert.deepEqual(pieces('It is three a.m.', 'Son las 3 de la mañana.').at(-1), ['a.m.', 'a.m.', 'de la mañana']);
  assert.deepEqual(pieces('A blue T-shirt', 'Una camiseta azul').at(-1), ['T-shirt', 't-shirt', 'camiseta']);
  // Words joined by a hyphen or an apostrophe are one word, and the meaning follows each help language.
  assert.deepEqual([...shown('Où est ma grand-mère ?', 'Where is my grandmother?', { target: 'fr', help: 'en' })], ['where', 'is', 'my', 'grandmother']);
  assert.deepEqual([...shown('Sie sind Freundinnen.', 'They are friends.', { target: 'de', help: 'en' })], ['they', 'are', 'friends']);
  assert.deepEqual(['en', 'es', 'de', 'fr'].map(help => shown('gato', '', { target: 'pt', help })[0].toLowerCase()), ['cat', 'gato', 'katze', 'chat']);
  const spoken = wordTapParts("Bon après-midi !", '', { target: 'fr', help: 'en' });
  assert.equal(partOfSpokenWord(spoken, 1), partOfSpokenWord(spoken, 2), 'graded as two words, practiced as one');
  for (const pair of pairs) for (const [at, text, translation] of sentences(pair)) {
    const parts = wordTapParts(text, translation, pair);
    assert.equal(parts.map(part => part.text).join(''), text, `${at} keeps the sentence exactly`);
    // When the translation holds one of a word's meanings, that is the one the learner sees.
    const words = ` ${wordsIn(translation).join(' ')} `;
    for (const part of parts) if (part.word && !translation.includes('/')) {
      const possible = WORD_MEANINGS[pair.target][pair.help][part.word].filter(form => words.includes(` ${wordsIn(form).join(' ')} `));
      if (possible.length) assert.ok(possible.includes(part.meaning), `${at}: ${part.word} → ${part.meaning} in "${translation}"`);
    }
  }
});

const graded = (entries, extra = {}) => ({ text_score: { word_score_list: entries.map(([word, quality_score, error_type = 'None']) => ({ word, quality_score, error_type })) }, ...extra });

test('one or two missed words are repeated alone; more, or most of a short sentence, repeat it all', () => {
  const sentence = 'The boy is eating.';
  const repeat = (entries, accepted = false, extra) => [...wordsToRepeat(sentence, graded(entries, extra), accepted)];
  assert.deepEqual(repeat([['The', 90], ['boy', 20], ['is', 90], ['eating', 90]]), [1]);
  assert.deepEqual(repeat([['The', 90], ['boy', 90], ['is', null, 'Omission'], ['eating', 30]]), [2, 3]);
  assert.deepEqual(repeat([['The', 10], ['boy', 10], ['is', 10], ['eating', 90]]), []);
  assert.deepEqual(repeat([['The', 90], ['boy', 90], ['is', 90], ['eating', 90]], true), []);
  assert.deepEqual(repeat([['The', 30], ['boy', 90], ['is', 90], ['eating', 90]], true), [0], 'small words count too');
  assert.deepEqual(repeat([['The', 90], ['boy', 90], ['is', 90], ['eating', 58]]), [3], 'the weakest word explains the failure');
  assert.deepEqual(repeat([['The', 90], ['boy', 90], ['is', 90], ['eating', 55]], false, { diagnostics: { missingFinalWords: ['eating'] } }), [3]);
  assert.deepEqual([...wordsToRepeat('A cat', graded([['A', 5], ['cat', 5]]), false)], []);
  assert.deepEqual([...wordsToRepeat('Cat', graded([['Cat', 5]]), false)], []);
  assert.deepEqual([...wordsToRepeat(sentence, {}, false)], [], 'no word scores, no word practice');
});

test('an extra spoken word never moves the marks to the wrong word', () => {
  const result = graded([['um', 0, 'Insertion'], ['The', 90], ['boy', 20], ['is', 90], ['eating', 90]]);
  assert.deepEqual([...alignedWordScores('The boy is eating.', result).map(score => score.quality_score)], [90, 20, 90, 90]);
  assert.deepEqual([...wordsToRepeat('The boy is eating.', result, false)], [1]);
});

/** The production tap controller with a clock, one fake player per clip and React reduced to its state. */
function controller() {
  const states = [], refs = [], timers = [], players = [], log = [];
  let at = 0, refAt = 0, now = 0;
  const react = {
    createContext: () => ({}), useContext: () => null, useEffect: () => {}, useCallback: fn => fn, useMemo: fn => fn(),
    useRef: value => refs[refAt] ? refs[refAt++] : (refs[refAt++] = { current: value }),
    useState: value => { const i = at++; if (!(i in states)) states[i] = value; return [states[i], next => { states[i] = next; }]; },
  };
  const api = {};
  const code = ts.transpileModule(read('../src/components/WordTaps.tsx'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 } }).outputText;
  vm.runInNewContext(code, { exports: api, Promise,
    setTimeout: (fn, ms) => { const timer = { fn, at: now + ms }; timers.push(timer); return timer; }, clearTimeout: timer => { timer.fn = null; },
    require: id => id === 'react' ? react
      : id === 'expo-audio' ? { setAudioModeAsync: async () => {}, createAudioPlayer: source => {
        const player = { source, play: () => log.push(`play ${source}`), pause() {}, release: () => log.push(`stop ${source}`), addListener: (_, fn) => { player.end = () => fn({ didJustFinish: true }); } };
        players.push(player); return player; } }
      : id.endsWith('/wordAudio') ? { hasWordAudio: (_, word) => ['the', 'boy', 'later'].includes(word), wordAudioReady: (_, word) => word !== 'later', wordAudioSource: async (language, word) => word }
      : id === 'react-native' ? { StyleSheet: { create: x => x } } : {} });
  const render = () => { at = 0; refAt = 0; return api.useWordTapController({ target: 'en', help: 'es' }, 'card', () => log.push('lesson pauses'), () => log.push('lesson resumes')); };
  const tap = (word, extra) => render().api.tap({ key: word, word, meaning: word, lift: 0, event: { nativeEvent: { pageX: 50, pageY: 90 } }, ...extra });
  const settle = () => new Promise(resolve => setImmediate(resolve));
  const pass = ms => { now += ms; for (const timer of [...timers]) if (timer.fn && timer.at <= now) { const { fn } = timer; timer.fn = null; fn(); } };
  return { render, tap, settle, pass, players, log };
}

test('tapping a word pauses the lesson voice, plays the word, holds the card, then resumes the voice', async () => {
  const c = controller();
  c.tap('boy'); await c.settle();
  assert.deepEqual(c.log, ['lesson pauses', 'play boy']);
  assert.equal(c.render().bubble.meaning, 'boy');
  assert.ok(c.render().holdingRef.current, 'the card may not move on while the meaning is up');
  c.players[0].end();
  assert.deepEqual(c.log.slice(2), ['stop boy', 'lesson resumes']);
  c.pass(3000); assert.equal(c.render().bubble, null); assert.ok(c.render().holding);
  c.pass(1200); assert.ok(!c.render().holding);
});

test('a second word replaces the first, and a silent clip cannot freeze the card', async () => {
  const c = controller();
  c.tap('the'); await c.settle(); c.tap('boy'); await c.settle();
  c.players[0].end();
  assert.deepEqual(c.log, ['lesson pauses', 'play the', 'stop the', 'lesson pauses', 'play boy']);
  c.pass(2500);
  assert.equal(c.log.filter(line => line === 'lesson resumes').length, 1);
  c.tap('missing'); assert.equal(c.players.length, 2, 'a word without a recording does nothing');
});

test('before its language is downloaded a later word shows its meaning and the lesson goes on', async () => {
  const c = controller();
  c.tap('later'); await c.settle();
  assert.equal(c.render().bubble.meaning, 'later'); assert.equal(c.players.length, 0);
  assert.deepEqual(c.log, ['lesson pauses', 'lesson resumes']);
});

test('only the word sound owner continues: a speaking card reopens its own step', async () => {
  const c = controller(); let reopened = 0, open;
  c.tap('boy', { ready: new Promise(resolve => { open = resolve; }), onEnd: () => { reopened += 1; } }); await c.settle();
  assert.deepEqual(c.log, ['lesson pauses'], 'the word waits for the microphone to close');
  open(); await c.settle(); c.players[0].end();
  assert.equal(reopened, 1); assert.ok(!c.log.includes('lesson resumes'));
  c.tap('boy', { onEnd: () => { reopened += 1; } }); await c.settle(); c.render().stopSound(); c.players[1].end?.(); c.pass(9000);
  assert.equal(reopened, 1, 'an interrupted word never restarts anything');
});

// The real cards inside their real space, with word taps switched on.
const enabled = () => (file, source) => {
  if (file.endsWith('WordTaps.tsx')) return source.replace('createContext<WordTapApi | null>(null)', 'createContext<WordTapApi | null>({ activeKey: null, tap() {}, clear() {}, stopSound() {}, canSay: () => true, audio: async word => word, parts: (sentence, translation) => require("../wordTaps").wordTapParts(sentence, translation, { target: "en", help: "es" }) })');
  return source;
};
const inside = (records, width, height, at) => {
  for (const { box, text, textHeight, props } of records.slice(1)) {
    const label = text || props.accessibilityLabel || '';
    assert.ok(box.left >= -1 && box.left + box.width <= width + 1 && box.top + box.height <= height + 1, `${at}: "${label}" leaves ${width}x${height}: ${JSON.stringify(box)}`);
    if (text.trim() && textHeight) assert.ok(textHeight <= box.height + 1.5, `${at}: "${text}" is cut`);
  }
};
const noop = () => {};
const sentence = card => card.answer_audio_text || card.audio_text || card.prompt;
const speaking = tapLessons.flatMap(lesson => lesson.cards.filter(card => card.stage === 'Speak' && !card.mission_game).map(card => ({ ...card, lessonId: lesson.id, level: lesson.level })))
  .sort((a, b) => (b.audio_text || b.prompt).length - (a.audio_text || a.prompt).length);

/** One loaded app per screen size and state; the cards then share it. */
function speakingCards(viewport, pronunciation, focus, taps = true) {
  const h = lessonHarness(viewport, { pronunciation, sourceTransform: (file, source) => {
    const text = taps ? enabled()(file, source) : source;
    return focus && file.endsWith('PronunciationPractice.tsx') ? text
      .replace('useState<WordFocus | null>(null)', 'useState<WordFocus | null>({ sentence, indexes: [speechTokens(sentence).length - 1], at: 0, missed: false })') : text;
  } });
  const { LessonCardView } = h.load('components/LessonCardView.tsx');
  const landscape = viewport.width > viewport.height;
  const width = landscape ? viewport.width - 230 : viewport.width - 20, height = landscape ? viewport.height - 40 : viewport.height - 290;
  return card => ({ width, height, records: h.render(() => e('View', { style: { flex: 1 }, children: e(LessonCardView, { card, lessonId: card.lessonId, level: card.level, result: null, selectedId: null, selectedIds: [],
    showHelp: false, userId: 'layout-test', onSelect: noop, onResetSelection: noop, optionsInteractive: false, onPronunciationPassed: noop, onPronunciationUnavailable: noop, onGrammarAnimationComplete: noop }) }), width, height) });
}
const phones = [{ width: 360, height: 740, fontScale: 1 }, { width: 390, height: 844, fontScale: 1.3 }, { width: 740, height: 360, fontScale: 1 }, { width: 915, height: 412, fontScale: 1.3 }];
const bottom = records => Math.max(...records.slice(1).map(({ box }) => box.top + box.height));

/** Speak pages do not scroll, so the new controls may never make a card taller than the one learners have today. */
function eachSpeakingCard(phases, focus, check) {
  for (const viewport of phones) for (const phase of phases) {
    const before = speakingCards(viewport, { phase }, false, false), after = speakingCards(viewport, { phase }, focus);
    for (const card of speaking.slice(0, 5)) {
      const { records, width, height } = after(card), at = `${viewport.width}/${viewport.fontScale}/${phase}/${card.prompt}`;
      const limit = viewport.width > viewport.height ? height : Math.max(height, bottom(before(card).records));
      inside(records, width, limit, at);
      check(records, card, phase, at);
    }
  }
}

test('Speak shows tappable words and the translate icon without growing the card', () => {
  eachSpeakingCard(['model', 'listening'], false, (records, card, phase, at) => {
    const icon = records.find(r => r.props.accessibilityLabel === 'Traducir la frase');
    assert.ok(icon, at); const { hitSlop } = icon.props;
    assert.ok(icon.box.height + hitSlop.top + hitSlop.bottom >= 44 && icon.box.width >= 44, 'the icon is easy to touch');
  });
});

test('a missed word is practiced alone: big, with its own speaker, inside the same card', () => {
  eachSpeakingCard(['model', 'listening', 'checking'], true, (records, card, phase, at) => {
    const sentence = card.audio_text || card.prompt, word = speechTokens(sentence).at(-1);
    assert.ok(records.some(r => r.type === 'Text' && r.text === word && r.style.fontSize === 30), `${at}: the word is big`);
    const speaker = records.find(r => r.props.accessibilityLabel === `Escuchar ${word}`);
    assert.ok(speaker && speaker.box.width >= 52 && speaker.box.height >= 52, at);
    assert.equal(speaker.props.disabled, phase === 'checking', 'the word can be heard again until it is being graded');
    assert.ok(records.some(r => r.text === sentence), 'the sentence stays on screen');
    assert.ok(!records.some(r => r.props.accessibilityLabel === 'Traducir la frase'));
  });
});

test('Completa: words around the gaps are heard, an empty gap still translates, and finished tiles say their word', () => {
  const card = unit1.flatMap(lesson => lesson.cards).find(c => c.stage === 'Use' && c.interaction_type === 'complete2' && c.correct_option_ids?.length);
  const taps = [];
  for (const result of [null, 'correct']) {
    const h = lessonHarness(screen, { sourceTransform: enabled() });
    h.load('components/WordTaps.tsx').WordTapContext.value.tap = tap => taps.push(tap.word);
    const { SentenceConstruction } = h.load('components/SentenceConstruction.tsx');
    const records = h.render(() => e(SentenceConstruction, { card, selected: result ? card.correct_option_ids : [], result, disabled: false, onChange: noop, onReplay: noop, onRetry: noop }), 370, 560);
    assert.ok(records.some(r => r.props.accessibilityLabel === 'Traducir la frase'));
    const tile = records.find(r => r.props.accessibilityLabel?.startsWith('Escuchar '));
    assert.equal(Boolean(tile), result === 'correct', 'a tile is an answer until the sentence is right');
    tile?.props.onPress({ nativeEvent: { pageX: 1, pageY: 1 } });
  }
  assert.equal(taps.length, 1); assert.ok(WORD_AUDIO.en[taps[0]]);
});

test('Completa in a later lesson: the sentence of A1+ 2.5 and the longest ones keep their words, icon and picture on screen', () => {
  const cards = tapLessons.flatMap(lesson => lesson.cards.filter(c => c.stage === 'Use' && c.correct_option_ids?.length));
  const longest = [...cards].sort((a, b) => sentence(b).length - sentence(a).length).slice(0, 3);
  const pointing = cards.find(c => sentence(c) === "This one is green, but that one isn't.");
  assert.ok(pointing);
  const h = lessonHarness({ width: 390, height: 844, fontScale: 1 }, { sourceTransform: enabled() });
  const { SentenceConstruction } = h.load('components/SentenceConstruction.tsx');
  for (const card of [pointing, ...longest]) for (const result of [null, 'correct']) {
    const records = h.render(() => e(SentenceConstruction, { card, selected: result ? card.correct_option_ids : [], result, disabled: false, onChange: noop, onReplay: noop, onRetry: noop }), 370, 560);
    const at = `${card.slide_id} ${sentence(card)}`;
    const icon = records.find(r => r.props.accessibilityLabel === 'Traducir la frase');
    assert.ok(icon && icon.box.left >= 0 && icon.box.left + icon.box.width <= 370 && icon.box.top + icon.box.height <= 560, `${at}: ${JSON.stringify(icon?.box)}`);
    const picture = records.find(r => r.props.testID === 'construction-sentence-surface');
    assert.ok(picture && icon.box.top + icon.box.height <= picture.box.top + picture.box.height + 1, `${at}: the icon stays inside the sentence card`);
  }
});

test('lessons without word taps keep their own gestures', () => {
  const h = lessonHarness(screen);
  const { SentenceConstruction } = h.load('components/SentenceConstruction.tsx');
  const card = unit1.flatMap(lesson => lesson.cards).find(c => c.stage === 'Use' && c.correct_option_ids?.length);
  const records = h.render(() => e(SentenceConstruction, { card, selected: [], result: null, disabled: false, onChange: noop, onReplay: noop, onRetry: noop }), 370, 560);
  assert.ok(!records.some(r => r.props.accessibilityLabel === 'Traducir la frase'));
});
