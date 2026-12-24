const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const { fileURLToPath, pathToFileURL } = require('node:url');
const test = require('node:test');
const ts = require('typescript');
const { prepareLessonImagePacks } = require('../scripts/prepare-lesson-image-packs.cjs');
const mobile = path.resolve(__dirname, '..');
const index = prepareLessonImagePacks(mobile);
const digest = (bytes, algorithm = 'sha256') => crypto.createHash(algorithm).update(bytes).digest('hex');

// Run the production TS resolver against actual files. This models the existing
// Expo 57 File API (including moveSync changing its receiver's URI).
const bundled = pack => index.groups[pack.group].bundled;

function runtime(t, { assetUnavailable = false, badPack = false, writeFailure = false, downloaded = true, unpackToCache = false } = {}) {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'spanglish-image-pack-test-'));
  t.after(() => fs.rmSync(temporary, { recursive: true, force: true }));
  const stats = { bytesRead: 0, openHandles: 0, writes: 0, unpacked: 0 };
  const breadcrumbs = [];
  const controls = { assetUnavailable, badPack, writeFailure, downloaded };
  class File {
    constructor(...parts) {
      this.filename = path.join(...parts.map(part => part.filename ?? (part.startsWith('file:') ? fileURLToPath(part) : part)));
    }
    get uri() { return pathToFileURL(this.filename).href; }
    get exists() { return fs.existsSync(this.filename); }
    get size() { return this.exists ? fs.statSync(this.filename).size : 0; }
    get lastModified() { return this.exists ? fs.statSync(this.filename).mtimeMs : null; }
    get md5() { return this.exists ? digest(fs.readFileSync(this.filename), 'md5') : null; }
    write(bytes) {
      stats.writes++;
      if (controls.writeFailure) {
        fs.writeFileSync(this.filename, bytes.slice(0, 10));
        throw new Error('disk full');
      }
      fs.writeFileSync(this.filename, bytes);
    }
    get name() { return path.basename(this.filename); }
    delete() { fs.unlinkSync(this.filename); }
    moveSync(destination) {
      fs.renameSync(this.filename, destination.filename);
      this.filename = destination.filename;
    }
    open(mode) {
      assert.equal(mode, 'r', 'installed packs must be opened read-only on both platforms');
      const fd = fs.openSync(this.filename, 'r');
      stats.openHandles++;
      return {
        offset: 0,
        readBytes(length) {
          stats.bytesRead += length;
          const bytes = Buffer.alloc(length);
          const count = fs.readSync(fd, bytes, 0, length, this.offset);
          this.offset += count;
          if (controls.badPack) bytes[0] ^= 255;
          return bytes.subarray(0, count);
        },
        close() { fs.closeSync(fd); stats.openHandles--; },
      };
    }
  }
  class Directory extends File {
    create() { fs.mkdirSync(this.filename, { recursive: true }); }
    list() { return fs.readdirSync(this.filename).map(name => new File(this.filename, name)); }
  }
  const dependencies = {
    'expo-file-system': { File, Directory, FileMode: { ReadOnly: 'r' }, Paths: { cache: path.join(temporary, 'cache'), document: path.join(temporary, 'document') } },
    'expo-asset': {
      Asset: { fromModule: (filename) => ({
        async downloadAsync() {
          assert.ok(filename.startsWith(path.join(mobile, 'assets/lesson-image-packs')), 'only bundled packs may be requested');
          if (controls.assetUnavailable) throw new Error('asset unavailable');
          if (unpackToCache) {
            // Android: an asset embedded in the installed app is copied to the cache.
            const cached = path.join(temporary, 'cache', `ExponentAsset-${path.basename(filename)}`);
            fs.mkdirSync(path.dirname(cached), { recursive: true });
            fs.copyFileSync(filename, cached);
            stats.unpacked++;
            return { localUri: pathToFileURL(cached).href };
          }
          // This is an installed update asset, so no network access is needed.
          return { localUri: pathToFileURL(filename).href };
        },
      }) },
    },
    './generated/bundled-image-packs.json': index,
    // Only the core packs are bundled (multilingual phase 4, PR 4).
    './lessonImagePacks': { LESSON_IMAGE_PACKS: Object.fromEntries(
      Object.entries(index.packs).filter(([, pack]) => bundled(pack))
        .map(([key, pack]) => [key, path.join(mobile, 'assets/lesson-image-packs', pack.file)]),
    ) },
    '../modules/neoglot-content-storage/src': { contentBackupExclusionAvailable: false, excludeFromBackup: () => false },
    '@react-native-community/netinfo': {},
    './contentPlan': {},
    './diagnostics': { addDiagnosticBreadcrumb: name => breadcrumbs.push(name) },
    './generated/content-index.json': { catalogs: {}, lessons: {} },
    './config': { absoluteMediaUrl: (url) => 'https://cdn.learnspanglish.app' + url },
    // Phase 4 device store: every downloadable pack is downloaded unless a test says otherwise.
    './courseContent': { storedPackUri: key => controls.downloaded && !bundled(index.packs[key])
      ? pathToFileURL(path.join(mobile, 'assets/lesson-image-packs', index.packs[key].file)).href : null },
  };
  function load(relative) {
    const exports = {};
    const code = ts.transpileModule(fs.readFileSync(path.join(mobile, relative), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
    }).outputText;
    vm.runInNewContext(code, {
      exports,
      require: name => {
        assert.ok(Object.hasOwn(dependencies, name), 'Unexpected dependency: ' + name);
        return dependencies[name];
      },
    }, { filename: relative });
    return exports;
  }
  const { keepBundledPack, keptBundledPackUri, pruneBundledPacks } = load('src/courseContent.ts');
  Object.assign(dependencies['./courseContent'], { keepBundledPack, keptBundledPackUri, pruneBundledPacks });
  const service = load('src/packedLessonImages.ts');
  dependencies['./packedLessonImages'] = service;
  return { service, sources: load('src/lessonImageSources.ts'), temporary, stats, controls, breadcrumbs };
}

