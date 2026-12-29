// Practice reminders (user decision 2026-12-23, docs/planning/practice-reminders-plan.md):
// opt-in, on chosen weekdays at one time, never on a day whose goal is met, and
// silent after two weeks without opening the app.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const mobileRoot = path.resolve(__dirname, '..');
const read = relative => fs.readFileSync(path.join(mobileRoot, relative), 'utf8');
function load(relative, modules = {}, Clock = Date) {
  const output = ts.transpileModule(read(relative), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText;
  const exports = {};
  vm.runInNewContext(output, { exports, Date: Clock, require: name => {
    if (name in modules) return modules[name];
    throw new Error(`${relative} needs ${name}`);
  } });
  return exports;
}
const plain = value => JSON.parse(JSON.stringify(value));

const uiText = load('src/uiText.ts');
const languages = load('src/learnerLanguages.ts');
const plan = load('src/reminders/reminderPlan.ts', { '../uiText': uiText, '../learnerLanguages': languages });
const store = load('src/reminders/reminderStore.ts', { './reminderPlan': plan });
const stamp = date => `${date.getMonth() + 1}/${date.getDate()} ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
const weekdays = { on: true, days: [0, 1, 2, 3, 4], hour: 19, minute: 0 };
// Wednesday 23 December 2026, 10:00.
const wednesday = new Date(2026, 11, 23, 10, 0);

test('the weekly goal fills in the weekdays, at 7:00 p.m.', () => {
  for (let goal = 1; goal <= 7; goal += 1) {
    const settings = plan.defaultReminderSettings(goal);
    assert.equal(settings.days.length, goal);
    assert.equal(new Set(settings.days).size, goal);
    assert.deepEqual([settings.hour, settings.minute], [19, 0]);
  }
  assert.deepEqual(plain(plan.defaultReminderSettings(5).days), [0, 1, 2, 3, 4]);
});

test('two weeks of reminders fall only on chosen days that are still ahead', () => {
  const planned = plan.plannedReminders(weekdays, wednesday, false).map(stamp);
  assert.deepEqual(plain(planned), ['12/23 19:00', '12/24 19:00', '12/25 19:00', '12/28 19:00', '12/29 19:00',
    '12/30 19:00', '12/31 19:00', '1/1 19:00', '1/4 19:00', '1/5 19:00']);
  assert.equal(plan.REMINDER_WINDOW_DAYS, 14);
  // Every day is the most the phone ever holds, well under iOS's limit of 64.
  assert.equal(plan.plannedReminders({ ...weekdays, days: [0, 1, 2, 3, 4, 5, 6] }, wednesday, false).length, 14);
});

test('today is skipped once its goal is met or its hour has passed', () => {
  assert.equal(stamp(plan.plannedReminders(weekdays, wednesday, true)[0]), '12/24 19:00');
  assert.equal(stamp(plan.plannedReminders(weekdays, new Date(2026, 11, 23, 19, 0), false)[0]), '12/24 19:00');
  assert.equal(plan.plannedReminders({ ...weekdays, on: false }, wednesday, false).length, 0);
});

test('a reminder that is up to an hour late is still today\'s', () => {
  const late = (hour, minute, settings = weekdays, met = false) => plan.lateReminder(settings, new Date(2026, 11, 23, hour, minute), met);
  assert.equal(stamp(late(19, 5)), '12/23 19:00');
  assert.equal(stamp(late(20, 0)), '12/23 19:00');
  assert.equal(late(18, 59), null);
  assert.equal(late(20, 1), null);
  assert.equal(late(19, 5, weekdays, true), null, 'goal met');
  assert.equal(late(19, 5, { ...weekdays, days: [3] }), null, 'not a chosen day');
  assert.equal(late(19, 5, { ...weekdays, on: false }), null);
});

test('a clock change keeps the chosen hour', () => {
  // Two weeks around the spring and autumn changes of any zone the test runs in.
  for (const start of [new Date(2026, 2, 5, 8), new Date(2026, 2, 25, 8), new Date(2026, 9, 24, 8)]) {
    const all = plan.plannedReminders({ ...weekdays, days: [0, 1, 2, 3, 4, 5, 6] }, start, false);
    assert.equal(all.length, 14);
    assert.ok(all.every(moment => moment.getHours() === 19 && moment.getMinutes() === 0));
  }
});

test('days toggle but the last one stays, and the time turns around midnight', () => {
  assert.deepEqual(plain(plan.toggleReminderDay(weekdays, 6).days), [0, 1, 2, 3, 4, 6]);
  assert.deepEqual(plain(plan.toggleReminderDay(weekdays, 0).days), [1, 2, 3, 4]);
  assert.deepEqual(plain(plan.toggleReminderDay({ ...weekdays, days: [2] }, 2).days), [2]);
  const late = plan.shiftReminderTime({ ...weekdays, hour: 23, minute: 30 }, 1);
  assert.deepEqual([late.hour, late.minute], [0, 0]);
  const early = plan.shiftReminderTime(late, -1);
  assert.deepEqual([early.hour, early.minute], [23, 30]);
});

test('each learner has their own settings, a refusal is remembered, and damage reads as never asked', async () => {
  const saved = new Map();
  const reminders = store.createReminderStore({ getItem: async key => saved.get(key) ?? null,
    setItem: async (key, value) => { saved.set(key, value); }, removeItem: async key => { saved.delete(key); } });
  assert.equal(await reminders.load('ana'), null);
  await reminders.save('ana', { ...weekdays, on: false });
  assert.deepEqual(plain(await reminders.load('ana')), { ...weekdays, on: false });
  assert.equal(await reminders.load('luis'), null);
  await reminders.clear('ana');
  assert.equal(await reminders.load('ana'), null);
  for (const broken of ['{', '{}', '{"on":true,"days":[],"hour":19,"minute":0}', '{"on":true,"days":[1],"hour":25,"minute":0}']) {
    saved.set([...'neoglot-reminders-v1:ana'].join(''), broken);
    assert.equal(await reminders.load('ana'), null, broken);
  }
});

test('messages rotate in every help language and never press about a streak', () => {
  for (const lang of uiText.UI_LANGUAGES) {
    const bodies = new Set();
    for (let day = 1; day <= 4; day += 1) {
      const message = plan.reminderMessage(lang, 'pt', 15, new Date(2026, 11, day, 19));
      assert.equal(message.title, '🇧🇷 Português');
      assert.doesNotMatch(message.body, /\{|racha|streak|Serie|série|perd|lose|verlier/i);
      bodies.add(message.body);
    }
    assert.equal(bodies.size, 4, lang);
    assert.ok([...bodies].some(body => body.includes('15')), lang);
  }
});

/** The real wrapper on a stand-in for the phone. */
function phone({ os = 'android', installed = true, granted = true, Clock = Date } = {}) {
  const calls = { channels: [], deleted: [], asked: 0, waiting: [], log: [], handler: null };
  const Notifications = {
    AndroidImportance: { DEFAULT: 3, HIGH: 4 }, SchedulableTriggerInputTypes: { DATE: 'date' },
    setNotificationChannelAsync: async (id, channel) => { calls.channels.push(id); calls.log.push('channel'); calls.name = channel.name; calls.importance = channel.importance; },
    deleteNotificationChannelAsync: async id => { calls.deleted.push(id); },
    setNotificationHandler: handler => { calls.handler = handler; },
    getPermissionsAsync: async () => ({ granted }),
    requestPermissionsAsync: async () => { calls.asked += 1; calls.log.push('ask'); return { granted }; },
    cancelAllScheduledNotificationsAsync: async () => { calls.waiting = []; },
    getAllScheduledNotificationsAsync: async () => [...calls.waiting],
    cancelScheduledNotificationAsync: async id => { calls.waiting = calls.waiting.filter(request => request.identifier !== id); },
    scheduleNotificationAsync: async request => { await null; calls.waiting = [...calls.waiting.filter(item => item.identifier !== request.identifier), request]; },
  };
  const api = load('src/reminders/reminders.ts', {
    '@react-native-async-storage/async-storage': { __esModule: true, default: {} },
    expo: { requireOptionalNativeModule: name => { assert.equal(name, 'ExpoNotificationScheduler'); return installed ? {} : null; } },
    'react-native': { Platform: { OS: os } }, '../uiText': uiText, './reminderPlan': plan, './reminderStore': store,
    ...(installed ? { 'expo-notifications': Notifications } : {}),
  }, Clock);
  return { api, calls };
}
const german = { target: 'de', help: 'en', dailyMinutes: 10, daysPerWeek: 5, startedAt: '' };
const daily = { ...weekdays, days: [0, 1, 2, 3, 4, 5, 6], hour: 23, minute: 59 };

test('a build without the module offers nothing and never fails', async () => {
  const { api } = phone({ installed: false });
  assert.equal(api.remindersAvailable(), false);
  assert.equal(await api.askReminderPermission('es'), false);
  assert.equal(await api.reminderPermission(), false);
  await api.scheduleReminders(daily, german, false);
  await api.cancelReminders();
  assert.equal(await api.nextReminder(), null);
});

test('Android gets its channel before the permission question', async () => {
  const { api, calls } = phone();
  assert.equal(await api.askReminderPermission('en'), true);
  assert.deepEqual(calls.log, ['channel', 'ask']);
  assert.equal(calls.name, 'Practice reminders');
  // Only a high-importance channel pops up, and an old quiet one can never be raised.
  assert.equal(calls.importance, 4);
  assert.deepEqual([calls.channels, calls.deleted], [['practice-reminders-popup'], ['practice-reminders']]);
  const ios = phone({ os: 'ios' });
  await ios.api.askReminderPermission('en');
  assert.deepEqual(ios.calls.log, ['ask']);
});

test('a reminder shows with sound while the app is open, like any other notification', async () => {
  const { calls } = phone();
  assert.deepEqual(plain(await calls.handler.handleNotification({})),
    { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false });
});

test('opening the app keeps a reminder that is only late, and names the next one', async () => {
  let now = new Date(2026, 11, 23, 18, 0).getTime();
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  const { api, calls } = phone({ Clock });
  const days = () => calls.waiting.map(request => stamp(request.trigger.date)).sort();
  await api.scheduleReminders(weekdays, german, false);
  assert.equal(stamp(await api.nextReminder()), '12/23 19:00');
  now = new Date(2026, 11, 23, 19, 5).getTime();
  await api.scheduleReminders(weekdays, german, false);
  assert.equal(days().filter(day => day === '12/23 19:00').length, 1);
  assert.equal(stamp(await api.nextReminder()), '12/24 19:00');
  // A new time, a met goal or a long wait drops it.
  await api.scheduleReminders(weekdays, german, true);
  assert.ok(!days().includes('12/23 19:00'));
  // One that was already delivered is not brought back.
  await api.scheduleReminders(weekdays, german, false);
  assert.ok(!days().includes('12/23 19:00'));
});

test('a new schedule replaces the old one, and a quick series leaves only the last', async () => {
  const { api, calls } = phone();
  await api.scheduleReminders(daily, german, false);
  const first = calls.waiting.length;
  assert.ok(first >= 13);
  assert.equal(calls.waiting[0].trigger.channelId, 'practice-reminders-popup');
  void api.scheduleReminders(daily, german, false);
  void api.scheduleReminders({ ...daily, days: [0] }, german, false);
  await api.scheduleReminders({ ...daily, days: [5, 6] }, { ...german, target: 'fr' }, false);
  assert.ok(calls.waiting.length <= 4 && calls.waiting.length >= 3);
  assert.ok(calls.waiting.every(request => request.content.title.includes('Français')
    && [0, 6].includes(request.trigger.date.getDay())));
  assert.equal(calls.asked, 0, 'scheduling never opens the permission question');
});

test('signing out during a schedule leaves nothing waiting, and a refused permission schedules nothing', async () => {
  const { api, calls } = phone();
  void api.scheduleReminders(daily, german, false);
  await null; await null; await null;
  await api.cancelReminders();
  assert.equal(calls.waiting.length, 0);
  const refused = phone({ granted: false });
  await refused.api.scheduleReminders(daily, german, false);
  assert.equal(refused.calls.waiting.length, 0);
});

test('the app offers once at home, reschedules when it should, and stops on sign-out and deletion', () => {
  const hook = read('src/hooks/usePracticeReminders.ts');
  assert.match(hook, /offered: loaded && !settings && finishedLesson && atHome/);
  assert.match(hook, /if \(state === 'active'\) void refresh\(\)/);
  assert.match(hook, /\[userId, loaded, settings, target, help, dailyMinutes, daysPerWeek\]/);
  assert.match(hook, /if \(turningOn\) void askReminderPermission\(help\)\.then/);
  const app = read('App.tsx');
  assert.match(app, /onDeleted=\{\(\) => \{\s*practiceReminders\.stop\(true\);/);
  assert.match(app, /const leaveAccount = \(\) => \{\s*practiceReminders\.stop\(\);[^]*?onSignOut=\{leaveAccount\}/);
  assert.match(app, /onGoalReached=\{practiceReminders\.goalReached\}/);
  assert.match(app, /practiceReminders\.offered && practiceReminders\.reminders \? \([\s\S]*?<ReminderOffer/);
  assert.match(read('src/screens/ProfileScreen.tsx'), /reminders \? <ReminderSettingsCard lang=\{lang\} reminders=\{reminders\} \/> : null/);
});

test('the native build carries local notifications only', async () => {
  const app = JSON.parse(read('app.json')).expo;
  const [, options] = app.plugins.find(plugin => Array.isArray(plugin) && plugin[0] === 'expo-notifications');
  // The real plugins, run as the iOS build runs them: Apple's push entitlement is
  // added by expo-notifications and must be gone at the end.
  const { withPlugins } = require('expo/config-plugins');
  const entitlements = async plugins => {
    const config = withPlugins({ name: 'Neoglot', slug: 'spanglish', ios: {}, _internal: { projectRoot: mobileRoot } }, plugins);
    return (await config.mods.ios.entitlements({ ...config, modRequest: { projectRoot: mobileRoot, platform: 'ios' }, modResults: {} })).modResults;
  };
  const configured = require('../app.config.js')({ config: app }).plugins;
  const own = path.join(mobileRoot, 'plugins/withLocalNotificationsOnly.js');
  assert.ok(configured.indexOf('./plugins/withLocalNotificationsOnly')
    < configured.findIndex(plugin => Array.isArray(plugin) && plugin[0] === 'expo-notifications'));
  const { default: vendor } = require('expo-notifications/app.plugin.js');
  assert.ok((await entitlements([[vendor, {}]]))['aps-environment'], 'without our plugin the entitlement is there');
  assert.equal((await entitlements([require(own), [vendor, {}]]))['aps-environment'], undefined);
  assert.ok(fs.existsSync(path.join(mobileRoot, options.icon)));
  // A phone must have the module before an update can use it, so the version moved past 1.9.0.
  assert.notEqual(app.version, '1.9.0');
  assert.ok(!app.android.permissions.some(permission => /EXACT_ALARM/.test(permission)));
});
