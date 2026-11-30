const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const courseContract = require('./courseContract.cjs');

const mobileRoot = path.resolve(__dirname, '..');
const course = JSON.parse(fs.readFileSync(path.join(mobileRoot, 'src', 'generated', 'a1-course.json'), 'utf8'));
const courseScreen = fs.readFileSync(path.join(mobileRoot, 'src', 'screens', 'CourseScreen.tsx'), 'utf8');
const lessonPlayer = fs.readFileSync(path.join(mobileRoot, '..', 'frontend', 'components', 'LessonPlayer.js'), 'utf8');
const images = require('../src/generated/bundled-image-packs.json').images;
const assetRoot = path.join(mobileRoot, 'assets', 'lesson-assets');
const semanticRegistry = JSON.parse(fs.readFileSync(
  path.join(mobileRoot, '..', 'docs', 'qa', 'a1-media-semantic-approvals.json'),
  'utf8',
));

function webpDimensions(filePath) {
  const data = fs.readFileSync(filePath);
  assert.equal(data.subarray(0, 4).toString('ascii'), 'RIFF', `${filePath} must be a RIFF image.`);
  assert.equal(data.subarray(8, 12).toString('ascii'), 'WEBP', `${filePath} must be a WebP image.`);
  let offset = 12;
  while (offset + 8 <= data.length) {
    const chunkType = data.subarray(offset, offset + 4).toString('ascii');
    const chunkSize = data.readUInt32LE(offset + 4);
    const payload = data.subarray(offset + 8, offset + 8 + chunkSize);
    if (chunkType === 'VP8X' && payload.length >= 10) {
      return [payload.readUIntLE(4, 3) + 1, payload.readUIntLE(7, 3) + 1];
    }
    if (chunkType === 'VP8L' && payload.length >= 5 && payload[0] === 0x2f) {
      const bits = payload.readUInt32LE(1);
      return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
    }
    if (chunkType === 'VP8 ' && payload.length >= 10) {
      const marker = payload.indexOf(Buffer.from([0x9d, 0x01, 0x2a]));
      if (marker >= 0 && marker + 7 <= payload.length) {
        return [payload.readUInt16LE(marker + 3) & 0x3fff, payload.readUInt16LE(marker + 5) & 0x3fff];
      }
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }
  return null;
}

const visualsBlock = courseScreen.match(/const VISUALS:[\s\S]*?\n};/);
assert.ok(visualsBlock, 'CourseScreen must define explicit lesson visuals.');
const unitVisualsBlock = courseScreen.match(/const UNIT_VISUALS:[\s\S]*?\n};/);
assert.ok(unitVisualsBlock, 'CourseScreen must define explicit unit visuals.');

function visualEntries(block, idPattern) {
  const entries = new Map();
  const entryPattern = new RegExp(
    `'(${idPattern})':\\s*{\\s*image:\\s*'([^']+)',\\s*description:\\s*'([^']+)'`,
    'g',
  );
  for (const match of block.matchAll(entryPattern)) {
    entries.set(match[1], { image: match[2], description: match[3] });
  }
  return entries;
}

const lessonVisuals = visualEntries(visualsBlock[0], 'lesson-[^\'\\s]+');
const unitVisuals = visualEntries(unitVisualsBlock[0], 'unit-\\d+');
const unitIds = [...new Set(course.map((lesson) => lesson.unit_id))];
const titleSurfaces = [
  ...course.map((lesson) => ({ id: lesson.id, kind: 'lesson', visual: lessonVisuals.get(lesson.id) })),
  ...unitIds.map((unitId) => ({ id: unitId, kind: 'unit', visual: unitVisuals.get(unitId) })),
];
const usedImages = new Map();
const usedContent = new Map();