test('every approved still round-trips through its actual pack and production resolver offline', async t => {
  const { service, sources, stats } = runtime(t);
  const preparing = service.preparePackedLessonImages();
  assert.equal(service.preparePackedLessonImages(), preparing, 'concurrent startup calls share the same preparation');
  await preparing;
  assert.equal(stats.bytesRead, 0, 'startup must not unpack or read the whole course into JS memory');
  const packRequires = fs.readFileSync(path.join(mobile, 'src/lessonImagePacks.ts'), 'utf8');
  for (const pack of Object.values(index.packs)) {
    assert.equal(packRequires.includes(`require('../assets/lesson-image-packs/${pack.file}')`), bundled(pack),
      'the app bundles exactly the core packs; the rest are downloaded');
    const bytes = fs.readFileSync(path.join(mobile, 'assets/lesson-image-packs', pack.file));
    assert.equal(bytes.length, pack.size);
    assert.equal(digest(bytes), pack.sha256);
  }
  for (const [name, entry] of Object.entries(index.images)) {
    const source = sources.lessonImageSource('/lesson-assets/' + name + '?revision=1#image');
    assert.ok(source.uri.startsWith('file://'));
    assert.deepEqual([source.width, source.height], [entry.width, entry.height], 'retain original framing metadata');
    const bytes = fs.readFileSync(fileURLToPath(source.uri));
    assert.equal(digest(bytes), entry.sha256);
    assert.ok(bytes.equals(fs.readFileSync(path.join(mobile, 'assets/lesson-assets', name))), name);
    assert.ok(bytes.equals(fs.readFileSync(path.join(mobile, '../Lessons/Lesson1/images', name))), name);
  }
  const read = stats.bytesRead;
  for (const name of Object.keys(index.images)) sources.lessonImageSource('/lesson-assets/' + name);
  assert.equal(stats.bytesRead, read, 'rerenders must reuse verified files');
  assert.equal(stats.openHandles, 0);
});

