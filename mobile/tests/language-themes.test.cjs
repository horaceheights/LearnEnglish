// Per-language themes (approved 2026-12-01): an accent layer and place photos per
// language. The cream page, the orange action, right/wrong and the lesson stage
// colours never change.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const mobile = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(mobile, file), 'utf8');

const luminance = (hex) => {
  const channel = (index) => {
    const value = parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
};
const contrast = (a, b) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};
// How red a colour is: red must stay the sign of a wrong answer.
const isRed = (hex) => {
  const [r, g, b] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
  return r > 150 && r > g * 1.6 && r > b * 1.6;
};

const themes = read('src/theme/languageThemes.ts');
const targets = read('src/uiText.ts').match(/TARGET_LANGUAGES: readonly TargetLanguage\[\] = \[([^\]]+)\]/)[1]
  .match(/[a-z]{2}/g);
assert.ok(targets.length >= 6);

const colours = read('src/theme/colors.ts');
const statusBlock = colours.match(/status: \{([\s\S]*?)\}/)[1];
const status = statusBlock.match(/#[0-9a-f]{6}/g);
const action = colours.match(/action: \{([\s\S]*?)\}/)[1].match(/#[0-9a-f]{6}/g);

const seen = new Set();
for (const target of targets) {
  const entry = themes.match(new RegExp(`\\b${target}: \\{ accent: '(#[0-9a-f]{6})', tint: '(#[0-9a-f]{6})', ink: '(#[0-9a-f]{6})' \\}`));
  assert.ok(entry, `${target} has a theme with an accent, a tint and an ink`);
  const [, accent, tint, ink] = entry;
  assert.ok(contrast(accent, '#ffffff') >= 4.5, `white text must pass on the ${target} accent`);
  assert.ok(contrast(ink, tint) >= 4.5, `the ${target} ink must pass on its tint`);
  assert.ok(contrast(accent, '#fbf7ef') >= 3, `the ${target} accent must show as a ring on the page`);
  assert.ok(!isRed(accent), `red means a wrong answer, so it is never the ${target} accent`);
  for (const reserved of [...status, ...action]) {
    assert.notEqual(accent, reserved, `the ${target} accent repeats a status or action colour`);
  }
  assert.ok(!seen.has(accent), `the ${target} accent repeats another language's accent`);
  seen.add(accent);
}
assert.match(themes, /accent: colors\.teal\[600\]/, 'a screen with no language keeps the teal accent');

// Shared controls read the accent; the primary and destructive actions never do.
for (const file of ['Choice', 'Card', 'ProgressBar', 'Chip', 'Button']) {
  assert.match(read(`src/ui/${file}.tsx`), /useLanguageTheme\(\)/, `${file} reads the language accent`);
}
const button = read('src/ui/Button.tsx');
assert.match(button, /primary: \{ backgroundColor: colors\.action\[600\]/, 'the primary button stays orange');
assert.match(button, /destructive: \{ backgroundColor: colors\.status\.errorTint \}/);

// Photos: every language has a hero and a people photo, every course has a
// place per listed unit, every file exists and stays small enough to bundle.
const scenes = read('src/ui/languageScenes.ts');
const files = [...scenes.matchAll(/require\('\.\.\/\.\.\/(assets\/themes\/[\w-]+\.webp)'\)/g)].map((match) => match[1]);
assert.equal(new Set(files).size, files.length, 'no photo is listed twice');
for (const file of files) {
  const size = fs.statSync(path.join(mobile, file)).size;
  assert.ok(size > 2000 && size < 90 * 1024, `${file} must be a real photo under 90 KB (${size} bytes)`);
}
assert.deepEqual(fs.readdirSync(path.join(mobile, 'assets/themes')).sort(), files.map((file) => path.basename(file)).sort(),
  'assets/themes holds exactly the photos the registry lists');
for (const target of targets) {
  assert.ok(files.includes(`assets/themes/hero-${target}.webp`), `${target} has a hero photo`);
  assert.ok(files.includes(`assets/themes/people-${target}.webp`), `${target} has a people photo`);
}
for (const course of JSON.parse(read('src/generated/course-catalogs.json'))) {
  assert.match(scenes, new RegExp(`'${course.id}': \\[`), `course ${course.id} has unit places`);
}

// A photo is decoration: hidden from screen readers, never a touch target, and
// its dissolve needs no native gradient module.
const photo = read('src/ui/ScenePhoto.tsx');
assert.match(photo, /importantForAccessibility="no-hide-descendants"/);
assert.match(photo, /pointerEvents="none"/);
assert.doesNotMatch(photo, /LinearGradient|GradientSurface/);

// Where the themes show.
assert.match(read('src/screens/LanguageMenuScreen.tsx'), /<LanguageThemeProvider key=\{language\.target\} target=\{language\.target\}>/);
assert.match(read('src/screens/LanguageMenuScreen.tsx'), /scene=\{languageScene\(language\.target\)\?\.people\}/);
assert.match(read('src/screens/OnboardingScreen.tsx'), /<LanguageThemeProvider target=\{target\}>/);
const result = read('src/components/LessonResultScreen.tsx');
assert.match(result, /targetLanguageForLesson\(result\.lessonId\)/);
assert.match(result, /const scene = landscape \? null : languageScene\(target\);/);

// Course home: the accent and photos come from the active language, thumbnails
// keep their sizes, and lesson status keeps its result colours.
const course = read('src/screens/CourseScreen.tsx');
assert.match(course, /const theme = languageTheme\(activeTarget\);/);
assert.match(course, /<LanguageThemeProvider target=\{activeTarget\}>/);
assert.match(course, /unitPlace\(activeCourseId, unitNumber\(firstLesson\)\)/);
assert.match(course, /thumbnail: \{ borderRadius: 13, height: 62,[^}]*width: 68 \}/);
assert.match(course, /continueImagePanel: \{ borderRadius: 16, height: 88, overflow: 'hidden', width: 94 \}/);
assert.match(course, /unitCardImage: \{ borderRadius: 16, height: 102, overflow: 'hidden', width: 122 \}/);
assert.match(course, /lessonStatusCompleted: \{ color: colors\.teal\[600\] \}/);
const courseStyles = course.slice(course.indexOf('const styles = StyleSheet.create'));
assert.deepEqual(courseStyles.match(/#[0-9a-fA-F]{3,8}\b|fontWeight\s*:|fontSize\s*:/g) || [], [], 'course home styles read tokens only');

// Header (user choice 2026-12-23): flag, centred logo and options in one row on the
// hazed photo, no white box behind the logo or the greeting.
assert.match(course, /<View style=\{styles\.topBarSide\}>[\s\S]*?LANGUAGE_FLAGS\[activeTarget\][\s\S]*?neoglot-logo-trimmed[\s\S]*?styles\.topBarEnd[\s\S]*?'Opciones'[\s\S]*?'Hola, \{name\}'/);
assert.doesNotMatch(course, /styles\.veil/, 'nothing in the course header sits on a white box');
assert.match(course, /<ScenePhoto fade="bottom" haze placement=\{heroPlacement\(activeTarget/);
assert.match(course, /<StatusBar barStyle="dark-content" \/>/, 'the clock stays readable on the light header');
{
  const ts = require('typescript');
  const load = (file, names) => {
    const js = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 } }).outputText;
    const module = { exports: {} };
    new Function('exports', 'require', js)(module.exports, (name) => (names[name] || {}));
    return module.exports;
  };
  const { heroPlacement } = load('src/ui/languageScenes.ts', {});
  for (const target of targets) {
    for (const [width, height] of [[320, 284], [364, 300], [430, 319], [800, 284]]) {
      const place = heroPlacement(target, { width, height }, width - 98);
      assert.ok(place.left <= 0 && place.top <= 0 && place.left + place.width >= width - 0.01 && place.top + place.height >= height - 0.01,
        `the ${target} photo fills a ${width} point header`);
    }
  }
  const { hazeAt } = load('src/ui/ScenePhoto.tsx', { 'react-native': { StyleSheet: { create: (value) => value } }, '../theme': { colors: { surface: {} } } });
  for (let share = 0; share <= 1; share += 0.05) assert.ok(hazeAt(share) >= 0.6, 'the haze keeps the header readable');
  assert.equal(hazeAt(1), 1, 'the photo ends in the page colour');
}

// Lesson header and profile languages (2026-12-02): the header panel wears the
// language; the section name keeps its stage colour.
assert.match(read('App.tsx'), /<LanguageThemeProvider target=\{targetLanguageForLesson\(screen\.lessonId\)\}>[\s\S]*?<LessonScreen[\s\S]*?<\/LanguageThemeProvider>/);
const lessonScreen = read('src/screens/LessonScreen.tsx');
assert.match(lessonScreen, /const languageTheme = useLanguageTheme\(\);/);
assert.match(lessonScreen, /styles\.hero,[\s\S]*?\{ backgroundColor: languageTheme\.tint, borderColor: languageTheme\.accent \}/);
assert.match(lessonScreen, /\{languageFlag\}[\s\S]*?<Text style=\{\{ color: languageTheme\.ink \}\}>\{lessonLocation\}<\/Text>/);
assert.match(lessonScreen, /styles\.stage,\s*activeStageColor \? \{ color: activeStageColor \} : null,/, 'the section name keeps its stage colour');
assert.match(lessonScreen, /flag=\{languageFlag\} theme=\{languageTheme\}/);
assert.match(read('src/components/LessonLandscapeRail.tsx'), /style=\{\[styles\.stage, \{ color \}\]\}/, 'the landscape section name keeps its stage colour');
const profile = read('src/screens/ProfileScreen.tsx');
assert.match(profile, /<LanguageThemeProvider key=\{entry\.target\} target=\{entry\.target\}>/);
assert.match(profile, /<LanguageFlag flag=\{LANGUAGE_FLAGS\[entry\.target\]\} \/>/);

// Logo size (2026-12-02): bar logos match the lesson header's visible logo. Since
// 2026-12-05 that logo has its bubbles above the name: 50 high and twice as wide.
assert.match(read('src/components/BrandHeader.tsx'), /resizeMode="cover" source=\{LOGO\} style=\{styles\.barLogo\}/);
assert.match(read('src/components/BrandHeader.tsx'), /barLogo: \{ height: 50, width: 100 \}/);
assert.match(course, /source=\{require\('\.\.\/\.\.\/assets\/neoglot-logo-trimmed\.png'\)\}/);
assert.match(course, /  logo: \{ height: 50, width: 100 \},/);
assert.match(read('src/screens/LessonScreen.tsx'), /logoPill: \{ height: 50, overflow: 'hidden', width: 205 \}/, 'the lesson logo keeps its 50-high box');

const guardrails = fs.readFileSync(path.resolve(mobile, '..', 'docs/product/project-guardrails.md'), 'utf8');
assert.match(guardrails, /## Language themes: accent and place photos — approved 2026-12-01/);
assert.match(guardrails, /mobile\/tests\/language-themes\.test\.cjs/);

console.log('language themes ok');
