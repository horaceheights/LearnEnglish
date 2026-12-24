// User report 2026-12-23: right after signing in, the app showed the failure screen with
// "Reintentar" for a couple of seconds and then opened by itself. The account was still
// loading. These tests run the real AccountGate and record every screen it paints.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const ts = require('typescript');

const gatePath = path.join(__dirname, '../src/components/AccountGate.tsx');
const code = ts.transpileModule(fs.readFileSync(gatePath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
}).outputText;

const deferred = () => {
  const result = {};
  result.promise = new Promise((resolve, reject) => { result.resolve = resolve; result.reject = reject; });
  return result;
};
const settle = () => new Promise(resolve => setImmediate(resolve));
const SNAPSHOT = { user: { id: 'learner-1', display_name: 'Ana', profile: {} }, profileVersion: 1, qaAccess: false };

function mountGate({ cached = null, acceptSnapshot = async () => {} } = {}) {
  const cells = [];
  const screens = [];
  const snapshotRequests = [];
  const hostedAuthRequests = [];
  let auth = { isLoaded: true, isSignedIn: false, userId: null };
  let cursor = 0, rendering = false, dirty = false, tree = null;

  const cell = create => { const index = cursor++; if (!cells[index]) cells[index] = create(); return cells[index]; };
  const changed = (before, after) => !before || !after || before.some((value, index) => !Object.is(value, after[index]));
  const react = {
    useState: initial => {
      const slot = cell(() => ({ value: initial }));
      return [slot.value, next => {
        const value = typeof next === 'function' ? next(slot.value) : next;
        if (Object.is(value, slot.value)) return;
        slot.value = value; dirty = true; if (!rendering) render();
      }];
    },
    useRef: value => cell(() => ({ current: value })),
    useCallback: (callback, deps) => {
      const slot = cell(() => ({}));
      if (changed(slot.deps, deps)) { slot.value = callback; slot.deps = deps; }
      return slot.value;
    },
    useEffect: (effect, deps) => {
      const slot = cell(() => ({ isEffect: true }));
      if (changed(slot.deps, deps)) { slot.pending = effect; slot.deps = deps; }
    },
  };
  const jsx = (type, props) => ({ type, props });
  const modules = {
    react,
    'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'Fragment' },
    'react-native': { AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) }, Pressable: 'Pressable', View: 'View', StyleSheet: { create: styles => styles } },
    '@clerk/expo': { ClerkProvider: 'ClerkProvider', useAuth: () => ({ ...auth, getToken: async () => 'token', signOut: async () => {} }) },
    '@clerk/expo/token-cache': {}, '@clerk/expo/resource-cache': {},
    '@clerk/expo/hosted-auth': { useHostedAuth: () => ({ startHostedAuth: () => { const request = deferred(); hostedAuthRequests.push(request); return request.promise; } }) },
    '@react-native-async-storage/async-storage': { __esModule: true, default: { getItem: async key => key.startsWith('spanglish-account-v1:') ? cached : null, setItem: async () => {} } },
    '../nativeAuthRedirect': { getNativeAuthRedirectUrl: () => 'spanglish://auth-callback' },
    './LaunchScreen': { LaunchScreen: 'LaunchScreen', useLaunchHold: () => false },
    './WelcomeScreen': { WelcomeScreen: 'WelcomeScreen' },
    './LegacyProgressImportDialog': { LegacyProgressImportDialog: 'LegacyProgressImportDialog' },
    '../api': { getAccountSnapshot: () => { const request = deferred(); snapshotRequests.push(request); return request.promise; }, getLessons: async () => [] },
    '../accountSession': { getAccountSession: () => null, setAccountSession() {}, setAccessTokenProvider() {}, progressScope: id => id },
    '../accountSync': { acceptAccountSnapshot: acceptSnapshot, accountCheckpoints: {}, synchronizeAccount: async () => {}, subscribeAccountSync: () => () => {} },
    '../hooks/useConnectivity': { useConnectivity: () => false },
    '../legacyAccountImport': {}, '../localLessonResults': {},
    '../profile': { loadLocalProfile: async () => null, DEFAULT_PROFILE: {} },
    '../learnerLanguages': { deviceHelpLanguage: () => 'es' },
    '../theme': { colors: { status: {}, surface: {} }, spacing: {}, minTouchTarget: 48 },
    '../ui': { AppText: 'AppText' },
    '../uiText': { ui: (_, text) => text },
  };
  const exports = {};
  vm.runInNewContext(code, {
    exports, Error, setInterval: () => 0, clearInterval() {}, process: { env: { EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test' } },
    require: name => { if (!(name in modules)) throw new Error(`Unexpected dependency: ${name}`); return modules[name]; },
  }, { filename: gatePath });
  const gate = exports.AccountGate({ children: () => 'course' }).props.children;

  function render() {
    rendering = true;
    do {
      dirty = false; cursor = 0;
      tree = gate.type(gate.props);
      screens.push(tree.type === 'WelcomeScreen' ? (tree.props.restoreFailed ? 'retry' : 'welcome') : tree.type === 'LaunchScreen' ? 'loading' : 'course');
      for (const slot of cells) if (slot.isEffect && slot.pending) {
        const effect = slot.pending; slot.pending = null;
        slot.cleanup?.(); slot.cleanup = effect();
      }
    } while (dirty);
    rendering = false;
  }
  render();
  return {
    screens, snapshotRequests, hostedAuthRequests,
    props: () => tree.props,
    screen: () => screens.at(-1),
    signedIn: () => { auth = { isLoaded: true, isSignedIn: true, userId: 'user_1' }; render(); },
  };
}

test('a successful sign-in loads the account without ever showing the retry screen', async () => {
  const app = mountGate();
  assert.equal(app.screen(), 'welcome');
  app.props().onSecondary();
  assert.equal(app.screen(), 'loading');
  // Clerk activates the session first and only then finishes startHostedAuth.
  app.signedIn();
  app.hostedAuthRequests[0].resolve({ createdSessionId: 'sess_1' });
  await settle();
  assert.equal(app.screen(), 'loading', 'the account is still loading, nothing has failed');
  app.snapshotRequests[0].resolve(SNAPSHOT);
  await settle();
  assert.equal(app.screen(), 'course');
  assert.ok(!app.screens.includes('retry'), app.screens.join(' > '));
});

test('a returning signed-in learner goes from loading to the course', async () => {
  const app = mountGate();
  app.signedIn();
  app.snapshotRequests[0].resolve(SNAPSHOT);
  await settle();
  assert.equal(app.screen(), 'course');
  assert.ok(!app.screens.includes('retry'), app.screens.join(' > '));
});

test('an account that really fails to load still offers a working retry', async () => {
  const app = mountGate();
  app.signedIn();
  app.snapshotRequests[0].reject(new Error('Sin conexión'));
  await settle();
  assert.equal(app.screen(), 'retry');
  assert.equal(app.props().error, 'Sin conexión');
  app.props().onPrimary();
  assert.equal(app.screen(), 'loading');
  app.snapshotRequests[1].resolve(SNAPSHOT);
  await settle();
  assert.equal(app.screen(), 'course');
});

test('unusable saved data after a failed load ends on retry, not on endless loading', async () => {
  const app = mountGate({ cached: JSON.stringify(SNAPSHOT), acceptSnapshot: async () => { throw new Error('storage'); } });
  app.signedIn();
  app.snapshotRequests[0].reject(new Error('Sin conexión'));
  await settle();
  assert.equal(app.screen(), 'retry');
});

test('closing or failing the sign-in page returns to the welcome screen', async () => {
  const app = mountGate();
  app.props().onSecondary();
  app.hostedAuthRequests[0].resolve({ createdSessionId: null });
  await settle();
  assert.equal(app.screen(), 'welcome');
  app.props().onSecondary();
  app.hostedAuthRequests[1].reject(new Error('browser'));
  await settle();
  assert.equal(app.screen(), 'welcome');
  assert.match(app.props().error, /No pudimos abrir el acceso/);
});
