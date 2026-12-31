const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');
const { prepareWordAudioPacks } = require('../scripts/prepare-word-audio-packs.cjs');

// 819 separate recordings broke Expo's limit of 1,000 files per update (2026-12-31).
const mobile = path.resolve(__dirname, '..');
const index = prepareWordAudioPacks(mobile);
const md5 = bytes => crypto.createHash('md5').update(bytes).digest('hex');
const packBytes = key => fs.readFileSync(path.join(mobile, 'assets/word-audio-packs', `word-audio-${key}.bin`));

/** The production reader over a pretend device whose files are `files`. */
function device(files = new Map()) {
  const state = { copies: 0 };
  class File {
    constructor(...parts) { this.uri = parts.map(part => part.uri ?? part).join('/'); }
    get exists() { return files.has(this.uri); }
    get size() { return files.get(this.uri)?.length ?? 0; }
    get md5() { return this.exists ? md5(files.get(this.uri)) : null; }
    write(bytes) { files.set(this.uri, Buffer.from(bytes)); }
    delete() { files.delete(this.uri); }
    moveSync(to) { files.set(to.uri, files.get(this.uri)); files.delete(this.uri); this.uri = to.uri; }
    open() {
      if (!this.exists) throw new Error('ENOENT');
      const bytes = files.get(this.uri);
      return { offset: 0, readBytes(size) { return bytes.subarray(this.offset, this.offset + size); }, close() {} };
    }
  }
  class Directory { constructor(...parts) { this.uri = parts.map(part => part.uri ?? part).join('/'); } create() {} }
  const assets = {};
  const fromModule = key => assets[key] ??= { downloaded: false, localUri: null, async downloadAsync() {
    if (this.downloaded) return;
    state.copies += 1; this.localUri = `file:///pack-${key}`; files.set(this.localUri, packBytes(key)); this.downloaded = true;
  } };
  const packs = Object.fromEntries(Object.keys(index.packs).map(key => [key, key]));
  const dependencies = { 'expo-asset': { Asset: { fromModule } }, 'expo-file-system': { Directory, File, FileMode: { ReadOnly: 'r' }, Paths: { cache: 'file:///cache' } },
    './bundledSounds': { keepBundledSounds: async () => {} }, './generated/word-audio-packs.json': index, './wordAudioPacks': { WORD_AUDIO_PACKS: packs } };
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(mobile, 'src/wordAudio.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText,
  { exports, require: name => { assert.ok(dependencies[name], `Unexpected dependency: ${name}`); return dependencies[name]; } });
  return { ...exports, files, state };
}

test('the app gets a few packs, not one file per word', () => {
  const table = fs.readFileSync(path.join(mobile, 'src/wordAudioPacks.ts'), 'utf8');
  assert.equal([...table.matchAll(/require\(/g)].length, Object.keys(index.packs).length);
  assert.ok(Object.keys(index.packs).length <= 16);
  for (const file of fs.readdirSync(path.join(mobile, 'src'), { recursive: true })) {
    if (/\.tsx?$/.test(file)) assert.doesNotMatch(fs.readFileSync(path.join(mobile, 'src', file), 'utf8'), /assets\/word-audio\/.*\.mp3/, file);
  }
});

test('every word comes out of its pack exactly as it was recorded', async () => {
  const app = device();
  for (const [word, clip] of Object.entries(index.words)) {
    assert.ok(app.hasWordAudio(word));
    const { uri } = await app.wordAudioSource(word);
    assert.ok(uri.endsWith('.mp3') && app.files.get(uri).equals(fs.readFileSync(path.join(mobile, 'assets/word-audio', clip.file))), word);
  }
  assert.equal(app.state.copies, Object.keys(index.packs).length);
  assert.ok(![...app.files.keys()].some(name => name.endsWith('.partial')));
  assert.equal(app.hasWordAudio('constructor'), false);
});

test('a word plays again after Android empties the cache or damages its copy', async () => {
  const app = device();
  const { uri } = await app.wordAudioSource('boy');
  const good = app.files.get(uri);
  app.files.set(uri, Buffer.alloc(good.length));
  await app.wordAudioSource('boy');
  assert.ok(app.files.get(uri).equals(good), 'a damaged copy is replaced');
  app.files.clear();
  await app.wordAudioSource('boy');
  assert.ok(app.files.get(uri).equals(good), 'the pack itself is copied again');
});
