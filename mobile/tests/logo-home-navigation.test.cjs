const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function source(relativePath) {
  return fs.readFileSync(path.resolve(__dirname, relativePath), 'utf8');
}

const appSource = source('../App.tsx');
const courseSource = source('../src/screens/CourseScreen.tsx');
const lessonSource = source('../src/screens/LessonScreen.tsx');
const accountSource = source('../src/components/AccountGate.tsx');
const profileSource = source('../src/screens/ProfileScreen.tsx');
const brandHeaderSource = source('../src/components/BrandHeader.tsx');
const webSource = source('../../frontend/components/LessonPlayer.js');
const webSceneSource = source('../../frontend/app/test-scenes/page.js');
const guardrailSource = source('../../docs/product/project-guardrails.md');

assert.match(appSource, /<AccountGate>/);
assert.match(appSource, /<LessonScreen[\s\S]*?onHome=\{\(\) => setScreen\(\{ name: 'course' \}\)\}/);
assert.match(appSource, /<CourseScreen[\s\S]*?onHome=\{\(\) => setScreen\(\{ name: 'course' \}\)\}/);
// Signed out, the logo sits on the welcome screen (2026-12-05) and is the same home control.
assert.match(accountSource, /<WelcomeScreen[\s\S]*?onLogoPress=/);
assert.match(source('../src/components/WelcomeScreen.tsx'), /accessibilityLabel=\{ui\(lang, 'Ir a Inicio'\)\} accessibilityRole="button" onPress=\{onLogoPress\}/);
assert.match(profileSource, /<BrandHeader[\s\S]*?onLogoPress=\{onCancel\}/);
// The profile names the logo button in the help language (2026-12-14).
assert.match(brandHeaderSource, /accessibilityLabel=\{logoLabel\}/);
assert.match(profileSource, /logoLabel=\{ui\(lang, 'Ir a Inicio'\)\}/);
assert.match(courseSource, /accessibilityLabel=\{ui\(lang, 'Ir a Inicio'\)\}[\s\S]*?onPress=\{onHome\}[\s\S]*?neoglot-logo-trimmed/);

assert.match(lessonSource, /accessibilityLabel=\{ui\(lang, 'Salir de la lección e ir a Inicio'\)\}/);
assert.match(lessonSource, /'¿Salir de la lección\?'/);
assert.match(lessonSource, /'¿Quieres salir de la lección y volver a Inicio\?'/);
assert.ok(
  (lessonSource.match(/confirmLessonExit\('home'\)/g) || []).length >= 2,
  'Mobile lesson logos in portrait and landscape must request confirmation before going home.',
);

assert.ok(
  (webSource.match(/<SpanGlishLogo[^>]*onClick=/g) || []).length >= 3,
  'Every full web logo must be clickable.',
);
assert.match(webSource, /window\.confirm\('¿Quieres salir de la lección y volver a Inicio\?'\)/);
assert.match(webSource, /<MiniSpanGlishLogo onClick=\{confirmLessonExit\}/);
assert.match(webSceneSource, /<Link href="\/" aria-label="Neoglot — Ir a Inicio">[\s\S]*?neoglot-logo\.svg/);
assert.match(guardrailSource, /Every learner-facing Neoglot logo is an accessible navigation control back to home/);

console.log('Logo home navigation checks passed.');
