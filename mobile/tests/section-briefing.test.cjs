const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const test = require('node:test');

const sourceRoot = path.join(__dirname, '../src');
const moduleCache = new Map();

// The briefing logic is shared pure TypeScript. Transpile it with its local
// dependencies so the checks run against the real module, not a copy.
function loadSharedModule(relativeName) {
  const resolved = path.join(sourceRoot, `${relativeName}.ts`);
  if (moduleCache.has(resolved)) return moduleCache.get(resolved);
  const compiled = ts.transpileModule(fs.readFileSync(resolved, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const moduleExports = {};
  moduleCache.set(resolved, moduleExports);
  const localRequire = (specifier) => {
    if (specifier.endsWith('.mp3')) return specifier;
    if (!specifier.startsWith('./')) {
      throw new Error(`Shared briefing logic must not import ${specifier}.`);
    }
    return loadSharedModule(specifier.slice(2));
  };
  // Evaluate in this realm so the values it returns are ordinary host objects.
  const factory = new Function('exports', 'module', 'require', compiled);
  factory(moduleExports, { exports: moduleExports }, localRequire);
  return moduleExports;
}

const { lessonStageSegments, sectionBriefingForBoundary } = loadSharedModule('lessonSectionBriefing');
const { hostWordAt, hostWords, sectionHostVoice } = loadSharedModule('sectionHost');
const { GENERAL_SECTION_VOICES, LESSON_SECTION_VOICES } = loadSharedModule('sectionHostVoices');
const { UI_ENGLISH, UI_GERMAN, UI_FRENCH } = loadSharedModule('uiText');
const STAGES = ['Learn', 'Recognize', 'Listen', 'Speak', 'Use'];

const generated = path.join(sourceRoot, 'generated');
const lesson = JSON.parse(fs.readFileSync(path.join(generated, 'lesson-1-people-actions.json'), 'utf8'));
const mission = JSON.parse(fs.readFileSync(path.join(generated, 'lesson-10-family-mission.json'), 'utf8'));

const screen = fs.readFileSync(path.join(sourceRoot, 'screens/LessonScreen.tsx'), 'utf8');
const briefingComponent = fs.readFileSync(path.join(sourceRoot, 'components/LessonSectionBriefing.tsx'), 'utf8');
const host = fs.readFileSync(path.join(sourceRoot, 'components/SectionHost.tsx'), 'utf8');
const briefingLogic = fs.readFileSync(path.join(sourceRoot, 'lessonSectionBriefing.ts'), 'utf8');

test('lesson 1.1 keeps its authored 42 cards and five contiguous stages', () => {
  assert.equal(lesson.cards.length, 42, 'A briefing must never be added to the authored card list.');
  const segments = lessonStageSegments(lesson.cards);
  assert.deepEqual(
    segments.map((segment) => segment.stage),
    ['Learn', 'Recognize', 'Listen', 'Speak', 'Use'],
  );
  assert.deepEqual(segments.map((segment) => segment.end - segment.start + 1), [10, 10, 8, 7, 7]);
});

test('a briefing appears at every stage boundary and nowhere else', () => {
  const boundaries = [];
  for (let index = 0; index < lesson.cards.length; index += 1) {
    if (sectionBriefingForBoundary(lesson, index)) boundaries.push(index);
  }
  assert.deepEqual(boundaries, [9, 19, 27, 34]);

  const opening = sectionBriefingForBoundary(lesson, null);
  assert.equal(opening.kind, 'opening');
  assert.equal(opening.nextCardIndex, 0);
  assert.equal(opening.doneStage, null);
  assert.equal(opening.nextStage, 'Learn');

  // The last card ends the lesson through the existing completion flow.
  assert.equal(sectionBriefingForBoundary(lesson, lesson.cards.length - 1), null);
});

test('each bridge names the finished section and prepares the next one', () => {
  const expected = [
    { done: 'Learn', doneLabel: 'Aprende', next: 'Recognize', nextLabel: 'Reconoce', count: 10 },
    { done: 'Recognize', doneLabel: 'Reconoce', next: 'Listen', nextLabel: 'Comprensión auditiva', count: 8 },
    { done: 'Listen', doneLabel: 'Comprensión auditiva', next: 'Speak', nextLabel: 'Habla', count: 7 },
    { done: 'Speak', doneLabel: 'Habla', next: 'Use', nextLabel: 'Completa', count: 7 },
  ];
  [9, 19, 27, 34].forEach((fromIndex, position) => {
    const briefing = sectionBriefingForBoundary(lesson, fromIndex);
    assert.equal(briefing.kind, 'bridge');
    assert.equal(briefing.doneStage, expected[position].done);
    assert.equal(briefing.nextStage, expected[position].next);
    assert.equal(briefing.nextLabel, expected[position].nextLabel);
    assert.equal(briefing.nextCount, expected[position].count);
    assert.equal(briefing.nextCardIndex, fromIndex + 1);
    assert.ok(briefing.nextHint, 'Every bridge says how the next section works.');
    assert.match(briefing.accentColor, /^#[0-9a-f]{6}$/i);
  });
});

test('the automatic Learn section and the microphone are announced before they start', () => {
  assert.equal(sectionBriefingForBoundary(lesson, null).nextHint, 'Esta sección avanza sola');
  const microphone = { es: /micrófono/, en: /microphone/, de: /Mikrofon/, fr: /micro/ };
  for (const [language, set] of Object.entries(GENERAL_SECTION_VOICES)) assert.match(set.Speak.text, microphone[language], language);
  for (const [id, set] of Object.entries(LESSON_SECTION_VOICES)) assert.match(set.Speak.text, microphone.es, id);
});

test('section hints exist in every help language', () => {
  for (const [fromIndex] of [[null], [9], [19], [27], [34]]) {
    const { nextHint } = sectionBriefingForBoundary(lesson, fromIndex);
    for (const table of [UI_ENGLISH, UI_GERMAN, UI_FRENCH]) assert.ok(table[nextHint], nextHint);
  }
});

test('every section has a general message in each help language, and Unit 1 its own in Spanish', () => {
  assert.deepEqual(Object.keys(GENERAL_SECTION_VOICES).sort(), ['de', 'en', 'es', 'fr']);
  const unitOne = path.join(__dirname, '../../backend/lessons/unit_1');
  const inUnitOne = fs.readdirSync(unitOne)
    .map(name => fs.readFileSync(path.join(unitOne, name), 'utf8').match(/^\s*"?id"?:\s*"?(lesson-[\w-]+)/m)[1]);
  assert.deepEqual(Object.keys(LESSON_SECTION_VOICES).sort(), inUnitOne.filter(id => id !== mission.id).sort(),
    'The pilot covers every Unit 1 lesson with sections, and only those.');
  assert.equal(sectionHostVoice(lesson.id, 'Learn', 'es'), LESSON_SECTION_VOICES[lesson.id].Learn);
  assert.equal(sectionHostVoice(lesson.id, 'Learn', 'de'), GENERAL_SECTION_VOICES.de.Learn);
  assert.equal(sectionHostVoice('any-other-lesson', 'Use', 'es'), GENERAL_SECTION_VOICES.es.Use);
});

test('each message is recorded, short, timed word by word and written the same as its source', () => {
  const lines = JSON.parse(fs.readFileSync(path.join(__dirname, '../../scripts/section_host_lines.json'), 'utf8'));
  const clips = new Set(fs.readdirSync(path.join(__dirname, '../assets/section-host')));
  for (const [group, table] of [['general', GENERAL_SECTION_VOICES], ['lessons', LESSON_SECTION_VOICES]]) {
    assert.deepEqual(Object.keys(table).sort(), Object.keys(lines[group]).sort());
    for (const [key, set] of Object.entries(table)) {
      assert.deepEqual(Object.keys(set), STAGES, key);
      for (const stage of STAGES) {
        const voice = set[stage];
        const name = `${key} ${stage}`;
        assert.equal(voice.text, lines[group][key][stage], `${name}: record the changed line again`);
        assert.ok(clips.delete(path.basename(voice.audio)), `${name} has no recording`);
        assert.equal(voice.starts.length, voice.text.split(' ').length, name);
        assert.deepEqual([...voice.starts].sort((a, b) => a - b), [...voice.starts], name);
        assert.ok(voice.end > voice.starts.at(-1) && voice.end <= 11.5, `${name} lasts ${voice.end} s`);
      }
      // The male narrator speaks before Recognize and Speak; only Jessica says words of the studied language.
      if (group === 'lessons') for (const stage of ['Recognize', 'Speak']) assert.doesNotMatch(set[stage].text, /[{}]/, `${key} ${stage}`);
      else for (const stage of STAGES) assert.doesNotMatch(set[stage].text, /[{}]/, `${key} ${stage}`);
    }
  }
  assert.deepEqual([...clips], [], 'No recording is left unused.');
});

test('a personal message quotes only words the lesson has already shown by then', () => {
  const plain = value => ` ${(String(value ?? '').toLowerCase().match(/[a-z']+/g) || []).join(' ')} `;
  // Learn announces its own words; Listen looks back at Recognize; Use looks back at everything.
  const shownIn = { Learn: ['Learn'], Listen: ['Learn', 'Recognize'], Use: STAGES };
  for (const [id, set] of Object.entries(LESSON_SECTION_VOICES)) {
    const { cards } = JSON.parse(fs.readFileSync(path.join(generated, `${id}.json`), 'utf8'));
    for (const [stage, sections] of Object.entries(shownIn)) {
      const shown = cards.filter(card => sections.includes(card.stage))
        .flatMap(card => [card.prompt, card.audio_text, ...card.options.map(option => option.label)]).map(plain).join('|');
      for (const [, quoted] of set[stage].text.matchAll(/\{([^}]*)\}/g)) {
        assert.ok(shown.includes(plain(quoted)), `${id} ${stage}: "${quoted}"`);
      }
    }
  }
});

test('words follow the voice and studied words are marked', () => {
  const words = hostWords({ text: '¡Muy bien! Ya reconoces {he is a boy} y {she}. Ahora', starts: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], end: 11, audio: 0 });
  assert.deepEqual(words.filter(word => word.studied).map(word => word.text), ['he', 'is', 'a', 'boy', 'she.']);
  assert.deepEqual(words.map(word => word.sentence), [0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 2]);
  assert.equal(hostWordAt(words, -0.1), -1);
  assert.equal(hostWordAt(words, 2.5), 2);
  assert.equal(hostWordAt(words, 99), 10);
});

test('the voice plays once on arrival and stops with the app', () => {
  assert.match(host, /if \(arrived\.current\) return;\s+arrived\.current = true;/);
  assert.match(host, /if \(!active\) \{\s+quiet\(\);[\s\S]*?return;\s+\}\s+if \(arrived/);
  assert.match(screen, /<LessonSectionBriefing\s+active=\{isAppActive\}/);
  assert.match(host, /if \(mine === request\.current\) player\.play\(\);/, 'A message never starts after Continuar.');
  assert.match(host, /onPress=\{\(\) => \{ void speak\(\); \}\}/, 'The speaker repeats it.');
  assert.match(host, /if \(reduceMotion \|\| !talking\) return;/);
});

test('missions and malformed lessons never produce a briefing', () => {
  assert.equal(sectionBriefingForBoundary(mission, null), null);
  assert.equal(sectionBriefingForBoundary(mission, 5), null);
  assert.equal(sectionBriefingForBoundary(null, null), null);
  assert.equal(sectionBriefingForBoundary({ ...lesson, cards: [] }, null), null);
  const singleStage = { ...lesson, cards: lesson.cards.slice(0, 5) };
  assert.equal(sectionBriefingForBoundary(singleStage, null), null);
});

test('an unknown stage falls back instead of throwing', () => {
  const odd = {
    ...lesson,
    cards: [
      { ...lesson.cards[0], stage: 'Mystery' },
      { ...lesson.cards[1], stage: 'Another' },
    ],
  };
  const briefing = sectionBriefingForBoundary(odd, 0);
  assert.equal(briefing.nextHint, null);
  assert.equal(briefing.nextLabel, 'Another');
  assert.equal(sectionHostVoice(odd.id, 'Another', 'es'), null, 'No message is better than a wrong one.');
});

test('the briefing surface is reachable, readable and reduced-motion safe', () => {
  assert.match(briefingComponent, /useReducedMotion/);
  assert.match(briefingComponent, /accessibilityRole="button"/);
  assert.match(briefingComponent, /Continuar/);
  assert.match(briefingComponent, /minHeight: 54/);
  assert.match(briefingComponent, /ScrollView/, 'Enlarged text must stay reachable.');
  assert.match(briefingComponent, /<StageJourney/, 'The journey strip shows which section changed.');
  assert.match(briefingComponent, /onPress=\{onContinue\}/, 'Continuar never waits for the voice.');
  assert.doesNotMatch(briefingComponent, /disabled/);
  const playback = /playAudio|createAudioPlayer|playMissionSound|expo-audio/i;
  assert.doesNotMatch(briefingComponent, playback, 'SectionHost owns the voice.');
  assert.doesNotMatch(briefingLogic, playback);
});

test('briefings follow forward progress only', () => {
  assert.match(
    screen,
    /completedLessonMode === 'standard' && !qaMode && !missionExperience\s+\?\s+sectionBriefingForBoundary\(lesson, cardIndex, lang\)/,
    'Review, QA and mission runs must not interrupt with a briefing.',
  );
  assert.match(
    screen,
    /if \(briefing\) \{[\s\S]*?setSectionBriefing\(briefing\);\s+return;\s+\}\s+commitAdvance\(\);/,
    'A boundary shows its briefing before the page turns; every other advance is unchanged.',
  );
  assert.match(
    screen,
    /openingBriefingShownRef\.current = Boolean\(savedRun\) \|\| nextCardIndex > 0 \|\| Boolean\(previouslyCompleted\)/,
    'A restored run resumes on its card instead of reopening the lesson briefing.',
  );
  assert.match(screen, /\|\| isPageTurning\s+(?:\|\| missionChapterBreakHoldsAudio\s+)?\|\| sectionBriefing/, 'Prompt audio waits behind a briefing.');
  assert.match(
    screen,
    /if \(sectionBriefingRef\.current\) return;/,
    'An automatic Learn card must not advance itself behind the opening briefing.',
  );
  // The page-turn cue still belongs to the actual slide change.
  assert.equal((screen.match(/playMissionSound\('page-turn'\)/g) || []).length, 1);
});

test('a briefing replaces the page turn at that boundary instead of wrapping it', () => {
  // The briefing branch returns before the card tree, so `pageRef` is unmounted
  // while it is on screen and `startPageTurn` takes its plain-navigate path. The
  // full-screen change of surface is the transition; no curl or cue runs around it.
  const briefingBranch = screen.indexOf('if (sectionBriefing) {');
  const cardPageRef = screen.indexOf('ref={pageRef}');
  assert.ok(briefingBranch > 0 && cardPageRef > 0);
  assert.ok(
    briefingBranch < cardPageRef,
    'The briefing must render in place of the card so only one activity tree is live.',
  );
  assert.match(
    screen,
    /if \(briefing\) \{[\s\S]*?setSectionBriefing\(briefing\);\s+return;/,
    'Reaching a boundary must not also start a page turn.',
  );
  assert.match(screen, /addDiagnosticBreadcrumb\('lesson_section_briefing_shown'/);
});

test('the automatic Learn card shows its countdown', () => {
  assert.match(screen, /const AUTOMATIC_CARD_DWELL_MS = 3000;/);
  assert.match(screen, /}, AUTOMATIC_CARD_DWELL_MS\);/, 'The advance timer owns the announced window.');
  assert.match(screen, /duration: AUTOMATIC_CARD_DWELL_MS/, 'The visible countdown drains over that same window.');
  assert.match(screen, /Automático/);
  assert.match(screen, /startAutomaticCountdown\(\);/);
  assert.match(
    screen,
    /if \(reduceMotion\) \{\s+automaticCountdown\.setValue\(1\);/,
    'Reduced motion shows a settled pill instead of an animation.',
  );
});

test('full construction shares contextual help after the section briefing', () => {
  assert.doesNotMatch(screen, /constructionHelpStatus|showConstructionCoachmark/);
  assert.match(screen, /useContextualHelp\(\{[\s\S]*!sectionBriefing[\s\S]*promptAutoplayFinished/);
  assert.match(screen, /lessonHelpText\(currentCard, promptInteractionMode, lang\)/);
});
