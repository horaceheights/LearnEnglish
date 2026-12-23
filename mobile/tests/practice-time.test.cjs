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
  const week = plain(time.practiceWeek(entries, german, '2026-11-28'));
  assert.deepEqual({ ...week, days: undefined }, { todayMinutes: 4, goalMinutes: 10, goalMet: false, daysMet: 2, daysPlanned: 3, streak: 0, days: undefined });
  // The goal card's week strip: Monday first, met days, today, and the days still ahead.
  assert.deepEqual(week.days.map(day => [day.day.slice(8), day.met, day.today, day.future]), [
    ['23', true, false, false], ['24', false, false, false], ['25', false, false, false], ['26', true, false, false],
    ['27', false, false, false], ['28', false, true, false], ['29', false, false, true]]);
  assert.equal(time.practiceWeek(entries, german, '2026-11-26').streak, 1);
  assert.equal(time.practiceWeek(entries, german, '2026-11-26').goalMet, true);
  assert.equal(time.practiceWeek(entries, german, '2026-11-30').daysMet, 0);
});

test('the streak counts goal days in a row across weeks, and today not met yet keeps it alive', () => {
  const day = (d, seconds = 600) => ({ target: 'de', day: d, seconds });
  const entries = [day('2026-11-27'), day('2026-11-28'), day('2026-11-29'), day('2026-11-30'), day('2026-11-25'),
    { target: 'es', day: '2026-11-26', seconds: 900 }];
  // Friday to Monday across the week boundary; Wednesday is cut off by Thursday.
  assert.equal(time.practiceWeek(entries, german, '2026-11-30').streak, 4);
  // Tuesday with only a little practice: yesterday's run still counts.
  assert.equal(time.practiceWeek([...entries, day('2026-12-01', 120)], german, '2026-12-01').streak, 4);
  assert.equal(time.practiceWeek([...entries, day('2026-12-01')], german, '2026-12-01').streak, 5);
  // A missed day ends it.
  assert.equal(time.practiceWeek(entries, german, '2026-12-02').streak, 0);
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
  // The home's goal card (2026-12-02): a ring, this week's days and the streak.
  assert.match(read('src/screens/CourseScreen.tsx'), /<DailyGoalCard lang=\{lang\} week=\{practiceWeek\} \/>/);
  const card = read('src/components/DailyGoalCard.tsx');
  assert.match(card, /Esta semana: \{met\} de \{planned\} días/);
  assert.match(card, /<ProgressRing /);
  assert.match(card, /week\.days\.map/);
  assert.match(card, /week\.streak >= 2/);
  // Two compact rows (user choice 2026-12-23): a 30 point ring beside the title, day letters inside the marks.
  assert.match(card, /size=\{30\}/);
  assert.match(card, /height: 24, justifyContent: 'center', width: 24/);
  assert.match(card, /ui\(lang, DAY_NAMES\[index\]\)\.charAt\(0\)\.toUpperCase\(\)/);
  assert.match(card, /if \(!week\.goalMet \|\| reduceMotion \|\| celebratedDay === today\) return;/, 'the bounce plays once a day and never with reduced motion');
  assert.doesNotMatch(read('src/ui/ProgressRing.tsx'), /react-native-svg|LinearGradient/, 'the ring needs no native module');
  assert.match(read('src/accountSync.ts'), /practiceDays\.importRemote\(scope, snapshot\.practice \|\| \[\]\)/);
});
