const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

// User choice 2026-12-02: big level cards replace the two small course tabs.
test('the course home shows the levels as cards above the units', () => {
  const screen = read('src/screens/CourseScreen.tsx');
  assert.match(screen, /courses\.length > 1 \? <CourseLevelCards /);
  assert.doesNotMatch(screen, /styles\.courseChoice/);
  assert.ok(screen.indexOf('<CourseLevelCards') > screen.indexOf('<DailyGoalCard'));
  assert.ok(screen.indexOf('<CourseLevelCards') < screen.indexOf("ui(lang, 'Elige una unidad')"));
});

test('each card names the level, a short name, progress and units', () => {
  const cards = read('src/components/CourseLevelCards.tsx');
  for (const text of ["'TU CAMINO'", "'Principiante'", "'Sigue creciendo'", "'{percent}% · {count} unidades'", 'accessibilityRole="tablist"', 'accessibilityRole="tab"', '<ProgressBar', 'selected={selected}']) {
    assert.ok(cards.includes(text), text);
  }
  const tag = title => title.match(/[ABC][12]\+?/)?.[0] ?? title;
  assert.ok(read('src/lessonLocation.ts').includes(String.raw`title.match(/[ABC][12]\+?/)`));
  assert.deepEqual(['A1', 'A1+', 'Español A1 (beta)', 'Español A1+ (beta)'].map(tag), ['A1', 'A1+', 'A1', 'A1+']);
});
