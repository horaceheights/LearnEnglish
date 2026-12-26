// Look-alike word notes on Learn cards (user request 2026-12-26).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const src = file => fs.readFileSync(path.resolve(__dirname, '../src', file), 'utf8');
const api = {};
new Function('exports', ts.transpileModule(src('learnWordHints.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(api);

// Every Learn card of every bundled lesson, by the language it teaches.
const taught = {};
const lessons = [];
const directory = path.resolve(__dirname, '../src/generated');
for (const file of fs.readdirSync(directory).filter(name => name.endsWith('.json'))) {
  const lesson = JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8'));
  if (!Array.isArray(lesson.cards)) continue;
  const target = lesson.cards.find(card => card.target_language)?.target_language || 'en';
  lessons.push([lesson, target]);
  for (const card of lesson.cards) if (card.stage === 'Learn') ((taught[target] ||= {})[card.prompt.trim()] ||= []).push(card);
}

let count = 0;
for (const [target, helps] of Object.entries(api.LEARN_LOOK_ALIKES)) for (const [help, entries] of Object.entries(helps)) {
  for (const [prompt, [word, means]] of Object.entries(entries)) {
    const cards = taught[target]?.[prompt];
    assert.ok(cards?.length, `${target}: no Learn card teaches "${prompt}"; a changed sentence needs its note moved.`);
    // "der See" names the gender that the card teaches with Ein.
    const shown = word.replace(/^der /, '');
    assert.ok(prompt.toLowerCase().includes(shown.toLowerCase()), `${prompt} contains ${shown}`);
    for (const card of cards) {
      const stem = means.replace(/^to /, '').slice(0, 4).toLowerCase();
      assert.ok(card.spanish_translation.toLowerCase().includes(stem), `${target} "${prompt}": note says ${means}, card says ${card.spanish_translation}`);
      assert.equal(card.options.length, 1, `${prompt} shows its automatic translation`);
    }
    // One phone line under a one-line translation.
    assert.ok(api.learnWordHint(prompt, target, help).length <= 46, prompt);
    count++;
  }
}
assert.equal(api.learnWordHint('Wir reden.', 'de', 'en'), '“reden” = to talk, not to read');
assert.equal(api.learnWordHint('A library', 'en', 'es'), '“library” = biblioteca, no librería');
assert.equal(api.learnWordHint('Wir reden.', 'de', 'es'), '', 'reden misleads English readers only.');

const [reden] = lessons.find(([lesson]) => lesson.id === 'de-a1-unit-3-lesson-3-2');
const before = JSON.stringify(reden);
const hinted = api.withLearnWordHints(reden, 'de', 'en');
assert.deepEqual(hinted.cards.filter(card => card.word_hint).map(card => card.prompt), ['Wir reden.'], 'Learn only: practice cards never give the answer.');
assert.equal(hinted.cards.find(card => card.word_hint).learn_translation_preview_ms, 4000);
assert.equal(JSON.stringify(reden), before, 'The bundled lesson is never changed.');
assert.equal(api.withLearnWordHints(reden, 'de', 'es'), reden);

const screen = src('screens/LessonScreen.tsx');
assert.match(screen, /withLearnWordHints\(\s*localizeLesson\([\s\S]{0,120}?targetLanguageForLesson\(lessonId\), lang\)/);
assert.match(screen, /\{learnTranslationText\(currentCard,[^\n]*\}\s*\{currentCard\.word_hint/);
console.log(`Learn look-alike notes: ${count} sentences match their cards.`);
