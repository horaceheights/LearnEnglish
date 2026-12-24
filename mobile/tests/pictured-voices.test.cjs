// Who speaks, in every course (user report, 2026-12-24): German 3.1 played a man for Ana's
// "Guten Morgen." and a woman for Luis's "Tschüss.", with no bubble. The translated courses had
// alternated their two teachers without looking at the photo, and the review that protects this
// only read English. These checks need no language rules: they compare the exported clips with the
// reviewed photo registry and with the English courses.
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const read = file => JSON.parse(fs.readFileSync(path.join(__dirname, '../src', file), 'utf8'));
const courses = read('generated/all-courses.json');
const talkers = read('photoTalkers.json').photos;
const registry = read('photoSpeakers.json').photos;

const WOMEN = ['ana', 'sofia', 'female-character'];
const MEN = ['luis', 'diego', 'male-character'];
const pictured = role => WOMEN.includes(role) || MEN.includes(role);
// Every male course voice is a co-teacher; every other course voice is a woman's.
const sex = role => (MEN.includes(role) || /(^|-)co-teacher$/.test(role) ? 'man' : 'woman');
const translated = lesson => /^(?!a1|a2)[a-z]{2}-a\d/.test(lesson.id);
const plain = text => (text || '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim();
const clips = function* () {
  for (const lesson of courses) for (const card of lesson.cards) for (const clip of card.audio_assets || []) yield { lesson, card, clip };
};

test('a pictured person is never read by the other sex, in any course or mission', () => {
  const wrong = [];
  let checked = 0;
  for (const { lesson, card, clip } of clips()) {
    const people = Object.entries(talkers[clip.image_ref] || {}).filter(([, said]) => said.includes(clip.text)).map(([role]) => role);
    if (!people.length) continue;
    checked++;
    if (!people.some(role => sex(role) === sex(clip.speaker_role))) wrong.push(`${lesson.id} ${card.slide_id} ${clip.purpose}: "${clip.text}" is ${people}'s line, read by ${clip.speaker_role}`);
  }
  assert.deepEqual(wrong, []);
  assert.ok(checked > 10000, `${checked} clips checked`);
});

test('a translated line has the voice and the bubble its English twin has', () => {
  // The same photos with the same English sentence: who says it in the English courses?
  const key = (urls, text) => `${urls.join(' ')}|${plain(text)}`;
  const spoken = card => {
    const turns = card.audio_turns?.length ? card.audio_turns : null;
    const get = purpose => (card.audio_assets || []).find(clip => clip.purpose === purpose);
    // A card with a separate answer line translates that line, not its question.
    const list = turns ? turns.map((_, i) => get(`prompt-turn-${i + 1}`)) : [get('answer') || get('prompt')];
    return list.every(Boolean) ? list : null;
  };
  const twins = new Map();
  for (const lesson of courses.filter(item => !translated(item))) for (const card of lesson.cards) {
    const list = spoken(card);
    if (!list) continue;
    const id = key(list.map(clip => clip.image_ref), list.map(clip => clip.text).join(' '));
    twins.set(id, [...(twins.get(id) || []), list]);
  }
  const wrong = [];
  let checked = 0;
  for (const lesson of courses.filter(translated)) for (const card of lesson.cards) {
    const list = spoken(card);
    const english = list && twins.get(key(list.map(clip => clip.image_ref), card.spanish_translation));
    if (!english) continue;
    list.forEach((clip, i) => {
      const roles = english.map(twin => twin[i].speaker_role);
      if (!roles.every(role => pictured(role) && registry[clip.image_ref]?.anchors[role])) return;
      if (new Set(roles.map(sex)).size !== 1) return;
      checked++;
      const where = `${lesson.id} ${card.slide_id} turn ${i + 1}: "${clip.text}" is ${roles[0]}'s line in English`;
      if (sex(clip.speaker_role) !== sex(roles[0])) wrong.push(`${where}, read by ${clip.speaker_role}`);
      const said = Object.entries(talkers[clip.image_ref] || {}).some(([role, lines]) => sex(role) === sex(roles[0]) && lines.includes(clip.text));
      if (!said && !card.mission_game) wrong.push(`${where}, missing from photoTalkers.json, so it shows no bubble`);
    });
  }
  assert.deepEqual(wrong, []);
  assert.ok(checked > 1000, `${checked} lines checked`);
});

test('a course that teaches another language never falls back to an English narrator', () => {
  const wrong = [];
  for (const { lesson, card, clip } of clips()) {
    if (!translated(lesson) || clip.purpose === 'mission-intro') continue;
    if (!clip.speaker_role.startsWith(`${lesson.id.slice(0, 2)}-`)) wrong.push(`${lesson.id} ${card.slide_id} ${clip.purpose}: "${clip.text}" read by ${clip.speaker_role}`);
  }
  assert.deepEqual(wrong, []);
});

test('the right answer repeats the words the card plays', () => {
  // Spanish, French and Italian 7.14 played "Estoy cansado." and marked "Estoy cansada." as right;
  // 3.15 asked for "Esta es nuestra casa." and answered "Esa es nuestra casa.".
  const wrong = [];
  for (const lesson of courses.filter(translated)) for (const card of lesson.cards) {
    const sameLine = card.stage === 'Listen' || (card.stage === 'Recognize' && !card.answer_audio_text && !card.audio_turns?.length);
    if (!sameLine || !card.audio_text || card.mission_game) continue;
    const answer = (card.options || []).find(option => option.id === card.correct_option_id)?.label;
    if (answer && !plain(card.audio_text).includes(plain(answer))) wrong.push(`${lesson.id} ${card.slide_id}: plays "${card.audio_text}", answer "${answer}"`);
  }
  assert.deepEqual(wrong, []);
});
