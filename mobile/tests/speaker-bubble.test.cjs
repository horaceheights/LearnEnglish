// The speaker bubble (user decisions, 2026-11-12, 2026-11-28 and 2026-12-21): an orange voice bubble
// beside the pictured person who is talking, over the empty side, never on a head. These checks
// pin the shared rules, the crop geometry, the reviewed registry and both clients.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.join(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const registry = JSON.parse(read('mobile/src/photoSpeakers.json'));
const talkers = JSON.parse(read('mobile/src/photoTalkers.json'));
const mod = { exports: {} };
new Function('exports', 'module', 'require', ts.transpileModule(read('mobile/src/speakerBubble.ts'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText)(mod.exports, mod, request => {
  assert.ok(['./photoSpeakers.json', './photoTalkers.json'].includes(request), request);
  return request === './photoSpeakers.json' ? registry : talkers;
});
const { BUBBLE_BARS, bubbleLayout, bubbleTail, cardHasPicturedLine, clipSpeaker, lineSpeaker, optionSpeaker, picturedVoice, turnSpeaker, speakerAnchor, CAST_SPEAKERS, PICTURED_SPEAKERS } = mod.exports;

const courses = JSON.parse(read('mobile/src/generated/all-courses.json'));
// Lessons whose photos have been reviewed for the bubble. A rebuilt lesson joins this list when its
// photos are registered (docs/product/new-content-engine.md). A1 and A2 are checked card by card below:
// every photo shown with a pictured person's line is registered.
// The 1.13, 2.15, 3.16 and 7.15 missions keep their own markers and draw no bubble.
const REGISTERED_LESSONS = [
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => `a1plus-unit-1-lesson-1-${n}`),
  ...Array.from({ length: 14 }, (_, i) => `a1plus-unit-2-lesson-2-${i + 1}`),
  ...Array.from({ length: 15 }, (_, i) => `a1plus-unit-3-lesson-3-${i + 1}`),
  ...Array.from({ length: 16 }, (_, i) => `a1plus-unit-4-lesson-4-${i + 1}`),
  ...Array.from({ length: 15 }, (_, i) => `a1plus-unit-5-lesson-5-${i + 1}`),
  ...Array.from({ length: 14 }, (_, i) => `a1plus-unit-6-lesson-6-${i + 1}`),
  ...Array.from({ length: 14 }, (_, i) => `a1plus-unit-7-lesson-7-${i + 1}`),
];
const lessons = courses.filter(lesson => REGISTERED_LESSONS.includes(lesson.id));
const cardImages = card => [card.prompt_image_url, ...(card.options || []).map(option => option.image_url),
  ...['audio_turns', 'answer_audio_turns', 'success_audio_turns'].flatMap(key => (card[key] || []).map(turn => turn.image_url))]
  .filter(Boolean);
const g05 = Object.keys(registry.photos).find(url => url.includes('a1plus-unit-1-g05-'));

const overlaps = (layout, box) => layout.left < box[2] && layout.left + layout.size > box[0]
  && layout.top < box[3] && layout.top + layout.height > box[1];
// Phone frames: the full-width photo, a stacked pair, the 4:5 grid cell; and the web photo.
const FRAMES = [[330, 220], [245, 163], [150, 188], [600, 400]];
const photoBox = (box, width, height) => {
  const photoHeight = Math.max(width / 1.5, height);
  const photoWidth = photoHeight * 1.5;
  return [0, 1, 2, 3].map(i => (i % 2 ? (height - photoHeight) / 2 + box[i] * photoHeight : (width - photoWidth) / 2 + box[i] * photoWidth));
};

test('the bubble follows the centred cover crop and hides a crown that is cropped away', () => {
  // A photo reviewed for above (a flag on either side): the tail ends just above the crown.
  const full = bubbleLayout({ x: 0.5, y: 0.3, head: [0.44, 0.3, 0.56, 0.52], side: 'above' }, 300, 200);
  assert.equal(full.side, 'above');
  assert.ok(Math.abs(full.left + full.tailX - 150) < 1);
  assert.ok(full.top + full.height + full.pointer <= 60 && full.top + full.height + full.pointer > 50);
  // A 4:5 grid cell keeps only the middle 53% of the width.
  assert.equal(bubbleLayout({ x: 0.2, y: 0.2 }, 160, 200), null);
  assert.equal(bubbleLayout({ x: 0.8, y: 0.2 }, 160, 200), null);
  const cell = bubbleLayout({ x: 0.5, y: 0.2 }, 160, 200);
  assert.ok(cell && cell.side === 'right' && cell.left >= 0.5 * 160 + 0.07 * 300 && cell.left + cell.size <= 158);
  assert.equal(bubbleLayout({ x: 0.5, y: 0.5 }, 0, 0), null);
  assert.equal(bubbleLayout(null, 300, 200), null);
});

test('the bubble sits on the reviewed empty side of the head, with its tail toward the talker', () => {
  const head = [0.44, 0.3, 0.56, 0.52];
  for (const side of ['left', 'right']) {
    const layout = bubbleLayout({ x: 0.5, y: 0.3, head, side, cy: 0.35 }, 330, 220);
    assert.equal(layout.side, side, 'beside the head even when there is room above it');
    assert.ok(Math.abs(layout.top + layout.height / 2 - 0.35 * 220) < 1);
    const { tip } = bubbleTail(layout);
    const x = layout.left + tip.x;
    // The tip leaves the body toward the head and stops short of it.
    if (side === 'right') assert.ok(tip.x < 0 && x > 0.56 * 330);
    else assert.ok(tip.x > layout.size && x < 0.44 * 330);
  }
  // No room on the reviewed side of a narrow cell: the other side, not above.
  assert.equal(bubbleLayout({ x: 0.68, y: 0.3, head: [0.62, 0.3, 0.74, 0.5], side: 'right', cy: 0.35 }, 150, 188).side, 'left');
  // Every bubble keeps readable bars unless no place fits it at that size.
  assert.ok(bubbleLayout({ x: 0.5, y: 0.3, head, side: 'left', cy: 0.35 }, 245, 163).size >= 28);
});

test('the bubble never covers a head: it changes side before that, and goes under the chin last', () => {
  // With no reviewed side, the side nearer the frame edge.
  const head = [0.55, 0.05, 0.67, 0.3];
  const beside = bubbleLayout({ x: 0.61, y: 0.05, head }, 300, 200);
  assert.equal(beside.side, 'right');
  assert.ok(beside.left >= 0.67 * 300 + beside.pointer && beside.top >= 2);
  assert.equal(bubbleLayout({ x: 0.39, y: 0.05, head: [0.33, 0.05, 0.45, 0.3] }, 300, 200).side, 'left');
  // A second head on that side sends it to the other side.
  assert.equal(bubbleLayout({ x: 0.61, y: 0.05, head, avoid: [[0.7, 0.05, 0.82, 0.3]] }, 300, 200).side, 'left');
  // Heads on both sides (Ana between her sisters): under the speaker's chin, pointing up.
  const between = bubbleLayout({ x: 0.61, y: 0.05, head, avoid: [[0.7, 0.05, 0.82, 0.3], [0.4, 0.05, 0.52, 0.3]] }, 300, 200);
  assert.equal(between.side, 'below');
  assert.ok(between.top >= 0.3 * 200 + between.pointer);
  assert.ok(bubbleTail(between).tip.y < 0, 'its tail points up');
  // Every registered bubble, in every frame the clients draw: inside the frame, off the speaker's
  // head and off every other head, and present whenever the crown is visible.
  let drawn = 0;
  for (const [url, photo] of Object.entries(registry.photos)) for (const [role, anchor] of Object.entries(photo.anchors)) {
    for (const [width, height] of FRAMES) {
      const layout = bubbleLayout(anchor, width, height);
      const [crownX] = photoBox([anchor.x, anchor.y, anchor.x, anchor.y], width, height);
      const where = `${url} ${role} ${width}x${height}`;
      if (!layout) { assert.ok(crownX < 0 || crownX > width, `${where}: no place for the bubble`); continue; }
      drawn++;
      assert.ok(layout.left >= 2 && layout.top >= 2 && layout.left + layout.size <= width - 2 && layout.top + layout.height <= height - 2, where);
      assert.ok(layout.size >= 16, where);
      for (const box of [anchor.head, ...(anchor.avoid || [])]) assert.ok(!overlaps(layout, photoBox(box, width, height)), `${where}: the bubble covers a head`);
    }
  }
  assert.ok(drawn > 900);
});

test('only a pictured person who is talking gets a bubble, never narration or a mission', () => {
  assert.deepEqual([...CAST_SPEAKERS], ['ana', 'luis', 'sofia', 'diego']);
  assert.ok(speakerAnchor(g05, 'luis'));
  for (const role of ['teacher', 'co-teacher', 'male-character', null, undefined]) assert.equal(speakerAnchor(g05, role), null);
  // Ana is not in Luis's photo.
  assert.equal(speakerAnchor(g05, 'ana'), null);
  // A person alone in the photo is marked too, so their line is told apart from narration
  // (2026-11-28); another person's line about them (*Where does Luis go?*) marks no one.
  const single = Object.keys(registry.photos).find(url => url.includes('a1plus-unit-1-q01-'));
  assert.equal(registry.photos[single].people, 1);
  assert.ok(speakerAnchor(single, 'luis'), 'Luis alone, saying his own line');
  for (const role of ['ana', 'diego', 'teacher', 'co-teacher', null]) assert.equal(speakerAnchor(single, role), null);
  assert.equal(speakerAnchor('/lesson-assets/unregistered.webp', 'luis'), null);

  const card = { stage: 'Recognize', audio_speaker: null, answer_audio_speaker: 'luis' };
  assert.equal(lineSpeaker(card, null), 'luis');
  assert.equal(lineSpeaker({ ...card, audio_speaker: 'co-teacher' }, null), 'co-teacher');
  assert.equal(lineSpeaker(card, { speaker_role: 'ana' }), 'ana', 'the turn that is playing names the speaker');
  for (const mission of [{ ...card, mission_game: { kind: 'voice-gate' } }, { ...card, interaction_type: 'mission-decision' }]) {
    assert.equal(lineSpeaker(mission, null), null);
    assert.equal(cardHasPicturedLine(mission), false);
  }
});

test('each photo in a picture choice marks its own speaker, so a bubble never singles out the answer', () => {
  const choice = { stage: 'Listen', audio_turns: [{ speaker_role: 'ana' }, { speaker_role: 'diego' }] };
  assert.equal(cardHasPicturedLine(choice), true);
  assert.equal(optionSpeaker(choice, g05), 'luis');
  assert.equal(optionSpeaker({ stage: 'Recognize', audio_speaker: 'co-teacher' }, g05), null, 'narration marks no one');
  // A1+ 1.5 R9 *I have one brother.*: Diego's, Ana's and Luis's photos each mark their own speaker.
  const r9 = lessons.find(l => l.id === 'a1plus-unit-1-lesson-1-5').cards.find(c => c.slide_id === 'R9');
  const marked = r9.options.map(option => optionSpeaker(r9, option.image_url));
  assert.deepEqual([...marked].sort(), ['ana', 'diego', 'luis']);
  for (const option of r9.options) assert.ok(speakerAnchor(option.image_url, optionSpeaker(r9, option.image_url)));
});

test('one-person photos in a picture choice mark their people only when a pictured person talks', () => {
  const alone = role => Object.keys(registry.photos).find(url => registry.photos[url].people === 1 && registry.photos[url].owner === role);
  const options = ['luis', 'ana', 'diego'].map(role => ({ image_url: alone(role) }));
  // Luis says *I drink coffee.*: every photo marks its person, so the bubble does not give the answer.
  const own = { stage: 'Recognize', answer_audio_speaker: 'luis', options };
  assert.deepEqual(options.map(option => optionSpeaker(own, option.image_url)), ['luis', 'ana', 'diego']);
  // Sofia asks about them: nobody in the photos is talking.
  const about = { stage: 'Recognize', audio_speaker: 'sofia', options };
  assert.deepEqual(options.map(option => optionSpeaker(about, option.image_url)), [null, null, null]);
  assert.deepEqual(options.map(option => optionSpeaker({ stage: 'Recognize', audio_speaker: 'co-teacher', options }, option.image_url)), [null, null, null]);
  // A1+ 1.8 R7 *I watch TV in the evening.*: the 4:5 cell crops Luis's head off his sofa photo, so
  // none of the four one-person photos is marked; three bubbles would point away from the fourth.
  const r7 = lessons.find(l => l.id === 'a1plus-unit-1-lesson-1-8').cards.find(c => c.slide_id === 'R7');
  assert.equal(r7.options.length, 4);
  assert.deepEqual(r7.options.map(option => optionSpeaker(r7, option.image_url)), [null, null, null, null]);
  // On its own card the same photo still marks Luis.
  const sofa = r7.options.map(option => option.image_url).find(url => url.includes('a1plus-unit-1-e03-'));
  assert.ok(speakerAnchor(sofa, 'luis'));
});

// User report, 2027-01-01: German 3.7 played Ana's "Ich komme aus Mexiko." and marked Luis, because
// her photo had been recorded as the one for his question "Woher kommst du?".
test('the photo that answers a picture choice marks a person who talks on the card, in every course', () => {
  const wrong = [];
  let checked = 0;
  for (const lesson of courses) for (const card of lesson.cards) {
    if ((card.options || []).length < 2) continue;
    const answer = card.options.find(option => option.id === card.correct_option_id)?.image_url;
    const marked = optionSpeaker(card, answer);
    if (!marked) continue;
    checked++;
    const lines = card.audio_turns?.length ? card.audio_turns : [{ speaker_role: card.audio_speaker, text: card.audio_text || card.answer_audio_text },
      { speaker_role: card.answer_audio_speaker || card.audio_speaker, text: card.answer_audio_text }];
    if (!lines.some(line => turnSpeaker(line, [answer]) === marked)) wrong.push(`${lesson.id} ${card.slide_id}: marks ${marked}`);
  }
  assert.deepEqual(wrong, []);
  assert.ok(checked > 800, `${checked} choices checked`);

  const find = (id, slide) => courses.find(lesson => lesson.id === id).cards.find(card => card.slide_id === slide);
  const mexico = '/lesson-assets/a1_scene_ana_mexico.webp';
  for (const course of ['de', 'es', 'fr', 'it', 'pt']) for (const slide of ['R5', 'A4', 'A5']) {
    assert.equal(optionSpeaker(find(`${course}-a1-unit-3-lesson-3-7`, slide), mexico), 'ana', `${course} 3.7 ${slide}`);
  }
  // A couple's *We eat rice for lunch.*: the bubbles follow the voice, on both photos.
  const rice = find('de-a1-unit-5-lesson-5-15', 'R6');
  assert.deepEqual(rice.options.map(option => optionSpeaker(rice, option.image_url)), ['male-character', 'male-character']);
  // Sofia, who is not in the photo, says *This is my friend Diego.*: no photo is marked.
  const friend = find('a1plus-unit-3-lesson-3-1', 'R7');
  assert.deepEqual(friend.options.map(option => optionSpeaker(friend, option.image_url)), [null, null, null]);
});

test('once a question is answered the bubble passes to the person who answers', () => {
  const wrong = [];
  let passed = 0;
  let silent = 0;
  for (const lesson of courses) for (const card of lesson.cards) {
    if (card.mission_game || card.audio_turns?.length || card.answer_audio_turns?.length || !card.prompt_image_url || !card.answer_audio_text) continue;
    const clip = (card.audio_assets || []).find(asset => asset.purpose === 'answer');
    if (!clip) continue;
    const place = role => speakerAnchor(card.prompt_image_url, role);
    const talking = clipSpeaker(card, clip.speaker_role, clip.text);
    if (place(lineSpeaker(card, null, true)) !== place(talking)) wrong.push(`${lesson.id} ${card.slide_id}: "${clip.text}"`);
    if (!card.audio_text) {
      if (place(lineSpeaker(card, null)) !== place(talking)) wrong.push(`${lesson.id} ${card.slide_id}: "${clip.text}" before the answer`);
      if (place(talking)) silent++;
    } else if (place(talking) && place(talking) !== place(lineSpeaker(card, null))) passed++;
  }
  assert.deepEqual(wrong, []);
  assert.ok(passed > 150 && silent > 150, `${passed} passed, ${silent} silent`);
  const bread = courses.find(lesson => lesson.id === 'es-a1-unit-5-lesson-5-15').cards.find(card => card.slide_id === 'R3');
  assert.deepEqual([lineSpeaker(bread, null), lineSpeaker(bread, null, true)], ['female-character', 'male-character']);
});

test('a picture choice marks every photo or none, in every course', () => {
  let marked = 0;
  for (const lesson of courses) for (const card of lesson.cards) {
    const options = (card.options || []).filter(option => option.image_url);
    if (options.length < 2) continue;
    const bubbles = options.filter(option => speakerAnchor(option.image_url, optionSpeaker(card, option.image_url)));
    assert.ok(bubbles.length === 0 || bubbles.length === options.length,
      `${lesson.id} ${card.slide_id}: ${bubbles.length} of ${options.length} photos carry a bubble`);
    if (bubbles.length) marked++;
  }
  assert.ok(marked > 200);
  // A photo with nobody in it, or one that is not reviewed, leaves the talker's photo unmarked too.
  const talker = Object.keys(registry.photos).find(url => registry.photos[url].owner === 'ana');
  const empty = Object.keys(registry.photos).find(url => registry.photos[url].people === 0);
  const choice = (...urls) => ({ stage: 'Recognize', answer_audio_speaker: 'ana', options: urls.map(image_url => ({ image_url })) });
  assert.equal(optionSpeaker(choice(talker, talker), talker), 'ana');
  assert.equal(optionSpeaker(choice(talker, empty), talker), null);
  assert.equal(optionSpeaker(choice(talker, '/lesson-assets/unregistered.webp'), talker), null);
});

test('people without a name are marked when they talk, and never when a voice only describes them', () => {
  assert.deepEqual([...PICTURED_SPEAKERS], [...CAST_SPEAKERS, 'male-character', 'female-character']);
  const find = text => Object.keys(registry.photos).find(url => registry.photos[url].observed.startsWith(text));
  // Two people take turns over one photo: each one's line marks that person.
  const bakery = find('An old baker (right) shows the bread');
  assert.ok(speakerAnchor(bakery, 'male-character').x > 0.6 && speakerAnchor(bakery, 'female-character').x < 0.4);
  // *The grandfather is happy.* and *Today is Friday.*: the voice is not in the photo.
  for (const url of [find('A happy grandfather'), find('A wall calendar with Friday')]) {
    for (const role of PICTURED_SPEAKERS) assert.equal(speakerAnchor(url, role), null);
  }
  const marked = Object.values(registry.photos).filter(photo => photo.anchors['male-character'] || photo.anchors['female-character']);
  assert.ok(marked.length > 150);
});

test('a line read by a course teacher marks the pictured person who says it, only in a voice that can be theirs', () => {
  const inCourses = new Set();
  for (const lesson of courses) for (const card of lesson.cards) {
    const photos = [card.prompt_image_url, ...(card.options || []).map(option => option.image_url)];
    for (const text of [card.audio_text, card.answer_audio_text]) for (const url of photos) inCourses.add(`${url}|${text}`);
    for (const turn of [...(card.audio_turns || []), ...(card.answer_audio_turns || [])]) {
      for (const url of turn.image_url ? [turn.image_url] : photos) inCourses.add(`${url}|${turn.text}`);
    }
    // The clips the app really plays: a one-word answer (*Sí.*) can be recorded from its option.
    for (const clip of card.audio_assets || []) inCourses.add(`${clip.image_ref}|${clip.text}`);
  }
  let lines = 0;
  for (const [url, people] of Object.entries(talkers.photos)) for (const [role, said] of Object.entries(people)) {
    assert.ok(speakerAnchor(url, role), `${url}: ${role} talks but has no reviewed place`);
    assert.ok(said.length && new Set(said).size === said.length, `${url} ${role}`);
    for (const text of said) { lines++; assert.ok(inCourses.has(`${url}|${text}`), `${url} ${role}: no card says ${text}`); }
  }
  assert.ok(lines > 2000);

  const [url, ana] = Object.entries(talkers.photos).map(([photo, people]) => [photo, people.ana]).find(([, said]) => said?.some(text => text.startsWith('Ich ')));
  const text = ana.find(line => line.startsWith('Ich '));
  assert.equal(picturedVoice('de-teacher', text, [url]), 'ana');
  assert.equal(picturedVoice(null, text, [url]), 'ana', 'a line with no authored speaker plays the teacher\'s voice');
  // A man's voice cannot be Ana's: he reads her line as the narrator. Neither can a line nobody says.
  assert.equal(picturedVoice('de-co-teacher', text, [url]), 'de-co-teacher');
  assert.equal(picturedVoice('de-teacher', 'Das ist Ana.', [url]), 'de-teacher');
  assert.equal(picturedVoice('de-teacher', text, ['/lesson-assets/unregistered.webp', null]), 'de-teacher');
  const card = { stage: 'Speak', audio_speaker: 'de-teacher', audio_text: text, prompt_image_url: url };
  assert.equal(lineSpeaker(card, null), 'ana');
  assert.equal(clipSpeaker(card, 'de-teacher', text), 'ana');
  assert.equal(turnSpeaker({ speaker_role: 'de-teacher', text, image_url: url }), 'ana');
  assert.equal(lineSpeaker({ ...card, mission_game: { kind: 'voice-gate' } }, null), null);

  // Every course shows the bubble, not only the English one.
  for (const course of ['de-a1-', 'es-a1-', 'fr-a1-', 'it-a1-', 'pt-a1-']) {
    const marked = courses.filter(lesson => lesson.id.startsWith(course)).flatMap(lesson => lesson.cards).filter(cardHasPicturedLine);
    assert.ok(marked.length > 900, `${course}: ${marked.length} cards`);
  }
});

test('every photo shown with a pictured person\'s line is registered', () => {
  let checked = 0;
  for (const lesson of courses) for (const card of lesson.cards) {
    if (!cardHasPicturedLine(card)) continue;
    // A turn's own photo belongs to whoever says that turn.
    const urls = [card.prompt_image_url, ...(card.options || []).map(option => option.image_url),
      ...['audio_turns', 'answer_audio_turns'].flatMap(key => (card[key] || []).filter(turn => PICTURED_SPEAKERS.includes(turnSpeaker(turn, [card.prompt_image_url]))).map(turn => turn.image_url))].filter(Boolean);
    for (const url of urls) { checked++; assert.ok(registry.photos[url], `${lesson.id} ${card.slide_id}: ${url} has no reviewed speakers`); }
  }
  assert.ok(checked > 1000);
  // A1 3.1: Ana says Hello and Luis answers in the same photo.
  const hello = Object.keys(registry.photos).filter(url => registry.photos[url].observed.startsWith('Ana (left) waves to Luis'));
  assert.ok(hello.length && hello.every(url => speakerAnchor(url, 'ana') && speakerAnchor(url, 'luis')));
});

test('A1+ 1.5 R10: the bubble shows that Luis, on the right, says This is my older brother.', () => {
  const r10 = lessons.find(l => l.id === 'a1plus-unit-1-lesson-1-5').cards.find(c => c.slide_id === 'R10');
  assert.equal(r10.prompt_image_url, g05);
  const anchor = speakerAnchor(r10.prompt_image_url, lineSpeaker(r10, null));
  assert.ok(anchor && anchor.x > 0.5, 'Luis stands on the right; his older brother on the left');
});

test('the registry is reviewed, bound to the exact runtime images and covers every registered lesson photo', () => {
  assert.equal(registry.version, 2);
  for (const [url, photo] of Object.entries(registry.photos)) {
    assert.match(url, /^\/lesson-assets\/[^/]+\.webp$/);
    const file = path.join(root, 'Lessons/Lesson1/images', url.slice('/lesson-assets/'.length));
    assert.ok(fs.existsSync(file), url);
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'), photo.sha256, `${url} changed: review its speakers again`);
    // A photo with no person (1.12's dog) records people 0: nobody in it can talk.
    assert.ok(Number.isInteger(photo.people) && photo.people >= 0, url);
    assert.ok(photo.observed.length >= 20, url);
    const box = value => Array.isArray(value) && value.length === 4 && value.every(n => n > 0 && n < 1) && value[0] < value[2] && value[1] < value[3];
    for (const [role, anchor] of Object.entries(photo.anchors)) {
      assert.ok(PICTURED_SPEAKERS.includes(role), `${url} ${role}`);
      assert.ok(anchor.x > 0 && anchor.x < 1 && anchor.y > 0 && anchor.y < 1, `${url} ${role}`);
      // The measured head holds the crown, so a bubble that clears the box clears the head.
      assert.ok(box(anchor.head), `${url} ${role}: the head is not measured`);
      assert.ok(anchor.head[0] < anchor.x && anchor.x < anchor.head[2] && anchor.head[1] <= anchor.y && anchor.y < anchor.head[3], `${url} ${role}`);
      for (const other of anchor.avoid || []) assert.ok(box(other), `${url} ${role}`);
      // The reviewed side, unless people stand too close on both sides.
      if (anchor.side === undefined) assert.ok(anchor.avoid?.length, `${url} ${role}: no reviewed side`);
      else assert.ok(['left', 'right', 'above'].includes(anchor.side), `${url} ${role}`);
      if (anchor.side === 'left' || anchor.side === 'right') assert.ok(anchor.cy > 0 && anchor.cy < 1, `${url} ${role}`);
    }
    if (photo.people === 0) assert.deepEqual([photo.owner, photo.anchors], [null, {}], url);
    // A photo of one person marks that person when they are a cast member.
    if (photo.people === 1) assert.deepEqual(Object.keys(photo.anchors), photo.owner ? [photo.owner] : [], url);
    if (photo.owner) assert.ok(photo.anchors[photo.owner], `${url}: the owner needs an anchor`);
  }
  const used = new Set(lessons.flatMap(lesson => lesson.cards.flatMap(cardImages)));
  assert.equal(lessons.length, REGISTERED_LESSONS.length);
  for (const url of used) assert.ok(registry.photos[url], `${url} has no reviewed speakers`);
});

test('a bubble on a four-picture grid card never points outside the centred 4:5 crop', () => {
  let checked = 0;
  for (const lesson of lessons) for (const card of lesson.cards) {
    if ((card.options || []).filter(option => option.image_url).length !== 4) continue;
    for (const option of card.options) {
      const anchor = speakerAnchor(option.image_url, optionSpeaker(card, option.image_url));
      if (!anchor) continue;
      checked++;
      assert.ok(anchor.x > 0.2333 && anchor.x < 0.7667, `${lesson.id} ${card.slide_id} ${option.image_url}`);
    }
  }
  assert.ok(checked > 0);
});

test('both clients draw the bubble from the shared rules, never as an image', () => {
  const option = read('mobile/src/components/OptionMediaImage.tsx');
  assert.match(option, /<SpeakerBubble anchor=\{speakerAnchor\(imageUrl, speakerRole\)\} speaking=\{speaking\} visible=\{visible\} \/>/);
  const bubble = read('mobile/src/components/SpeakerBubble.tsx');
  assert.doesNotMatch(bubble, /import \{[^}]*\bImage\b[^}]*\} from 'react-native'/, 'teaching-photo-slot counts one Image per photo');
  assert.doesNotMatch(bubble, /<Image\b/);
  // The bubble stays still; its sound bars rise and fall while the person talks, unless the phone
  // asks for reduced motion (2026-12-21).
  assert.doesNotMatch(bubble, /scale: pulse/);
  assert.match(bubble, /const moving = speaking && !reduceMotion;/);
  assert.match(bubble, /transform: \[\{ scaleY: moving \? barScale\(voice, bar\.phase\) : 1 \}\]/);
  assert.equal(BUBBLE_BARS.length, 5);
  assert.match(bubble, /Animated\.loop\(Animated\.timing\(voice,/);
  assert.match(bubble, /pointerEvents="none"/);
  const screen = read('mobile/src/screens/LessonScreen.tsx');
  assert.match(screen, /const visualSpeakerRole = currentCard \? lineSpeaker\(currentCard, activeVisualTurn, result === 'correct'\) : null;/);
  assert.match(screen, /setActiveClipSpeaker\(clipSpeaker\(card, asset\.speaker_role, text\)\);/);
  assert.match(read('mobile/src/components/PronunciationPractice.tsx'), /turnSpeaker\(audioTurns\?\.\[modelPlaylistStatus\.currentIndex\]\?\.turn, \[imageUrl\]\)/);
  const card = read('mobile/src/components/LessonCardView.tsx');
  assert.match(card, /speakerRole=\{card\.options\.length === 1 \? speakerRole : optionSpeaker\(card, option\.image_url\)\}/);
  // While a pictured person talks every picture choice moves, never one alone (2026-12-31).
  assert.equal((card.match(/\bspeaking=\{speaking\}/g) || []).length, 3, 'prompt photo, photo pair and picture choice');
  assert.doesNotMatch(card, /speaking=\{(?!speaking\})/);
  const web = read('frontend/components/LessonPlayer.js');
  assert.match(web, /import \{ lineSpeaker, optionSpeaker \} from '\.\.\/\.\.\/mobile\/src\/speakerBubble';/);
  assert.match(web, /const visualSpeakerRole = currentCard \? lineSpeaker\(currentCard, playingVisualTurn, lastResult === 'correct'\) : null;/);
  assert.match(web, /speakerRole=\{currentCard\.options\.length === 1 \? visualSpeakerRole : optionSpeaker\(currentCard, option\.image_url\)\}/);
  assert.equal((web.match(/<SpeakerBubble /g) || []).length, 2);
  assert.match(read('frontend/components/SentenceConstruction.js'), /<SpeakerBubble imageUrl=\{imageUrl\} speakerRole=\{speakerRole\} \/>/);
  const webBubble = read('frontend/components/SpeakerBubble.js');
  assert.match(webBubble, /from '\.\.\/\.\.\/mobile\/src\/speakerBubble'/);
  assert.match(webBubble, /data-side=\{layout\.side\}/);
  for (const source of [bubble, webBubble]) {
    assert.match(source, /const VOICE = '#e4572e';/);
    assert.match(source, /BUBBLE_BARS\.map\(/);
    assert.match(source, /bubbleTail\(layout\)/);
  }
});
