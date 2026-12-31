const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
const loaded = { exports: {} };
new Function('module', 'exports', ts.transpileModule(read('src/lessonLocation.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText)(loaded, loaded.exports);
const { levelTag, levelUnitLabel, lessonLocationLabel, levelLessonLabel } = loaded.exports;

// User choice 2026-12-31: the learner always sees the level with the unit and the lesson.
const lesson = (level, unit_id, sub_lesson_id) => ({ id: 'x', title: 'x', level, unit_id, sub_lesson_id });
for (const [level, tag] of [['Beginner A1', 'A1'], ['A1+', 'A1+'], ['A2', 'A2'], ['Español A1+', 'A1+'], ['Português A1', 'A1'], ['Deutsch A1', 'A1']]) {
  assert.equal(levelTag(level), tag, level);
}
const plus = lesson('A1+', 'a1plus-unit-2', '2.7');
assert.equal(levelUnitLabel(plus), 'A1+ | UNIT 2');
assert.equal(lessonLocationLabel(plus), 'UNIT 2 | LESSON 7');
assert.equal(levelLessonLabel(plus), 'A1+ | UNIT 2 | LESSON 7');
assert.equal(levelLessonLabel(lesson('Beginner A1', 'unit-1', '1.10')), 'A1 | UNIT 1 | LESSON 10');
assert.equal(levelLessonLabel(lesson('Español A1+', 'es-a1-plus-unit-2', '2.1')), 'A1+ | UNIT 2 | LESSON 1');

const course = read('src/screens/CourseScreen.tsx');
assert.match(course, /styles\.unitEyebrow\}>\{levelUnitLabel\(selectedUnit\.lessons\[0\]\)\}/, 'The open unit names its level.');
assert.match(course, /styles\.unitCardEyebrow, accentText\]\}>\{levelUnitLabel\(firstLesson\)\}/, 'Each unit card names its level.');
assert.match(course, /styles\.continueLocation\}>\{levelLessonLabel\(currentLesson\)\}/, 'The continue card names level, unit and lesson.');
assert.match(course, /styles\.lessonLocation, accentText\]\}>\{levelLessonLabel\(lesson\)\}/, 'Each lesson row names level, unit and lesson.');

const screen = read('src/screens/LessonScreen.tsx');
assert.match(screen, /\{languageFlag\}[\s\S]*?<LevelBadge level=\{levelTag\(lesson\.level\)\} \/>[\s\S]*?\{lessonLocation\}/, 'The level badge stands between the flag and the unit.');
assert.match(screen, /<LessonLandscapeRail\s+level=\{levelTag\(lesson\.level\)\}/, 'The landscape rail shows the badge too.');
assert.match(read('src/components/LevelBadge.tsx'), /backgroundColor: '#1d3266'/, 'The badge is dark blue in every language.');

console.log('The level is shown in the lesson header and on the units screen.');
