const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const courseContract = require('./courseContract.cjs');

const mobileRoot = path.resolve(__dirname, '..');
const qaSource = fs.readFileSync(
  path.join(mobileRoot, 'src', 'screens', 'EngineQAScreen.tsx'),
  'utf8',
);
const courseSource = fs.readFileSync(
  path.join(mobileRoot, 'src', 'screens', 'CourseScreen.tsx'),
  'utf8',
);
const embeddedCourse = JSON.parse(fs.readFileSync(
  path.join(mobileRoot, 'src', 'generated', 'a1-course.json'),
  'utf8',
));

for (const [surface, source] of [
  ['normal Preview course', courseSource],
  ['Engine QA', qaSource],
]) {
  assert.match(
    source,
    /mergePreviewLessonSummaries\(\s*(?:nextLessons|backendLessons)\s*\)/,
    `${surface} must use the embedded Preview lesson catalog instead of exposing a stale backend catalog.`,
  );
}

assert.equal(embeddedCourse.length, courseContract.lessonCount, 'Preview must always ship the complete A1 catalog pinned by the release manifest.');
assert.equal(courseContract.courseId, 'a1', 'The release manifest must preserve the stable A1 course identity.');
for (const lesson of embeddedCourse) {
  assert.ok(Number.isInteger(lesson.content_revision) && lesson.content_revision >= 1,
    `${lesson.id} must embed a positive content revision.`);
  const cardIds = lesson.cards.map((card) => card.slide_id);
  assert.ok(cardIds.every((cardId) => typeof cardId === 'string' && cardId.trim() === cardId && cardId.length > 0),
    `${lesson.id} must embed a nonblank ID for every card.`);
  assert.equal(new Set(cardIds).size, cardIds.length,
    `${lesson.id} card IDs must be unique within the lesson.`);
}
const lessonCountsByUnit = Object.groupBy
  ? Object.fromEntries(Object.entries(Object.groupBy(embeddedCourse, (lesson) => lesson.unit_id)).map(([unitId, lessons]) => [unitId, lessons.length]))
  : embeddedCourse.reduce((counts, lesson) => ({ ...counts, [lesson.unit_id]: (counts[lesson.unit_id] || 0) + 1 }), {});
assert.deepEqual(
  lessonCountsByUnit,
  courseContract.lessonsByUnit,
  'Preview must retain every unit with exactly the lesson count pinned by the release manifest.',
);

const ts = require('../node_modules/typescript');
const { createRequire } = require('node:module');
const entry = path.join(mobileRoot, 'src', 'previewLessons.ts');
const localRequire = createRequire(entry);
const compiled = ts.transpileModule(fs.readFileSync(entry, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const descriptors = JSON.parse(fs.readFileSync(path.resolve(mobileRoot, '../backend/courses.json'), 'utf8'));
const catalogText = course => fs.readFileSync(path.resolve(mobileRoot, '..', course.catalogPath), 'utf8');
// Preview reads each course from its downloaded catalog (multilingual phase 4, PR 4,
// 2026-11-29); the device store is simulated with the committed catalogs.
function previewModule(channel, downloaded) {
  const updates = { channel };
  const store = { notify: null };
  const module = { exports: {} };
  new Function('require', 'module', 'exports', compiled)(id => {
    if (id === 'expo-updates') return updates;
    if (id === './courseContent') return {
      storedCatalogText: async courseId => (downloaded.has(courseId) ? catalogText(descriptors.find(course => course.id === courseId)) : null),
      subscribeCourseContent: listener => { store.notify = listener; },
    };
    return localRequire(id);
  }, module, module.exports);
  return { preview: module.exports, store, updates };
}
const expected = descriptors.flatMap(course => JSON.parse(catalogText(course)).map(lesson => ({ lesson, courseId: course.id })));
const backend = expected.map(({ lesson, courseId }) => ({ id: lesson.id, course_id: courseId, title: 'backend' }));

(async () => {
  // Nothing downloaded yet: Preview reads the backend, which serves the same main commit.
  const empty = previewModule('preview', new Set());
  await empty.preview.previewCatalogsReady();
  assert.equal(empty.preview.mergePreviewLessonSummaries(backend), backend);
  assert.equal(await empty.preview.loadPreviewLesson(expected[0].lesson.id), null);

  const all = previewModule('preview', new Set(descriptors.map(course => course.id)));
  await all.preview.previewCatalogsReady();
  const summaries = all.preview.mergePreviewLessonSummaries([{ id: 'stale-backend-lesson' }]);
  assert.deepEqual(summaries.filter(lesson => lesson.id !== 'stale-backend-lesson').map(lesson => [lesson.id, lesson.course_id]),
    expected.map(({ lesson, courseId }) => [lesson.id, courseId]),
    'Preview must preserve every registered course and its lesson order, without interleaving equal lesson numbers.');
  for (const { lesson } of expected) {
    assert.deepEqual(all.preview.getPreviewLessonMetadata(lesson.id), lesson);
    const copy = await all.preview.loadPreviewLesson(lesson.id);
    assert.equal(copy.cards.length, lesson.cards.length);
    copy.cards[0].options.length = 0;
    assert.deepEqual(all.preview.getPreviewLessonMetadata(lesson.id), lesson,
      'Opening or shuffling a lesson must not modify its downloaded source.');
  }

  // One downloaded course: it comes from its catalog, every other course from the backend, in course order.
  const partial = previewModule('preview', new Set(['de-a1']));
  await partial.preview.previewCatalogsReady();
  const mixed = partial.preview.mergePreviewLessonSummaries(backend);
  assert.deepEqual(mixed.map(lesson => [lesson.id, lesson.course_id]), expected.map(({ lesson, courseId }) => [lesson.id, courseId]));
  assert.ok(mixed.every(lesson => (lesson.course_id === 'de-a1') === (lesson.title !== 'backend')));
  // A finished download is picked up by the next load.
  partial.store.notify();

  const production = previewModule('production', new Set(descriptors.map(course => course.id)));
  await production.preview.previewCatalogsReady();
  assert.deepEqual(production.preview.courseLessonSequence.map(lesson => [lesson.id, lesson.course_id]),
    expected.map(({ lesson, courseId }) => [lesson.id, courseId]),
    'The result screen\'s next lesson must come from every registered course, in order, in every channel.');
  assert.equal(production.preview.mergePreviewLessonSummaries(backend), backend);
  assert.equal(await production.preview.loadPreviewLesson(expected[0].lesson.id), null);
  assert.doesNotMatch(fs.readFileSync(entry, 'utf8'), /all-courses\.json/, 'the 41.5 MB catalog must stay out of the bundle');
  console.log('Preview and Engine QA preserve the complete registered catalogs; Production retains backend authority.');
})().catch(error => { console.error(error); process.exit(1); });
