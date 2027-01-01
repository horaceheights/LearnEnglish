const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const mobileScreenPath = path.resolve(__dirname, '../src/screens/LessonScreen.tsx');
const webPlayerPath = path.resolve(__dirname, '../../frontend/components/LessonPlayer.js');
const mobileScreenSource = fs.readFileSync(mobileScreenPath, 'utf8');
const mobileLocationSource = fs.readFileSync(path.resolve(__dirname, '../src/lessonLocation.ts'), 'utf8');
const webPlayerSource = fs.readFileSync(webPlayerPath, 'utf8');

assert.match(
  mobileLocationSource,
  /unit_id\?\.match[\s\S]*?UNIT \$\{unitNumber\}[\s\S]*?function lessonLocationLabel\(lesson: LocatedLesson\): string[\s\S]*?sub_lesson_id[\s\S]*?\| LESSON \$\{/,
  'Mobile lesson context must come from canonical unit and sub-lesson metadata.',
);

assert.match(
  mobileScreenSource,
  /<View style=\{styles\.lessonContext\}>[\s\S]*?<Text numberOfLines=\{1\} style=\{\[styles\.lessonLocation, styles\.lessonLocationText\]\}>[\s\S]*?\{lessonLocation\}[\s\S]*?<Text accessibilityRole="header" style=\{\[[\s\S]*?styles\.stage/,
  'Mobile must render unit and lesson context directly above the stage label in the illustrated panel.',
);

assert.match(
  webPlayerSource,
  /function lessonLocationLabel\(lesson\)[\s\S]*?unit_id[\s\S]*?sub_lesson_id[\s\S]*?UNIT \$\{unitNumber\} \| LESSON \$\{lessonNumber\}/,
  'Web lesson context must come from canonical unit and sub-lesson metadata.',
);

assert.ok(
  (webPlayerSource.match(/\{lessonLocationLabel\(activeLesson\)\}/g) || []).length >= 2,
  'Web must show lesson context in both standard and compact lesson headers.',
);

console.log('Lesson context header checks passed.');

// The unit number is the one after "unit-": a2-unit-1 showed UNIT 2, and every A1+ and other-language
// unit showed UNIT 1, while the first digit of the course prefix was read (fixed 2026-12-04).
for (const [file, source] of [['mobile', mobileLocationSource], ['web', webPlayerSource]]) {
  const body = source.match(/function (?:unitLocationLabel\(lesson: LocatedLesson\): string|lessonLocationLabel\(lesson\)) \{[\s\S]*?\n\}/)[0];
  assert.ok(body.includes('unit_id?.match(/unit-(\\d+)/)?.[1]'), `${file}: unit number must follow "unit-"`);
  const unitOf = id => id.match(/unit-(\d+)/)?.[1];
  for (const [id, number] of [['a2-unit-1', '1'], ['a1plus-unit-4', '4'], ['de-a1-unit-7', '7'], ['es-a1-plus-unit-2', '2'], ['unit-3', '3']]) {
    assert.equal(unitOf(id), number, `${file}: ${id}`);
  }
}
