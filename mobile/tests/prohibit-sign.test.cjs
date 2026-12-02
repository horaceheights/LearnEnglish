// The prohibit sign (user decision, 2026-12-01): a line that tells someone not to do something gets
// a large, see-through red crossed circle over the forbidden action, never over a face, blinking with
// a two-blast buzzer that rings before the voice and never over it. These checks pin the rules, the
// reviewed photo registry, coverage of every rule line in every course, and the audio order.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.join(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const registry = JSON.parse(read('mobile/src/photoProhibitions.json'));
const speakers = JSON.parse(read('mobile/src/photoSpeakers.json'));
const mod = { exports: {} };
new Function('exports', 'module', 'require', ts.transpileModule(read('mobile/src/prohibitSign.ts'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText)(mod.exports, mod, request => {
  assert.equal(request, './photoProhibitions.json');
  return registry;
});
const { isProhibitionLine, learnProhibitSign, missionProhibitSign, RULE_BUZZ_HITS, PROHIBIT_LEAD_MS, LINE_SIGN } = mod.exports;
const courses = JSON.parse(read('mobile/src/generated/all-courses.json'));
const PHOTO_ASPECT = 3 / 2;

test('only real rules count as prohibitions, in English and Spanish', () => {
  for (const line of ["Don't swim in the lake.", "Don't use your phone.", 'Do not run.', 'No nades en el lago.',
    'No escribas en la pared.', 'No te sientes en la mesa.', 'No juegues fútbol aquí.', 'No comas en el salón.', '¡No uses tu teléfono!']) {
    assert.equal(isProhibitionLine(line), true, line);
  }
  // A reminder or a plain negative statement is not a rule: a crossed-out passport would say the opposite.
  for (const line of ["Don't forget your passport!", 'No me gusta la leche.', 'No quiero leche.', 'No son una familia.',
    'No puedes cruzar aquí.', 'No es un teléfono.', "It isn't a phone.", 'Sit down.', '', null]) {
    assert.equal(isProhibitionLine(line), false, String(line));
  }
});

test('the registry is reviewed, bound to the exact runtime images, and every sign stays inside its photo', () => {
  assert.equal(registry.version, 1);
  for (const [url, photo] of Object.entries(registry.photos)) {
    assert.match(url, /^\/lesson-assets\/[^/]+\.webp$/);
    const file = path.join(root, 'mobile/assets', url);
    assert.ok(fs.existsSync(file), url);
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'), photo.sha256,
      `${url} changed: place its prohibit signs again`);
    assert.ok(photo.observed.length >= 20, url);
    assert.ok(Object.keys(photo.signs).length > 0, url);
    for (const [key, sign] of Object.entries(photo.signs)) {
      // Large enough to read as a sign, small enough to leave the scene readable.
      assert.ok(sign.r >= 0.035 && sign.r <= 0.12, `${url} ${key} radius`);
      assert.ok(sign.x - sign.r >= 0 && sign.x + sign.r <= 1, `${url} ${key} leaves the photo sideways`);
      assert.ok(sign.y - sign.r * PHOTO_ASPECT >= 0 && sign.y + sign.r * PHOTO_ASPECT <= 1, `${url} ${key} leaves the photo`);
    }
  }
});

// Distance in the photo's own proportions, measured in units of its width.
const distance = (sign, point) => Math.hypot(sign.x - point.x, (sign.y - point.y) / PHOTO_ASPECT);

test('every rule line on a Learn photo or a mission clue gets its sign, in every course', () => {
  const learn = [];
  const mission = [];
  for (const lesson of courses) {
    for (const card of lesson.cards) {
      const line = card.audio_text || card.answer_audio_text || card.prompt;
      if (!card.mission_game && card.stage === 'Learn' && card.options?.length === 1 && isProhibitionLine(line)) {
        const sign = learnProhibitSign(card);
        assert.ok(sign, `${lesson.id} ${card.slide_id}: "${line}" needs a reviewed prohibit sign in photoProhibitions.json`);
        learn.push(`${lesson.id} ${card.slide_id}`);
        // The sign never covers the speaker bubble's head.
        for (const anchor of Object.values(speakers.photos[sign.imageUrl]?.anchors ?? {})) {
          assert.ok(distance(sign.anchor, anchor) > sign.anchor.r, `${lesson.id} ${card.slide_id}: the sign covers a head`);
        }
      }
      for (const cue of card.mission_game?.cues ?? []) {
        if (!isProhibitionLine(cue.text)) continue;
        const sign = missionProhibitSign(card, cue);
        assert.ok(sign, `${lesson.id} ${card.slide_id}: "${cue.text}" needs a sign for target ${cue.target_id}`);
        mission.push(`${lesson.id} ${card.slide_id} ${cue.target_id}`);
        // A sign sits on the action, never on anybody's face, and never on the marker the learner taps.
        for (const target of card.mission_game.targets) {
          for (const head of target.head_anchors ?? []) {
            assert.ok(distance(sign, head) > sign.r, `${lesson.id} ${card.slide_id} ${cue.target_id} covers a head`);
          }
        }
      }
    }
  }
  // English A1+ 2.12 and 2.14 Learn cards and their Spanish A1+ twins; both 2.15 park missions.
  assert.deepEqual(learn.sort(), [
    'a1plus-unit-2-lesson-2-12 L4', 'a1plus-unit-2-lesson-2-12 L5', 'a1plus-unit-2-lesson-2-14 L4',
    'es-a1-plus-unit-2-lesson-2-12 L4', 'es-a1-plus-unit-2-lesson-2-12 L5', 'es-a1-plus-unit-2-lesson-2-14 L4',
  ]);
  assert.equal(mission.length, 8);
  // A Learn photo reused in a picture choice never shows the sign: it would point at the answer.
  const choice = courses.flatMap(lesson => lesson.cards).find(card => card.stage === 'Recognize'
    && card.options.some(option => option.image_url && registry.photos[option.image_url]));
  assert.ok(choice);
  assert.equal(learnProhibitSign(choice), null);
});

test('the sign blinks on the two measured blasts, and the voice waits for both', () => {
  const sfx = JSON.parse(read('docs/product/static-sfx-manifest.json')).assets.find(a => a.file === 'rule-buzz-v1.mp3');
  assert.ok(sfx);
  assert.equal(RULE_BUZZ_HITS.length, 2);
  const lastEnd = RULE_BUZZ_HITS[1].at + RULE_BUZZ_HITS[1].length;
  assert.ok(RULE_BUZZ_HITS[1].at > RULE_BUZZ_HITS[0].at + RULE_BUZZ_HITS[0].length, 'two separate blasts');
  assert.ok(lastEnd <= sfx.duration_seconds * 1000);
  assert.ok(PROHIBIT_LEAD_MS >= lastEnd + 200 && PROHIBIT_LEAD_MS <= sfx.duration_seconds * 1000 + 300,
    'the voice starts just after the buzzer has rung out');
  assert.equal(LINE_SIGN, 'line');

  const soundEffects = read('mobile/src/missionSoundEffects.ts');
  assert.match(soundEffects, /'rule-buzz': require\('\.\.\/assets\/sfx\/rule-buzz-v1\.mp3'\)/);
  const screen = read('mobile/src/screens/LessonScreen.tsx');
  // Mission clue: sign and buzzer first, then the voice after the remaining lead.
  assert.match(screen, /setMissionProhibitBlink\(\{ cueIndex, key: ruleBuzzStartedAt \}\);\s*if \(ruleBuzzLead\) playMissionSound\('rule-buzz'\);/);
  assert.match(screen, /buzzRemaining = ruleBuzzLead - [\s\S]*?setTimeout\(resolve, buzzRemaining\)[\s\S]*?missionCuePlayer\.play\(\);/);
  // Learn line: autoplay and replay both go through the buzzer, and the timer dies with the card.
  assert.match(screen, /playMissionSound\('rule-buzz'\);\s*prohibitLeadTimerRef\.current = setTimeout\(\(\) => \{\s*prohibitLeadTimerRef\.current = null;\s*speak\(\);\s*\}, PROHIBIT_LEAD_MS\);/);
  assert.match(screen, /const timer = setTimeout\(\(\) => withRuleBuzz\(\(\) => \{/);
  assert.match(screen, /withRuleBuzz\(replayPrompt\);/);
  assert.match(screen, /if \(prohibitLeadTimerRef\.current\) clearTimeout\(prohibitLeadTimerRef\.current\);\s*prohibitLeadTimerRef\.current = null;\s*setMissionProhibitBlink\(null\);/);
  // Reduced motion: no buzzer and no blink, the sign simply shows.
  assert.match(screen, /if \(reduceMotion \|\| !isAppActive\) \{ speak\(\); return; \}/);
  assert.match(read('mobile/src/components/ProhibitSign.tsx'), /if \(!anchor \|\| !blinkKey \|\| reduceMotion\) return undefined;/);
  // The mission shows a sign only for the clue that has started.
  assert.match(read('mobile/src/components/MissionGameSurface.tsx'), /prohibitBlink\?\.cueIndex === cueIndex/);
});
