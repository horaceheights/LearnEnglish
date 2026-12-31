// Build-time only, like prepare-lesson-image-packs.cjs: an update may carry 1,000 files at
// most, so the word recordings travel in a few packs. The committed index pins exact bytes.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const md5 = bytes => crypto.createHash('md5').update(bytes).digest('hex');

/** `downloads` also builds the packs that are uploaded, not shipped: `node scripts/prepare-word-audio-packs.cjs --downloads`. */
function prepareWordAudioPacks(mobileRoot = path.resolve(__dirname, '..'), downloads = false) {
  const index = JSON.parse(fs.readFileSync(path.join(mobileRoot, 'src/generated/word-audio-packs.json'), 'utf8'));
  const output = path.join(mobileRoot, 'assets/word-audio-packs');
  fs.mkdirSync(output, { recursive: true });
  const expected = new Set();
  const clips = Object.values(index.words).flatMap(words => Object.values(words));
  for (const [key, pack] of Object.entries(index.packs)) {
    if (!pack.bundled && !downloads) continue;
    let offset = 0;
    const bytes = Buffer.concat(clips.filter(clip => clip.pack === key)
      .sort((a, b) => a.offset - b.offset).map(clip => {
        const recording = fs.readFileSync(path.join(mobileRoot, 'assets/word-audio', clip.file));
        if (clip.offset !== offset || clip.size !== recording.length || clip.md5 !== md5(recording)) {
          throw new Error(`Stale word audio index for ${clip.file}; run scripts/build_word_audio.py.`);
        }
        offset += recording.length;
        return recording;
      }));
    if (!bytes.length || bytes.length > (pack.bundled ? 8 : 12) * 1024 * 1024 || bytes.length !== pack.size || md5(bytes) !== pack.md5) {
      throw new Error(`Invalid word audio pack: ${key}`);
    }
    const name = `word-audio-${key}.bin`;
    expected.add(name);
    const destination = path.join(output, name);
    if (fs.existsSync(destination) && md5(fs.readFileSync(destination)) === pack.md5) continue;
    const temporary = `${destination}.${process.pid}.tmp`;
    try {
      fs.writeFileSync(temporary, bytes);
      fs.renameSync(temporary, destination);
    } finally {
      if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
    }
  }
  for (const file of fs.readdirSync(output)) {
    if (/^word-audio-.*\.bin$/.test(file) && !expected.has(file)) fs.unlinkSync(path.join(output, file));
  }
  return index;
}

if (require.main === module) {
  const downloads = process.argv.includes('--downloads');
  const index = prepareWordAudioPacks(undefined, downloads);
  const packs = Object.values(index.packs).filter(pack => pack.bundled || downloads);
  console.log(`Packed the recorded words of ${Object.keys(index.words).length} languages into ${packs.length} files.`);
}
module.exports = { prepareWordAudioPacks };
