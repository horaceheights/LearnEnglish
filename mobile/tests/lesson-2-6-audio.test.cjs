const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const mobileRoot = path.resolve(__dirname, '..');
const repositoryRoot = path.resolve(mobileRoot, '..');
const lesson = JSON.parse(fs.readFileSync(
  path.join(mobileRoot, 'src', 'generated', 'lesson-2-6-numbers-1-10.json'),
  'utf8',
));
const registry = JSON.parse(fs.readFileSync(
  path.join(repositoryRoot, 'backend', 'approved-course-audio', 'registry.json'),
  'utf8',
));
const approvedHash = '802f1c7d7e2d8a3e868f89f7d99fdb106f0f3b7fd4876cfe088634e4b9e9f432';

const standaloneOneCards = lesson.cards.filter(
  (card) => card.audio_text === 'One',
);
assert.deepEqual(
  standaloneOneCards.map((card) => card.stage),
  ['Learn', 'Recognize'],
  'Every standalone One slide must remain covered by the corrected take.',
);

const oneAssets = standaloneOneCards.flatMap((card) => card.audio_assets.filter(
  (asset) => asset.text === 'One',
));
// Since the 2026-09-24 reuse pass the standalone One is on its Learn and one Recognize card.
assert.equal(oneAssets.length, 4, 'The standalone One must own exactly four immutable assets.');
assert.equal(new Set(oneAssets.map((asset) => asset.id)).size, 4, 'Every One contract needs its own asset ID.');

const contractCounts = new Map();
for (const asset of oneAssets) {
  const contract = `${asset.speaker_role}|${asset.mode}|${asset.variant}`;
  contractCounts.set(contract, (contractCounts.get(contract) || 0) + 1);
  // Since 2026-12-21 every course clip, One included, is an ElevenLabs v4 recording.
  const take = registry.takes[registry.bindings[asset.id]?.take_id];
  assert.equal(take?.provenance.model_id, 'eleven_v4', `${asset.id} must play a v4 recording.`);
  assert.equal(take.text, 'One');
}
assert.deepEqual(
  Object.fromEntries([...contractCounts.entries()].sort()),
  {
    'answer|prompt|answer': 2,
    'teacher|prompt|prompt': 2,
  },
  'The standalone One must stay on its Learn and Recognize contracts.',
);

const approvedTake = registry.takes[approvedHash];
assert.ok(approvedTake, 'The earlier approved One take must remain in the registry as history.');
assert.equal(approvedTake.audio_sha256, approvedHash);
assert.equal(approvedTake.text, 'One');
assert.equal(approvedTake.bytes, 12_141);
assert.equal(approvedTake.provenance.source, 'reviewed-exact-audio-override');
assert.equal(approvedTake.provenance.provider, null, 'Unknown provider provenance must remain truthful.');
assert.equal(approvedTake.provenance.model_id, null, 'Unknown model provenance must remain truthful.');
assert.equal(approvedTake.provenance.voice_id, null, 'Unknown voice provenance must remain truthful.');
assert.equal(approvedTake.provenance.character_cost, null, 'The reviewed local override spent no API credits.');

const approvedTakePath = path.join(
  repositoryRoot,
  'backend',
  'approved-course-audio',
  approvedTake.file,
);
assert.ok(fs.existsSync(approvedTakePath), 'The persistent One take must exist in static storage.');
assert.equal(fs.statSync(approvedTakePath).size, 12_141, 'The persistent One take size changed.');
assert.equal(
  crypto.createHash('sha256').update(fs.readFileSync(approvedTakePath)).digest('hex'),
  approvedHash,
  'The persistent One take changed without review.',
);

console.log('Lesson 2.6 persistent One audio checks passed for all four immutable assets.');