test('option variants retain 3:2 dimensions and cache loss/corruption repair offline', async t => {
  const { service, sources, temporary, stats } = runtime(t);
  await service.preparePackedLessonImages();
  const variants = [...fs.readFileSync(path.join(mobile, 'src/lessonImageSources.ts'), 'utf8')
    .matchAll(/'([^']+\.webp)': '([^']+\.webp)'/g)];
  for (const [, name, variant] of variants) {
    if (!index.images[variant]) continue;
    const source = sources.lessonOptionImageSource('/lesson-assets/' + name);
    assert.equal(digest(fs.readFileSync(fileURLToPath(source.uri))), index.images[variant].sha256);
    assert.ok(Math.abs(source.width / source.height - 1.5) < 0.005);
  }
  const [name, entry] = Object.entries(index.images)[0];
  const source = service.packedLessonImageSource(name);
  const destination = fileURLToPath(source.uri);
  fs.writeFileSync(destination, Buffer.alloc(entry.size)); // Same size, different bytes.
  fs.utimesSync(destination, new Date(), new Date(Date.now() + 5000));
  const before = stats.bytesRead;
  service.packedLessonImageSource(name);
  assert.equal(stats.bytesRead - before, entry.size, 'only the required image is read');
  assert.equal(digest(fs.readFileSync(destination)), entry.sha256);
  fs.unlinkSync(destination);
  fs.writeFileSync(path.join(path.dirname(destination), entry.sha256 + '.partial'), 'interrupted');
  service.packedLessonImageSource(name);
  assert.equal(digest(fs.readFileSync(destination)), entry.sha256);
  assert.ok(!fs.readdirSync(path.dirname(destination)).some(name => name.endsWith('.partial')));
  fs.rmSync(path.join(temporary, 'cache', 'spanglish-packed-images-v1'), { recursive: true });
  service.packedLessonImageSource(name);
  assert.equal(digest(fs.readFileSync(destination)), entry.sha256);
});

test('failed preparation can retry; incomplete/corrupt writes never expose an image or leak handles', async t => {
  const { service, controls, temporary, stats } = runtime(t, { assetUnavailable: true });
  const name = Object.keys(index.images).find(image => bundled(index.packs[index.images[image].pack]));
  assert.throws(() => service.packedLessonImageSource(name), /preparan/);
  await assert.rejects(service.preparePackedLessonImages(), /unavailable/);
  controls.assetUnavailable = false;
  await service.preparePackedLessonImages();
  controls.badPack = true;
  assert.throws(() => service.packedLessonImageSource(name), /verificar/);
  assert.equal(stats.openHandles, 0);
  assert.deepEqual(fs.readdirSync(path.join(temporary, 'cache', 'spanglish-packed-images-v1')), []);
  controls.badPack = false;
  controls.writeFailure = true;
  assert.throws(() => service.packedLessonImageSource(name), /disk full/);
  assert.equal(stats.openHandles, 0);
  assert.deepEqual(fs.readdirSync(path.join(temporary, 'cache', 'spanglish-packed-images-v1')), []);
  controls.writeFailure = false;
  assert.ok(fs.existsSync(fileURLToPath(service.packedLessonImageSource(name).uri)));
});

test('build-time packaging rejects stale bytes and malformed ranges instead of publishing them', t => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'spanglish-image-index-test-'));
  t.after(() => fs.rmSync(temporary, { recursive: true, force: true }));
  fs.mkdirSync(path.join(temporary, 'src/generated'), { recursive: true });
  fs.mkdirSync(path.join(temporary, 'assets/lesson-assets'), { recursive: true });
  const [name, entry] = Object.entries(index.images)[0];
  const bytes = fs.readFileSync(path.join(mobile, 'assets/lesson-assets', name));
  const pack = index.packs[entry.pack];
  const fixture = { version: 2, groups: { core: { courses: [], bundled: true }, [pack.group]: index.groups[pack.group] },
    images: { [name]: { ...entry, offset: 0 } },
    packs: { [entry.pack]: { file: pack.file, group: pack.group, size: bytes.length, sha256: digest(bytes), md5: digest(bytes, 'md5') } } };
  const indexFile = path.join(temporary, 'src/generated/bundled-image-packs.json');
  fs.writeFileSync(indexFile, JSON.stringify(fixture));
  fs.writeFileSync(path.join(temporary, 'assets/lesson-assets', name), bytes);
  assert.doesNotThrow(() => prepareLessonImagePacks(temporary));
  fs.writeFileSync(path.join(temporary, 'assets/lesson-assets', name), Buffer.alloc(bytes.length));
  assert.throws(() => prepareLessonImagePacks(temporary), /Stale/);
  fixture.images[name].offset = -1;
  fs.writeFileSync(indexFile, JSON.stringify(fixture));
  assert.throws(() => prepareLessonImagePacks(temporary), /Invalid packed image entry/);
});

