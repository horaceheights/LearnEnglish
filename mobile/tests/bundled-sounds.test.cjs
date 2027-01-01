const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

// Galaxy Tab S6 Lite, 2026-12-24: Android emptied the cache of a full tablet and the
// right/wrong sounds went silent, because Expo still believed its copies were there.
const mobile = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(mobile, 'src/bundledSounds.ts'), 'utf8');
const listed = [...source.matchAll(/require\('\.\.\/assets\/sfx\/([^']+)'\)/g)].map(match => match[1]);
// The recorded words travel in packs that are kept the same way.
const wordPack = 'word-audio-0.bin', kept = [...listed, wordPack];
const md5 = bytes => crypto.createHash('md5').update(bytes).digest('hex');
const STORE = 'file:///document/spanglish-content-v1/bundled-sounds';

/** One launch of the app: fresh Expo assets over the files already on the device. */
function launch(files, { installedByUpdate = false, purges = 0 } = {}) {
  const breadcrumbs = [];
  const assets = new Map();
  const state = { copies: 0, purges };
  class Entry {
    constructor(...parts) { this.uri = parts.map(part => part.uri ?? part).join('/'); }
    get name() { return this.uri.split('/').at(-1); }
  }
  class File extends Entry {
    get exists() { return files.has(this.uri); }
    get md5() { return this.exists ? md5(files.get(this.uri)) : null; }
    delete() { files.delete(this.uri); }
    moveSync(destination) {
      if (!this.exists) throw new Error('NoSuchFileException');
      files.set(destination.uri, files.get(this.uri)); files.delete(this.uri); this.uri = destination.uri;
    }
  }
  class Directory extends Entry {
    get exists() { return this.list().length > 0; }
    create() {}
    list() { return [...files.keys()].filter(key => key.startsWith(`${this.uri}/`)).map(key => new File(key)); }
  }
  const fromModule = name => {
    if (!assets.has(name)) {
      const bytes = name === wordPack ? Buffer.from('words') : fs.readFileSync(path.join(mobile, 'assets/sfx', name));
      const hash = md5(bytes);
      const updateUri = `file:///data/.expo-internal/${hash}`;
      assets.set(name, {
        hash, type: 'mp3', downloaded: installedByUpdate, localUri: installedByUpdate ? updateUri : null,
        async downloadAsync() {
          if (this.downloaded) return this;
          this.localUri = `file:///cache/ExponentAsset-${hash}.mp3`;
          this.downloaded = true;
          state.copies++;
          if (state.purges > 0) state.purges--; else files.set(this.localUri, bytes);
          return this;
        },
      });
    }
    return assets.get(name);
  };
  const dependencies = {
    'expo-asset': { Asset: { fromModule } },
    'expo-file-system': { File, Directory, Paths: { document: 'file:///document' } },
    './courseContent': { excludeStoreFromBackup() {} },
    './wordAudioPacks': { WORD_AUDIO_PACKS: { 0: wordPack } },
    './diagnostics': { addDiagnosticBreadcrumb: name => breadcrumbs.push(name) },
  };
  const exports = {};
  vm.runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, {
    exports,
    require: name => {
      if (name.startsWith('../assets/sfx/')) return path.basename(name);
      assert.ok(Object.hasOwn(dependencies, name), `Unexpected dependency: ${name}`);
      return dependencies[name];
    },
  });
  return { ...exports, state, breadcrumbs, asset: fromModule };
}

test('every short sound the app plays is kept', () => {
  const used = new Set();
  const visit = directory => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) visit(file);
      else if (/\.tsx?$/.test(entry.name) && entry.name !== 'bundledSounds.ts') {
        for (const match of fs.readFileSync(file, 'utf8').matchAll(/assets\/sfx\/([^']+\.mp3)'\)/g)) used.add(match[1]);
      }
    }
  };
  visit(path.join(mobile, 'src'));
  assert.deepEqual([...listed].sort(), [...used].sort());
});

test('sounds survive Android emptying the cache, and the next launch reuses them', async () => {
  const files = new Map([[`${STORE}/older-version.mp3`, Buffer.from('old')]]);
  const first = launch(files);
  await first.keepBundledSounds();
  for (const key of [...files.keys()]) if (key.startsWith('file:///cache/')) files.delete(key);
  for (const name of kept) assert.ok(files.has(first.asset(name).localUri), name);
  assert.equal(files.size, kept.length, 'older sounds are deleted');
  const next = launch(files);
  await next.keepBundledSounds();
  assert.equal(next.state.copies, 0);
  for (const name of kept) assert.ok(files.has(next.asset(name).localUri), name);
});

test('a copy deleted before it is moved is copied again', async () => {
  const files = new Map();
  const app = launch(files, { purges: 2 });
  await app.keepBundledSounds();
  for (const name of kept) assert.ok(files.has(app.asset(name).localUri), name);
  assert.deepEqual(app.breadcrumbs, []);
});

test('a sound that cannot be kept never fails the start, and the lesson may copy it again', async () => {
  const app = launch(new Map(), { purges: Infinity });
  await app.keepBundledSounds();
  assert.ok(app.breadcrumbs.includes('bundled_sound_keep_failed'));
  assert.equal(app.asset(listed[0]).downloaded, false);
});

test('sounds installed by an update stay where they are', async () => {
  const files = new Map();
  const app = launch(files, { installedByUpdate: true });
  await app.keepBundledSounds();
  assert.equal(files.size, 0);
  assert.match(app.asset(listed[0]).localUri, /\.expo-internal/);
});
