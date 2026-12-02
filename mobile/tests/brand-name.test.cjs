// The app is called Neoglot (user decision 2026-11-29). Learner-facing text must
// not say SpanGlish again; technical identifiers keep the old name on purpose.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const app = JSON.parse(read('mobile/app.json')).expo;
assert.equal(app.name, 'Neoglot');
assert.match(app.ios.infoPlist.NSMicrophoneUsageDescription, /^Neoglot /);
// Identifiers stay, so installs, progress and the store listing carry over.
assert.equal(app.slug, 'spanglish');
assert.equal(app.scheme, 'spanglish');
assert.equal(app.android.package, 'com.gorre.spanglish');
assert.equal(app.ios.bundleIdentifier, 'com.gorre.spanglish');

// Allowed leftovers: log tags, the native speech module, web component names and
// the internal QA Sentry test.
const allowed = /\[SpanGlish\]|SpanGlishSpeech|SpanGlishLogo|SpanGlish QA diagnostic test/g;

function sourceFiles(directory, extensions) {
  return fs.readdirSync(path.join(root, directory), { withFileTypes: true }).flatMap((entry) => {
    const file = `${directory}/${entry.name}`;
    if (entry.isDirectory()) return entry.name === 'generated' || entry.name === 'node_modules' ? [] : sourceFiles(file, extensions);
    return extensions.some((extension) => entry.name.endsWith(extension)) ? [file] : [];
  });
}

const learnerFacing = [
  'mobile/App.tsx',
  ...sourceFiles('mobile/src', ['.ts', '.tsx']),
  ...sourceFiles('frontend/components', ['.js', '.css']),
  ...sourceFiles('frontend/app', ['.js', '.css']),
  'frontend/public/neoglot-logo.svg',
  'backend/app/legal.py',
  'backend/app/conversation_web.html',
  'backend/app/lesson_practice.py',
  'backend/app/lesson_tutor.py',
];
for (const file of learnerFacing) {
  assert.doesNotMatch(read(file).replace(allowed, ''), /SpanGlish/, `${file} still says SpanGlish`);
}

for (const logo of ['mobile/assets/neoglot-header-logo.png', 'mobile/assets/neoglot-logo-trimmed.png', 'frontend/public/neoglot-logo.svg']) {
  assert.ok(fs.existsSync(path.join(root, logo)), `${logo} is missing`);
}
assert.doesNotMatch(read('mobile/src/screens/LessonScreen.tsx'), /spanglish-header-logo/);

console.log('brand name: learner-facing text says Neoglot');
