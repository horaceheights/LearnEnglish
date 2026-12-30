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
    getExpoPushTokenAsync: async ({ projectId }) => { calls.project = projectId; return { data: 'ExponentPushToken[phone]' }; },
    scheduleNotificationAsync: async request => { await null; calls.waiting = [...calls.waiting.filter(item => item.identifier !== request.identifier), request]; },
  };
  const api = load('src/reminders/reminders.ts', {
    '@react-native-async-storage/async-storage': { __esModule: true, default: {} },
    expo: { requireOptionalNativeModule: name => { assert.equal(name, 'ExpoNotificationScheduler'); return installed ? {} : null; } },
    'expo-constants': { __esModule: true, default: { expoConfig: { extra: { eas: { projectId: 'neoglot' } } } } },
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
  assert.equal(await api.pushToken(), null);
  await api.prepareReminderChannel('es');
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

/** The phone's place on the server, with a stand-in for storage and network. */
function registration({ token = 'ExponentPushToken[phone]' } = {}) {
  const saved = new Map();
  const calls = { registered: [], removed: [], answer: { sending: true, next: 1000 }, offline: false, token };
  const { createServerReminders } = load('src/reminders/serverReminders.ts');
  const make = () => createServerReminders(
    { getItem: async key => saved.get(key) ?? null, setItem: async (key, value) => { saved.set(key, value); }, removeItem: async key => { saved.delete(key); } },
    {
      register: async request => { await null; if (calls.offline) throw new Error('offline'); calls.registered.push(request); return calls.answer; },
      remove: async value => { await null; if (calls.offline) throw new Error('offline'); calls.removed.push(value); },
    }, async () => calls.token);
  return { make, calls, saved };
}
const schedule = { platform: 'android', timezone: 'America/Mexico_City', days: [0], hour: 19, minute: 0, target: 'en', help: 'es' };

test('the server says who reminds, and losing the connection does not change it', async () => {
  const { make, calls } = registration();
  const phoneNow = make();
  calls.offline = true;
  assert.equal((await phoneNow.register(schedule)).active, false, 'never registered: the phone reminds');
  calls.offline = false;
  const first = await phoneNow.register(schedule);
  assert.equal(first.active, true);
  assert.equal(first.next.getTime(), 1000000);
  assert.deepEqual(plain(calls.registered[0]), { ...schedule, token: 'ExponentPushToken[phone]' });
  calls.offline = true;
  calls.token = null;
  // Another start of the app, without internet: the server still reminds.
  assert.deepEqual(plain(await make().register(schedule)), { active: true, next: null });
  assert.equal(await make().active(), true);
  calls.offline = false;
  calls.answer = { sending: false, next: null };
  assert.equal((await make().register(schedule)).active, false, 'switched off on the server: the phone reminds again');
  assert.equal(calls.registered.at(-1).token, 'ExponentPushToken[phone]', 'the known token is used when a new one is not available');
  assert.equal((await registration({ token: null }).make().register(schedule)).active, false);
});

test('turning off or signing out removes the phone, later if there is no internet', async () => {
  const { make, calls, saved } = registration();
  const phoneNow = make();
  await phoneNow.remove();
  assert.equal(calls.removed.length, 0, 'nothing to remove');
  // Signing out while the registration is still on its way.
  void phoneNow.register(schedule);
  await phoneNow.remove();
  assert.deepEqual([calls.registered.length, calls.removed.length, saved.size], [1, 1, 0]);

  await phoneNow.register(schedule);
  calls.offline = true;
  await phoneNow.remove();
  await make().retryRemoval();
  assert.equal(calls.removed.length, 1);
  calls.offline = false;
  await make().retryRemoval();
  assert.deepEqual([calls.removed.length, saved.size], [2, 0]);

  // Wanted again before the removal got through.
  await phoneNow.register(schedule);
  calls.offline = true;
  await phoneNow.remove();
  await phoneNow.register(schedule);
  calls.offline = false;
  await make().retryRemoval();
  assert.equal(calls.removed.length, 2);
  assert.equal(await make().active(), true);
});

test('the profile shows the next reminder even when the server answer is missing or behind', () => {
  const next = (answered, met = false, now = wednesday) => stamp(plan.serverNext(weekdays, answered, now, met));
  const today = new Date(2026, 11, 23, 19, 0);
  assert.equal(next(today), '12/23 19:00');
  assert.equal(next(null), '12/23 19:00');
  assert.equal(next(today, true), '12/24 19:00', 'goal met a moment before the server knew');
  assert.equal(next(today, false, new Date(2026, 11, 23, 19, 5)), '12/24 19:00');
  assert.equal(next(new Date(2026, 11, 24, 19, 0), true), '12/24 19:00');
});

/** The real hook, run by hand, with the phone and the server as lists of what happened. */
function hookRun({ settings = weekdays, allowed = true, active = false, answer }) {
  const log = [];
  const states = [];
  let index = 0;
  const effects = [];
  const react = {
    useState: initial => { const at = index++; if (!(at in states)) states[at] = initial; return [states[at], value => { states[at] = value; }]; },
    useRef: initial => { const at = index++; states[at] ||= { current: initial }; return states[at]; },
    useCallback: work => work, useEffect: work => { effects.push(work); },
  };
  const { usePracticeReminders } = load('src/hooks/usePracticeReminders.ts', {
    react, 'react-native': { AppState: { addEventListener: () => ({ remove() {} }) }, Platform: { OS: 'android' } },
    '../accountSync': { practiceDays: { load: async () => [] } }, '../accountSession': { progressScope: id => id },
    '../localLessonResults': { lessonResults: { list: async () => [] } },
    '../practiceTime': { localDay: () => '2026-12-23', practiceWeek: () => ({ goalMet: false }) },
    '../reminders/reminderPlan': plan,
    '../reminders/phoneRegistration': { serverReminders: {
      active: async () => active, remove: async () => { log.push('server off'); },
      register: async request => { log.push('ask server'); hookRun.request = request; return answer; },
    } },
    '../reminders/reminders': {
      remindersAvailable: () => true, reminderStore: { load: async () => settings }, reminderPermission: async () => allowed,
      nextReminder: async () => null, prepareReminderChannel: async () => { log.push('channel'); },
      scheduleReminders: async wanted => { log.push(wanted?.on ? 'alarms on' : 'alarms off'); }, cancelReminders: async () => { log.push('alarms off'); },
    },
  });
  const settle = async () => { for (let turn = 0; turn < 60; turn += 1) await null; };
  const draw = () => { index = 0; effects.length = 0; return usePracticeReminders('ana', german, true); };
  return { log, draw, async open() { draw(); effects[0](); await settle(); draw(); effects[1](); await settle(); return draw(); }, settle };
}

test('the phone and the server never both remind', async () => {
  const on = { active: true, next: null };
  const off = { active: false, next: null };
  // First registration: alarms cover the wait, then make room.
  let run = hookRun({ answer: on });
  const shown = await run.open();
  assert.deepEqual(run.log, ['alarms on', 'channel', 'ask server', 'alarms off']);
  assert.ok(shown.reminders.next instanceof Date || typeof shown.reminders.next?.getTime === 'function');
  assert.deepEqual(Object.keys(hookRun.request).sort(), ['days', 'help', 'hour', 'minute', 'platform', 'target', 'timezone']);
  // Already registered: no alarm is set, not even for a moment.
  run = hookRun({ active: true, answer: on });
  await run.open();
  assert.deepEqual(run.log, ['channel', 'ask server', 'alarms off']);
  // Switched off on the server, or never reached.
  for (const active of [true, false]) {
    run = hookRun({ active, answer: off });
    await run.open();
    assert.equal(run.log.at(-1), 'alarms on');
  }
  // Turned off, or refused in the phone's settings.
  for (const options of [{ settings: { ...weekdays, on: false } }, { allowed: false }]) {
    run = hookRun({ ...options, active: true, answer: on });
    await run.open();
    assert.equal(run.log[0], 'server off');
    assert.ok(!run.log.includes('ask server'));
  }
  // Signing out.
  run = hookRun({ active: true, answer: on });
  await run.open();
  run.log.length = 0;
  run.draw().stop();
  assert.deepEqual(run.log, ['alarms off', 'server off']);
});

test('a signed-out phone keeps trying to stop, and the message channel exists first', () => {
  const app = read('App.tsx');
  assert.match(app, /export default function App\(\) \{[\s\S]*?serverReminders\.retryRemoval\(\)[\s\S]*?state === 'active'\) void serverReminders\.retryRemoval\(\)/);
  const api = read('src/api.ts');
  assert.match(api, /'\/api\/account\/reminder', \{ method: 'PUT'/);
  assert.match(api, /'\/api\/reminders\/remove', \{ method: 'POST'/);
});

test('the native build can receive messages from the server', async () => {
  const app = JSON.parse(read('app.json')).expo;
  const [vendorName, options] = app.plugins.find(plugin => Array.isArray(plugin) && plugin[0] === 'expo-notifications');
  assert.equal(vendorName, 'expo-notifications');
  // The real plugin, run as the iOS build runs it: Apple's push entitlement must be there.
  const { withPlugins } = require('expo/config-plugins');
  const { default: vendor } = require('expo-notifications/app.plugin.js');
  const config = withPlugins({ name: 'Neoglot', slug: 'spanglish', ios: {}, _internal: { projectRoot: mobileRoot } }, [[vendor, options]]);
  const { modResults } = await config.mods.ios.entitlements({ ...config, modRequest: { projectRoot: mobileRoot, platform: 'ios' }, modResults: {} });
  assert.ok(modResults['aps-environment']);
  assert.ok(!JSON.stringify(require('../app.config.js')({ config: app }).plugins).includes('withLocalNotificationsOnly'));
  assert.ok(fs.existsSync(path.join(mobileRoot, options.icon)));

  // Google's file must know each Android app that uses it, or the build fails.
  const google = JSON.parse(read('google-services.json'));
  const known = google.client.map(client => client.client_info.android_client_info.package_name);
  assert.ok(!/private_key|service_account/.test(read('google-services.json')), 'the secret key never belongs here');
  const before = process.env.APP_VARIANT;
  try {
    for (const [variant, expected] of [['production', './google-services.json'], ['preview', './google-services.json'], ['development', undefined]]) {
      process.env.APP_VARIANT = variant;
      const { android } = require('../app.config.js')({ config: app });
      assert.equal(android.googleServicesFile, expected, variant);
      if (expected) assert.ok(known.includes(android.package), android.package);
    }
  } finally { if (before === undefined) delete process.env.APP_VARIANT; else process.env.APP_VARIANT = before; }

  // A build must carry Google's file before an update can use it, so the version moved past 1.10.0.
  assert.ok(!['1.9.0', '1.10.0'].includes(app.version));
  assert.ok(!app.android.permissions.some(permission => /EXACT_ALARM/.test(permission)));
});