for (const surface of titleSurfaces) {
  const { id, visual } = surface;
  assert.ok(visual, `${id} must have an explicit title image and semantic description.`);
  const { image } = visual;
  const imagePath = path.join(assetRoot, image);
  assert.ok(fs.existsSync(imagePath), `${id} references missing title image ${image}.`);
  assert.deepEqual(webpDimensions(imagePath), [1536, 1024], `${id} title image ${image} must use the 3:2 course canvas.`);
  assert.ok(
    Object.hasOwn(images, image),
    `${id} title image ${image} must be available in an offline image pack.`,
  );
  assert.ok(!usedImages.has(image), `${id} and ${usedImages.get(image)} reuse title image ${image}.`);
  usedImages.set(image, id);
  const contentHash = crypto.createHash('sha256').update(fs.readFileSync(imagePath)).digest('hex');
  assert.ok(
    !usedContent.has(contentHash),
    `${id} and ${usedContent.get(contentHash)} contain the same title picture under different filenames.`,
  );
  usedContent.set(contentHash, id);
}

const browserContexts = semanticRegistry.approvals.flatMap((row) => row.review_contexts)
  .filter((context) => context.context_type === 'course_browser');
const expectedBrowserFramings = 2 * courseContract.lessonCount + courseContract.unitCount;
assert.equal(browserContexts.length, expectedBrowserFramings, `Semantic approval must cover all ${expectedBrowserFramings} real mobile browser thumbnail framings.`);
for (const surface of titleSurfaces) {
  const expectedRoles = surface.kind === 'unit'
    ? new Map([['unit_thumbnail', [122, 102]]])
    : new Map([
      ['lesson_thumbnail', [68, 62]],
      ['continue_thumbnail', [94, 88]],
    ]);
  const contexts = browserContexts.filter((context) => context.lesson_id === surface.id);
  assert.equal(contexts.length, expectedRoles.size, `${surface.id} must bind every browser crop to semantic review.`);
  for (const context of contexts) {
    const expectedViewport = expectedRoles.get(context.media_role);
    assert.ok(expectedViewport, `${surface.id} has unexpected browser role ${context.media_role}.`);
    assert.equal(context.source_filename, surface.visual.image, `${surface.id} semantic source must match CourseScreen.`);
    assert.equal(context.rendered_filename, surface.visual.image, `${surface.id} semantic render must match CourseScreen.`);
    assert.equal(context.prompt, surface.visual.description, `${surface.id} semantic description must match CourseScreen.`);
    assert.deepEqual(
      [context.viewport_width, context.viewport_height],
      expectedViewport,
      `${surface.id} ${context.media_role} must bind its actual viewport.`,
    );
    assert.equal(context.resize_mode, 'cover', `${surface.id} must bind cover rendering.`);
    assert.equal(context.object_position, 'center', `${surface.id} must bind centered framing.`);
    assert.match(context.render_signature_sha256, /^[0-9a-f]{64}$/, `${surface.id} must bind the renderer signature.`);
  }
}

console.log(`Verified ${titleSurfaces.length} globally unique 3:2 lesson and unit title images.`);

assert.equal(
  // Thumbnails go through thumbnailSource, which shows starter art while a pack downloads (phase 4, PR 4).
  (courseScreen.match(/<Image resizeMode="cover" source=\{thumbnailSource\(visual\.image\)\}/g) || []).length,
  2,
  'Mobile unit and lesson thumbnails must fill their clipped surfaces.',
);
assert.match(
  courseScreen,
  /<Image[\s\S]*?resizeMode="cover"[\s\S]*?source=\{thumbnailSource\(currentVisual\.image\)\}/,
  'The mobile continue-card thumbnail must fill its clipped surface.',
);
assert.match(courseScreen, /return lessonImageSource\(`\/lesson-assets\/\$\{packedLessonImageReady\(image\) \? image : DEFAULT_VISUAL\.image\}`\);/);
assert.doesNotMatch(courseScreen, /resizeMode="contain"[\s\S]*?(?:lessonImageSource|thumbnailSource)/, 'No mobile course thumbnail may use padded contain rendering.');
assert.equal(
  (lessonPlayer.match(/objectFit: "cover"/g) || []).length >= 7,
  true,
  'Web lesson, unit, prompt, and option images must use full-bleed cover rendering.',
);
assert.doesNotMatch(
  lessonPlayer,
  /menuImageSrc\([^)]*\)[\s\S]{0,500}?objectFit: "contain"/,
  'No web course thumbnail may use padded contain rendering.',
);
