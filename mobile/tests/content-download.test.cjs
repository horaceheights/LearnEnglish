// Per-course content download (multilingual phase 4, user decision 2026-11-29,
// docs/planning/multilingual-phase-4-plan.md): Wi-Fi only, every course's first unit
// bundled, packs verified before use, delete keeps packs other languages need.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { pathToFileURL, fileURLToPath } = require('node:url');
const ts = require('typescript');

const mobile = path.resolve(__dirname, '..');
const read = relative => fs.readFileSync(path.join(mobile, relative), 'utf8');
const index = JSON.parse(read('src/generated/bundled-image-packs.json'));
const catalogs = JSON.parse(read('src/generated/course-catalogs.json'));
const downloadIndex = JSON.parse(read('src/generated/content-index.json'));
const plain = value => JSON.parse(JSON.stringify(value));
function load(relative, modules) {
  const exports = {};
  const code = ts.transpileModule(read(relative), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(code, { exports, require: name => {
    assert.ok(Object.hasOwn(modules, name), `Unexpected dependency: ${name}`);
    return modules[name];
  } });
  return exports;
}
const plan = load('src/contentPlan.ts', {});

test('each language needs only its groups; the bundled core is never downloaded', () => {
  const german = plan.packsForCourses(index, plan.coursesForTargets(catalogs, ['de']));
  const english = plan.packsForCourses(index, plan.coursesForTargets(catalogs, ['en']));
  assert.ok(german.length && english.length);
  for (const key of [...german, ...english]) assert.equal(index.groups[index.packs[key].group].bundled, false);
  assert.ok(german.every(key => index.groups[index.packs[key].group].courses.includes('de-a1')));
  // French (fr-a1, 2026-11-29) downloads only groups the French course uses, never the bundled core.
  const french = plan.packsForCourses(index, plan.coursesForTargets(catalogs, ['fr']));
  assert.ok(french.length);
  assert.ok(french.every(key => !index.groups[index.packs[key].group].bundled
    && index.groups[index.packs[key].group].courses.includes('fr-a1')));
  // German shares most photos with English A1, so far less than the whole course moves.
  const all = plan.packBytes(index, Object.keys(index.packs));
  assert.ok(plan.packBytes(index, german) < all * 0.8);
});

test('deleting a language keeps the packs another studied language still needs', () => {
  const shared = plan.packsForCourses(index, plan.coursesForTargets(catalogs, ['de']))
    .filter(key => index.groups[index.packs[key].group].courses.includes('a1'));
  assert.ok(shared.length);
  const removable = plan.packsToDelete(index, catalogs, 'de', ['de', 'en']);
  assert.ok(shared.every(key => !removable.includes(key)));
  assert.deepEqual(plain(plan.packsToDelete(index, catalogs, 'de', ['de'])), plain(plan.packsForCourses(index, plan.coursesForTargets(catalogs, ['de']))));
});

test('downloads need Wi-Fi and room to spare', () => {
  assert.equal(plan.canDownload({ type: 'wifi', isConnected: true }), true);
  assert.equal(plan.canDownload({ type: 'cellular', isConnected: true }), false);
  assert.equal(plan.canDownload({ type: 'wifi', isConnected: false }), false);
  assert.equal(plan.canDownload(null), false);
  assert.equal(plan.hasRoomFor(100, 100 + plan.STORAGE_MARGIN_BYTES), true);
  assert.equal(plan.hasRoomFor(101, 100 + plan.STORAGE_MARGIN_BYTES), false);
  const pack = Object.values(index.packs)[0];
  assert.equal(plan.contentPackUrl('https://cdn.learnspanglish.app', pack), `https://cdn.learnspanglish.app/content/packs/${pack.sha256}.bin`);
});

function store(t, { network = 'wifi', free = 10 * 1024 ** 3, corrupt = false, backup = 'ios' } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'spanglish-content-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const key = Object.keys(index.packs).find(name => !index.groups[index.packs[name].group].bundled);
  const pack = index.packs[key];
  const bytes = Buffer.alloc(pack.size, 7);
  const md5 = crypto.createHash('md5').update(bytes).digest('hex');
  const fakeIndex = { groups: index.groups, packs: { [key]: { ...pack, md5 } }, images: {} };
  const source = path.join(root, 'bundled.bin');
  fs.writeFileSync(source, bytes);
  const downloads = [];
  class File {
    constructor(...parts) { this.filename = path.join(...parts.map(part => part.filename ?? (String(part).startsWith('file:') ? fileURLToPath(part) : part))); }
    get uri() { return pathToFileURL(this.filename).href; }
    get exists() { return fs.existsSync(this.filename); }
    get size() { return this.exists ? fs.statSync(this.filename).size : 0; }
    get md5() { return this.exists ? crypto.createHash('md5').update(fs.readFileSync(this.filename)).digest('hex') : null; }
    delete() { fs.unlinkSync(this.filename); }
    copySync(destination) { fs.copyFileSync(this.filename, destination.filename); }
    moveSync(destination) { fs.renameSync(this.filename, destination.filename); this.filename = destination.filename; }
    static async downloadFileAsync(url, destination) {
      downloads.push(url);
      fs.writeFileSync(destination.filename, corrupt ? Buffer.alloc(pack.size, 1) : bytes);
      return destination;
    }
  }
  class Directory extends File { create() { fs.mkdirSync(this.filename, { recursive: true }); } }
  const breadcrumbs = [];
  const excluded = [];
  const contentStorage = {
    contentBackupExclusionAvailable: backup !== 'none',
    excludeFromBackup: uri => {
      if (backup === 'none') return false;
      if (backup === 'broken') throw new Error('no permission');
      excluded.push(uri);
      return true;
    },
  };
  const content = load('src/courseContent.ts', {
    '../modules/neoglot-content-storage/src': contentStorage,
    '@react-native-community/netinfo': { __esModule: true, default: { fetch: async () => ({ type: network, isConnected: true }) } },
    'expo-asset': { Asset: { fromModule: () => ({ downloadAsync: async () => ({ localUri: pathToFileURL(source).href }) }) } },
    'expo-file-system': { File, Directory, Paths: { document: root, get availableDiskSpace() { return free; } } },
    './config': { MEDIA_BASE_URL: 'https://cdn.learnspanglish.app' },
    './contentPlan': plan,
    './diagnostics': { addDiagnosticBreadcrumb: (name, data) => breadcrumbs.push([name, data]) },
    './generated/bundled-image-packs.json': fakeIndex,
    './generated/content-index.json': downloadIndex,
    './lessonImagePacks': { LESSON_IMAGE_PACKS: { [key]: 1 } },
  });
  return { content, key, pack, downloads, breadcrumbs, root, excluded };
}

test('a Wi-Fi download is verified, stored by content hash, and not repeated', async t => {
  const { content, key, pack, downloads } = store(t);
  assert.equal(content.storedPackUri(key), null);
  const progress = [];
  await content.ensureCoursePacks([key], 'network', (done, total) => progress.push([done, total]));
  assert.deepEqual(downloads, [`https://cdn.learnspanglish.app/content/packs/${pack.sha256}.bin`]);
  assert.match(content.storedPackUri(key), new RegExp(`${pack.sha256}\\.bin$`));
  assert.deepEqual(progress, [[1, 1]]);
  await content.ensureCoursePacks([key], 'network');
  assert.equal(downloads.length, 1);
  content.deleteCoursePacks([key]);
  assert.equal(content.storedPackUri(key), null);
});

test('mobile data, low storage and corrupt bytes never leave a usable pack', async t => {
  const cellular = store(t, { network: 'cellular' });
  await assert.rejects(cellular.content.ensureCoursePacks([cellular.key], 'network'), error => error.reason === 'wifi');
  assert.deepEqual(cellular.downloads, []);
  const full = store(t, { free: 1 });
  await assert.rejects(full.content.ensureCoursePacks([full.key], 'network'), error => error.reason === 'storage');
  const broken = store(t, { corrupt: true });
  await assert.rejects(broken.content.ensureCoursePacks([broken.key], 'network'), error => error.reason === 'failed');
  assert.equal(broken.content.storedPackUri(broken.key), null);
  assert.deepEqual(fs.readdirSync(path.join(broken.root, 'spanglish-content-v1', 'packs')), [], 'no partial file is left behind');
  assert.equal(broken.breadcrumbs[0][0], 'content_pack_failed');
});

// Step 5 (2026-11-30): downloads can always be fetched again, so they stay out of backups.
test('the download folder is excluded from iCloud backup once, and a failure never blocks a download', async t => {
  const ios = store(t);
  await ios.content.ensureCoursePacks([ios.key], 'network');
  assert.deepEqual(ios.excluded, [pathToFileURL(path.join(ios.root, 'spanglish-content-v1')).href]);
  ios.content.deleteCoursePacks([ios.key]);
  await ios.content.ensureCoursePacks([ios.key], 'network');
  assert.equal(ios.excluded.length, 1, 'marked once per launch');
  const broken = store(t, { backup: 'broken' });
  await broken.content.ensureCoursePacks([broken.key], 'network');
  assert.ok(broken.content.storedPackUri(broken.key));
  assert.equal(broken.breadcrumbs[0][0], 'content_backup_exclusion_failed');
  const older = store(t, { backup: 'none' });
  await older.content.ensureCoursePacks([older.key], 'network');
  assert.ok(older.content.storedPackUri(older.key), 'builds without the module still download');
});

test('Android Auto Backup never includes app files; the iOS module is Apple-only', () => {
  // expo-secure-store's default rules back up shared preferences only, so the
  // document folder (Android "file" domain) is never backed up.
  const appConfig = read('app.config.js');
  assert.match(appConfig, /'expo-secure-store',/);
  assert.doesNotMatch(appConfig, /configureAndroidBackup|allowBackup|fullBackupContent|dataExtractionRules/);
  assert.doesNotMatch(read('app.json'), /allowBackup|fullBackupContent|dataExtractionRules/);
  const moduleConfig = JSON.parse(read('modules/neoglot-content-storage/expo-module.config.json'));
  assert.deepEqual(moduleConfig.platforms, ['apple']);
  const swift = read('modules/neoglot-content-storage/ios/NeoglotContentStorageModule.swift');
  assert.match(swift, /values\.isExcludedFromBackup = true/);
  assert.match(read('modules/neoglot-content-storage/src/index.ts'), /requireOptionalNativeModule/);
});

test('seeding copies bundled packs offline, even without Wi-Fi', async t => {
  const { content, key, downloads } = store(t, { network: 'none' });
  await content.ensureCoursePacks([key], 'bundle');
  assert.ok(content.storedPackUri(key));
  assert.deepEqual(downloads, []);
});

test('the app downloads studied languages on Wi-Fi, lessons wait for their packs, and QA can fetch again', () => {
  assert.match(read('App.tsx'), /return autoDownloadStudied\(studiedKey\.split\(','\) as TargetLanguage\[\]\)/);
  assert.match(read('App.tsx'), /<LessonContentGate key=\{`gate-\$\{screen\.lessonId\}`\}[\s\S]*?<LessonScreen[\s\S]*?<\/LessonContentGate>/);
  assert.match(read('src/components/LessonContentGate.tsx'), /ensureCoursePacks\(keys, 'network'/);
  assert.match(read('src/screens/CourseScreen.tsx'), /<CourseDownloadBanner lang=\{lang\} target=\{activeTarget\} \/>/);
  assert.match(read('src/packedLessonImages.ts'), /storedPackUri\(entry\.pack\) \?\? localPacks\.get\(entry\.pack\)/);
  assert.match(read('src/screens/ProfileScreen.tsx'), /<ContentDownloadsPanel lang=\{lang\}/);
  // 2026-12-24 user decision: the QA page has no downloads list; lessons still fetch their packs on open.
  assert.doesNotMatch(read('src/screens/EngineQAScreen.tsx'), /ContentDownloadsPanel/);
  assert.match(read('src/courseContent.ts'), /source === 'network' && !canDownload\(await NetInfo\.fetch\(\)\)/);
  assert.ok(Object.values(index.packs).every(pack => /^[0-9a-f]{32}$/.test(pack.md5)));
});

// PR 4: only the core packs and no lesson catalog ship inside the app.
const bundledKeys = new Set(Object.keys(index.packs).filter(key => index.groups[index.packs[key].group].bundled));
const variants = Object.fromEntries([...read('src/lessonImageSources.ts').matchAll(/'([^']+\.webp)': '([^']+\.webp)'/g)].map(match => [match[1], match[2]]));
function imageNames(value, names = new Set()) {
  if (typeof value === 'string') {
    const name = value.split(/[?#]/, 1)[0].split('/').pop();
    if (name.endsWith('.webp')) { names.add(name); if (variants[name]) names.add(variants[name]); }
  } else if (value && typeof value === 'object') {
    for (const item of Object.values(value)) imageNames(item, names);
  }
  return names;
}

test('every lesson lists the downloadable packs of every photo it shows; first units need none', () => {
  const courses = JSON.parse(read('../backend/courses.json'));
  for (const course of courses) {
    const lessons = JSON.parse(fs.readFileSync(path.resolve(mobile, '..', course.catalogPath), 'utf8'));
    const firstUnit = lessons[0].unit_id;
    for (const lesson of lessons) {
      const needed = downloadIndex.lessons[lesson.id];
      assert.ok(Array.isArray(needed), `${lesson.id} is missing from content-index.json`);
      for (const name of imageNames(lesson.cards).union(imageNames(lesson.mission ?? {}))) {
        const entry = index.images[name];
        if (!entry || bundledKeys.has(entry.pack)) continue;
        assert.ok(needed.includes(entry.pack), `${lesson.id} shows ${name} but does not wait for ${entry.pack}`);
      }
      if (lesson.unit_id === firstUnit) assert.deepEqual(needed, [], `${lesson.id} is in the bundled first unit`);
    }
  }
  const packRequires = read('src/lessonImagePacks.ts');
  for (const [key, pack] of Object.entries(index.packs)) {
    assert.equal(packRequires.includes(pack.file), bundledKeys.has(key), `${key} bundling`);
  }
  assert.doesNotMatch(read('src/previewLessons.ts'), /all-courses\.json/);
});

test('each course catalog in the index is the committed catalog byte for byte, and Preview downloads it', () => {
  for (const [courseId, catalog] of Object.entries(downloadIndex.catalogs)) {
    const bytes = Buffer.from(fs.readFileSync(path.resolve(mobile, '..', catalog.path), 'utf8').replace(/\r\n/g, '\n'));
    assert.equal(bytes.length, catalog.size, courseId);
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), catalog.sha256, courseId);
    assert.equal(crypto.createHash('md5').update(bytes).digest('hex'), catalog.md5, courseId);
  }
  const preview = plan.contentForTarget(index, downloadIndex, catalogs, 'de', true);
  const production = plan.contentForTarget(index, downloadIndex, catalogs, 'de', false);
  assert.deepEqual(plain(preview.filter(item => item.kind === 'catalog').map(item => item.id)), ['catalog:de-a1']);
  assert.ok(production.every(item => item.kind === 'pack'));
  // Each language also downloads its recorded words (2026-12-31); English ships them all.
  const words = JSON.parse(read('src/generated/word-audio-packs.json')).packs;
  for (const target of ['de', 'es', 'fr', 'it', 'pt']) {
    const [item, ...more] = plan.contentForTarget(index, downloadIndex, catalogs, target, false, words).filter(entry => entry.kind === 'words');
    assert.equal(more.length, 0);
    assert.equal(plan.contentItemUrl('https://cdn.learnspanglish.app', item), `https://cdn.learnspanglish.app/content/packs/${words[`${target}-more`].sha256}.bin`);
  }
  assert.ok(plan.contentForTarget(index, downloadIndex, catalogs, 'en', false, words).every(item => item.kind === 'pack'));
  assert.equal(plan.contentItemUrl('https://cdn.learnspanglish.app', preview.find(item => item.kind === 'catalog')),
    `https://cdn.learnspanglish.app/content/catalogs/${downloadIndex.catalogs['de-a1'].sha256}.json`);
});
