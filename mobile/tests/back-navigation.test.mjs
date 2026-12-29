// Every screen has a visible way back, and the phone's own back does the same
// (user request 2026-12-29): docs/product/project-guardrails.md, "Going back".
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { element as e, lessonHarness } from './native-lesson-harness.mjs';

const ts = createRequire(import.meta.url)('typescript');
const mobile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => fs.readFileSync(path.join(mobile, file), 'utf8');
const sources = directory => fs.readdirSync(path.join(mobile, directory), { withFileTypes: true })
  .flatMap(entry => entry.isDirectory() ? sources(`${directory}/${entry.name}`) : /\.tsx?$/.test(entry.name) ? [`${directory}/${entry.name}`] : []);

// A tiny React: each `mount` is one component with its own refs and effects.
function navigation(os) {
  let hooks, index, pan = null, androidBack = null;
  const react = {
    useRef: value => (hooks[index++] ??= { current: value }),
    useMemo: fn => (hooks[index++] ??= { value: fn() }).value,
    useEffect: (fn, deps) => {
      const slot = hooks[index] ??= {}; index++;
      if (slot.deps && slot.deps.every((dep, i) => dep === deps[i])) return;
      slot.cleanup?.(); slot.deps = deps; slot.cleanup = fn();
    },
  };
  const native = {
    BackHandler: { addEventListener: (_name, handler) => { androidBack = handler; return { remove() {} }; } },
    PanResponder: { create: handlers => { pan = handlers; return { panHandlers: {} }; } },
    Platform: { OS: os }, View: 'View',
  };
  const api = {};
  const compiled = ts.transpileModule(read('src/backNavigation.tsx'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 } }).outputText;
  vm.runInNewContext(compiled, { exports: api, require: id => id === 'react' ? react : id === 'react-native' ? native : { jsx: e, jsxs: e } });
  const mount = render => {
    const own = [];
    const draw = (...args) => { hooks = own; index = 0; return render(...args); };
    draw.unmount = () => own.forEach(slot => slot.cleanup?.());
    return draw;
  };
  mount(() => api.BackNavigation({ children: null }))();
  return { api, mount, back: () => androidBack(), pan: () => pan };
}

test('back runs the newest screen, survives re-renders underneath, and falls through when nothing is registered', () => {
  const nav = navigation('android');
  assert.equal(nav.back(), false, 'Android closes the app when no screen has a back action');
  assert.equal(nav.pan(), null, 'Android keeps its own gesture');
  const seen = [];
  const screen = nav.mount(action => nav.api.useBackAction(action));
  const top = nav.mount(action => nav.api.useBackAction(action));
  screen(() => seen.push('screen'));
  top(() => seen.push('top'));
  screen(() => seen.push('screen again'));
  assert.equal(nav.back(), true);
  top(null);
  nav.back();
  top(() => seen.push('top again'));
  nav.back();
  top.unmount();
  nav.back();
  screen.unmount();
  assert.equal(nav.back(), false);
  assert.deepEqual(seen, ['top', 'screen again', 'top again', 'screen again']);
});

test('iPhone goes back on a swipe from the left edge, and on nothing else', () => {
  const nav = navigation('ios');
  const claims = gesture => nav.pan().onMoveShouldSetPanResponderCapture(null, gesture);
  const fromEdge = { dx: 20, dy: 3, moveX: 30 };
  assert.equal(claims(fromEdge), false, 'a screen without a back action ignores the swipe');
  let count = 0;
  nav.mount(() => nav.api.useBackAction(() => { count += 1; }))();
  assert.equal(claims(fromEdge), true);
  assert.equal(claims({ dx: 20, dy: 3, moveX: 160 }), false, 'a drag that starts inside the page');
  assert.equal(claims({ dx: 20, dy: 40, moveX: 30 }), false, 'a scroll');
  assert.equal(claims({ dx: -20, dy: 0, moveX: 0 }), false, 'a swipe to the left');
  nav.pan().onPanResponderRelease(null, { dx: 10, vx: 0 });
  assert.equal(count, 0, 'a swipe let go early stays on the screen');
  nav.pan().onPanResponderRelease(null, { dx: 90, vx: 0 });
  assert.equal(count, 1);
});

for (const viewport of [{ width: 390, height: 844, fontScale: 1 }, { width: 320, height: 568, fontScale: 1.3 }, { width: 740, height: 360, fontScale: 1 }]) {
  test(`the language menu shows its back arrow at once: ${JSON.stringify(viewport)}`, () => {
    const h = lessonHarness(viewport, { uiLanguage: 'en' });
    const { LanguageMenuScreen } = h.load('screens/LanguageMenuScreen.tsx');
    const languages = ['en', 'de', 'es', 'fr', 'it', 'pt'].map(target => ({ target, help: 'en', dailyMinutes: 10, daysPerWeek: 5 }));
    let backs = 0;
    const records = h.render(() => e(LanguageMenuScreen, { current: 'de', lang: 'en', languages, onAddLanguage() {}, onChoose() {}, onBack: () => { backs += 1; } }),
      viewport.width, viewport.height);
    const arrow = records.find(r => r.props.accessibilityLabel === 'Back');
    assert.ok(arrow, 'back arrow');
    assert.ok(arrow.box.width >= 44 && arrow.box.height >= 44, 'touch target');
    assert.ok(arrow.box.top >= 0 && arrow.box.top + arrow.box.height <= viewport.height, 'on screen without scrolling');
    arrow.props.onPress();
    assert.equal(backs, 1);
  });
}

test('every screen registers its back action through the one shared place', () => {
  const files = ['App.tsx', ...sources('src')];
  for (const file of files.filter(name => name !== 'src/backNavigation.tsx')) {
    const source = read(file);
    assert.doesNotMatch(source, /hardwareBackPress/, `${file} listens to Android back by itself; use useBackAction`);
    for (const modal of source.match(/<Modal\b[^]*?>\s*\n/g) || []) {
      assert.match(modal, /onRequestClose=/, `${file} opens a Modal that Android back cannot close`);
    }
  }
  const app = read('App.tsx');
  assert.match(app, /<BackNavigation style=\{styles\.appFrame\}>/);
  // Each screen App.tsx can show, plus the surfaces that take over a lesson. A new screen joins this check by itself.
  const screens = [...new Set([...app.matchAll(/<(\w+Screen)\b/g)].map(match => match[1]))].filter(name => name !== 'LaunchScreen');
  assert.ok(screens.length >= 6);
  for (const file of [...screens.map(name => `src/screens/${name}.tsx`), 'src/components/LessonContentGate.tsx',
    'src/components/DictationOffer.tsx', 'src/components/DictationSession.tsx', 'src/components/GuidedDictationCamera.tsx']) {
    assert.match(read(file), /useBackAction\(/, `${file} must say what back does`);
  }
  assert.match(app, /onBack=\{\(\) => setScreen\(\{ name: 'course' \}\)\}/);
});

test('a finished lesson never asks whether to leave it, and the header arrow matches the phone', () => {
  const lesson = read('src/screens/LessonScreen.tsx');
  assert.match(lesson, /useBackAction\(leaveOrStepBack\)/);
  assert.match(lesson, /else if \(isComplete\) \{[^]*?leaveResult\(onExit\);\s*\} else confirmLessonExit\('previous'\);/);
  assert.equal((lesson.match(/onBack=\{leaveOrStepBack\}/g) || []).length, 3);
  assert.equal((lesson.match(/onPress=\{leaveOrStepBack\}/g) || []).length, 2);
});