test('a still whose course pack is not downloaded is not ready, and never falls back to the network', async t => {
  const { service } = runtime(t, { downloaded: false });
  await service.preparePackedLessonImages();
  const core = Object.keys(index.images).find(image => bundled(index.packs[index.images[image].pack]));
  const remote = Object.keys(index.images).find(image => !bundled(index.packs[index.images[image].pack]));
  assert.equal(service.packedLessonImageReady(core), true);
  assert.equal(service.packedLessonImageReady(remote), false);
  assert.throws(() => service.packedLessonImageSource(remote), /preparan/);
  assert.equal(service.packedLessonImageReady('not-a-packed-image.webp'), true);
});

// Tablet crash 2026-12-23: Android emptied the cache during a lesson and the next photo
// failed with FileNotFoundException on ExponentAsset-*.bin.
test('photos survive Android emptying the whole cache while a lesson is open', async t => {
  const { service, temporary, stats, breadcrumbs } = runtime(t, { unpackToCache: true });
  const core = Object.keys(index.images).filter(name => bundled(index.packs[index.images[name].pack]));
  const packCount = Object.values(index.packs).filter(bundled).length;
  const kept = path.join(temporary, 'document', 'spanglish-content-v1', 'bundled-packs');
  fs.mkdirSync(kept, { recursive: true });
  fs.writeFileSync(path.join(kept, 'pack-of-an-older-version.bin'), 'old');
  await service.preparePackedLessonImages();
  assert.equal(stats.unpacked, packCount);
  assert.equal(fs.readdirSync(kept).length, packCount, 'every bundled pack is kept and older ones are pruned');
  assert.deepEqual(fs.readdirSync(path.join(temporary, 'cache')), [], 'packs are moved, so they take no extra space');
  service.packedLessonImageSource(core[0]);
  fs.rmSync(path.join(temporary, 'cache'), { recursive: true });
  for (const name of [core[0], core.at(-1)]) {
    const bytes = fs.readFileSync(fileURLToPath(service.packedLessonImageSource(name).uri));
    assert.equal(digest(bytes), index.images[name].sha256);
  }
  assert.deepEqual(breadcrumbs, []);
});

test('a kept pack is reused on the next launch, and one that cannot be kept still opens the app', async t => {
  const first = runtime(t, { unpackToCache: true });
  const [key, pack] = Object.entries(index.packs).find(([, entry]) => bundled(entry));
  const store = path.join(first.temporary, 'document', 'spanglish-content-v1', 'bundled-packs');
  fs.mkdirSync(store, { recursive: true });
  fs.copyFileSync(path.join(mobile, 'assets/lesson-image-packs', pack.file), path.join(store, `${pack.sha256}.bin`));
  await first.service.preparePackedLessonImages();
  assert.equal(first.stats.unpacked, Object.values(index.packs).filter(bundled).length - 1, `${key} is not unpacked again`);

  const blocked = runtime(t, { unpackToCache: true });
  fs.mkdirSync(path.join(blocked.temporary, 'document'));
  fs.writeFileSync(path.join(blocked.temporary, 'document', 'spanglish-content-v1'), 'not a folder');
  await blocked.service.preparePackedLessonImages();
  const name = Object.keys(index.images).find(image => bundled(index.packs[index.images[image].pack]));
  assert.ok(fs.existsSync(fileURLToPath(blocked.service.packedLessonImageSource(name).uri)));
  assert.ok(blocked.breadcrumbs.includes('bundled_pack_keep_failed'));
});
