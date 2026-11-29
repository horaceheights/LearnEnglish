// Daily goal per language (user decision 2026-11-28,
// docs/product/multilingual-architecture.md): active lesson time counts per target
// language and local day, pauses in the background and after a minute without a tap,
// is celebrated without stopping the lesson, and the home shows days met this week.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const mobileRoot = path.resolve(__dirname, '..');
const read = relative => fs.readFileSync(path.join(mobileRoot, relative), 'utf8');
function load(relative, modules = {}) {
  const output = ts.transpileModule(read(relative), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const exports = {};
  vm.runInNewContext(output, { exports, require: name => modules[name] || {} });
  return exports;
}

const time = load('src/practiceTime.ts');
const plain = value => JSON.parse(JSON.stringify(value));
const german = { target: 'de', help: 'en', dailyMinutes: 10, daysPerWeek: 3, startedAt: '2026-11-23T00:00:00.000Z' };

test('time counts only in the foreground and within a minute of the last tap', () => {
  assert.equal(time.activeTick(1, 5, true), 1);
  assert.equal(time.activeTick(1, 5, false), 0);
  assert.equal(time.activeTick(1, 60, true), 0);
  assert.equal(time.activeTick(1, 59.5, true), 0.5);
  // A timer resumed after a long suspension does not add the gap.
  assert.equal(time.activeTick(600, 2, true), 5);
});

test('each language and local day keeps its own total, and the larger total wins', () => {
  let entries = time.addPractice([], 'de', '2026-11-28', 90);
  entries = time.addPractice(entries, 'de', '2026-11-28', 30);
  entries = time.addPractice(entries, 'es', '2026-11-28', 40);
  assert.equal(time.practiceSeconds(entries, 'de', '2026-11-28'), 120);
  assert.equal(time.practiceSeconds(entries, 'es', '2026-11-28'), 40);
  const merged = plain(time.mergePractice(entries, [
    { target: 'de', day: '2026-11-28', seconds: 60 },
    { target: 'es', day: '2026-11-28', seconds: 40 },
    { target: 'de', day: '2026-11-27', seconds: 700 },
  ]));
  const find = (target, day) => merged.find(entry => entry.target === target && entry.day === day);
  assert.deepEqual([find('de', '2026-11-28').seconds, find('de', '2026-11-28').dirty], [120, true]);
  assert.deepEqual([find('es', '2026-11-28').seconds, find('es', '2026-11-28').dirty], [40, false]);
  assert.equal(find('de', '2026-11-27').seconds, 700);
});

test('the week counts days that met the goal since Monday against the planned days', () => {
  const entries = [
    { target: 'de', day: '2026-11-23', seconds: 600 }, // Monday, met
    { target: 'de', day: '2026-11-24', seconds: 599 }, // short by a second
    { target: 'de', day: '2026-11-26', seconds: 900 },
    { target: 'es', day: '2026-11-25', seconds: 900 }, // another language
    { target: 'de', day: '2026-11-22', seconds: 900 }, // last week
    { target: 'de', day: '2026-11-28', seconds: 250 },
  ];
  assert.deepEqual(plain(time.practiceWeek(entries, german, '2026-11-28')),
    { todayMinutes: 4, goalMinutes: 10, goalMet: false, daysMet: 2, daysPlanned: 3 });
  assert.equal(time.practiceWeek(entries, german, '2026-11-26').goalMet, true);
  assert.equal(time.practiceWeek(entries, german, '2026-11-30').daysMet, 0);
});

test('the goal is celebrated once, on the tick that reaches it', () => {
  assert.equal(time.crossesGoal(599, 600, 10), true);
  assert.equal(time.crossesGoal(600, 601, 10), false);
  assert.equal(time.crossesGoal(100, 200, 10), false);
  assert.equal(time.localDay(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});

test('the store queues device time for upload and settles when the server agrees', async () => {
  const saved = new Map();
  const storage = { getItem: async key => saved.get(key) ?? null, setItem: async (key, value) => { saved.set(key, value); } };
  const { createPracticeStore } = load('src/practiceStore.ts', { './practiceTime': time });
  const store = createPracticeStore(storage);
  await Promise.all([store.record('u:g', 'de', '2026-11-28', 30), store.record('u:g', 'de', '2026-11-28', 15)]);
  const uploads = [];
  await store.sync('u:g', async day => { uploads.push(plain(day)); return { ...day, seconds: day.seconds + 100 }; });
  assert.deepEqual(uploads, [{ target: 'de', day: '2026-11-28', seconds: 45 }]);
  const entries = plain(await store.load('u:g'));
  assert.deepEqual(entries, [{ target: 'de', day: '2026-11-28', seconds: 145, dirty: false }]);
  assert.deepEqual(plain(await store.load('other:g')), []);
});

test('the app counts learner lessons, not QA, and the home shows the week', () => {
  const app = read('App.tsx');
  assert.match(app, /const lessonTarget = screen\.qaMode \? null : targetLanguageForLesson\(screen\.lessonId\)/);
  assert.match(app, /<LessonPracticeFrame[\s\S]*<LessonScreen[\s\S]*<\/LessonPracticeFrame>/);
  assert.match(app, /practiceWeek=\{week\}/);
  const frame = read('src/components/LessonPracticeFrame.tsx');
  // The banner never blocks the lesson.
  assert.match(frame, /pointerEvents="none"/);
  assert.match(frame, /onStartShouldSetResponderCapture=\{touch\}/);
  assert.match(read('src/hooks/usePracticeTimer.ts'), /return false;/);
  assert.match(read('src/screens/CourseScreen.tsx'), /Esta semana: \{met\} de \{planned\} días/);
  assert.match(read('src/accountSync.ts'), /practiceDays\.importRemote\(scope, snapshot\.practice \|\| \[\]\)/);
});
