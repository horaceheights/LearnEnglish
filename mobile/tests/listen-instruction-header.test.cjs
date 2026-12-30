const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const mobileRoot = path.resolve(__dirname, '..');
const repositoryRoot = path.resolve(mobileRoot, '..');
const screenSource = fs.readFileSync(
  path.join(mobileRoot, 'src/screens/LessonScreen.tsx'),
  'utf8',
);
const instructionSource = fs.readFileSync(
  path.join(mobileRoot, 'src/lessonInstructions.ts'),
  'utf8',
);
const course = JSON.parse(fs.readFileSync(
  path.join(mobileRoot, 'src/generated/a1-course.json'),
  'utf8',
));
const guardrails = fs.readFileSync(
  path.join(repositoryRoot, 'docs/product/project-guardrails.md'),
  'utf8',
);
const interactionVerifier = fs.readFileSync(
  path.join(mobileRoot, 'scripts/verify-interaction-paths.ps1'),
  'utf8',
);

const vm = require('node:vm');
const ts = require('typescript');
const transpiledInstruction = ts.transpileModule(instructionSource, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const instructionApi = {};
vm.runInNewContext(transpiledInstruction, { exports: instructionApi });
const { listeningChoiceInstruction, usesCompactListenInstruction } = instructionApi;

const units = new Set(course.map((lesson) => lesson.unit_id));
const standardLessons = course.filter((lesson) => lesson.experience_type !== 'mission');
const listenCards = standardLessons.flatMap((lesson) => (
  lesson.cards.filter((card) => card.stage === 'Listen')
));
const learningPhraseCards = standardLessons.flatMap((lesson) => (
  lesson.cards.filter((card) => card.stage !== 'Listen' && card.prompt.trim())
));

assert.equal(units.size, 7, 'The Listen header guardrail must inventory all seven A1 units.');
assert.ok(listenCards.length > 0, 'The embedded course must contain Listen cards.');
let photoCards = 0;
let phraseCards = 0;
for (const card of listenCards) {
  const photos = card.options.length > 0 && card.options.every((option) => option.image_url);
  const phrases = card.options.length > 0 && card.options.every((option) => !option.image_url);
  assert.ok(photos || phrases, 'Every current Listen bank must have one answer modality.');
  assert.equal(
    listeningChoiceInstruction(card.options),
    photos ? '¡Escucha y elige la foto!' : '¡Escucha y elige la frase!',
  );
  if (photos) photoCards++; else phraseCards++;
}
assert.ok(photoCards > 0 && phraseCards > 0, 'Exercise both photo and phrase choices.');
for (const count of [2, 3, 4]) {
  assert.equal(listeningChoiceInstruction(Array.from({ length: count }, () => ({ image_url: 'photo.webp' }))), '¡Escucha y elige la foto!');
  assert.equal(listeningChoiceInstruction(Array.from({ length: count }, () => ({}))), '¡Escucha y elige la frase!');
}
assert.equal(listeningChoiceInstruction([]), '¡Escucha y elige!');
assert.equal(listeningChoiceInstruction([{ image_url: 'photo.webp' }, {}]), '¡Escucha y elige!');
assert.match(screenSource, /const localizedPrompt = useCompactListenInstruction\s*\? listeningChoiceInstruction\(currentCard\.options, lang\)/);
assert.match(screenSource, /ui\(lang, 'Instrucción: \{text\}', \{ text: listeningChoiceInstruction\(currentCard\.options, lang\) \}\)/);
assert.ok(
  listenCards.every((card) => card.prompt.trim() === 'Listen and choose.'),
  'Every standard-lesson Listen card must use the shared authored instruction contract.',
);
assert.ok(
  learningPhraseCards.some((card) => card.prompt === 'He is a man.'),
  'The guardrail fixture must include a real authored learning phrase.',
);

assert.match(
  instructionSource,
  /\[LISTEN_AND_CHOOSE_PROMPT\]: '¡Escucha y elige!'/,
  'The shared instruction copy must use complete Spanish exclamation punctuation.',
);
for (const stage of ['Listen', 'Recognize']) {
  for (const prompt of ['Listen and choose.', '¡Escucha y elige!', '  Listen and choose.  ']) {
    assert.equal(usesCompactListenInstruction(stage, prompt), true,
      'Heard choices retain the instruction role before or after localization in either stage.');
  }
  for (const phrase of ['What time is it?', 'It is three a.m.', 'It is evening.']) {
    assert.equal(usesCompactListenInstruction(stage, phrase), false,
      'Authored English learning phrases never receive instruction styling.');
  }
}
assert.equal(usesCompactListenInstruction('Learn', 'Listen and choose.'), false);
for (const card of standardLessons.flatMap(lesson => lesson.cards)
  .filter(card => ['Listen', 'Recognize'].includes(card.stage)
    && ['Listen and choose.', '¡Escucha y elige!'].includes(card.prompt.trim()))) {
  assert.equal(usesCompactListenInstruction(card.stage, card.prompt), true,
    'Every real heard-choice card must use the shared compact role.');
}
assert.match(screenSource, /styles\.prompt,\s*styles\.promptPhraseBox,\s*useCompactHeaderInstruction \? styles\.promptCompactInstruction : null/,
  'Instruction weight must override the learning-phrase weight.');
assert.match(screenSource, /if \(useCompactHeaderInstruction\) return localizedPrompt;[\s\S]{0,240}?return vocabularyParts\(localizedPrompt,/,
  'Instruction copy bypasses learning-word highlighting and animations.');
assert.match(
  instructionSource,
  /const instruction = SPANISH_INSTRUCTION_PROMPTS\[prompt\.trim\(\)\];\s*if \(instruction\) return inLanguage\(language, instruction\);\s*if \(!usesSpanishInstructions\(lessonId\)\) return prompt;/,
  'The approved Listen instruction must localize in every unit while other prompts retain existing language behavior.',
);

assert.match(
  screenSource,
  /const useCompactListenInstruction = usesCompactListenInstruction\(\s*currentCard\?\.stage \?\? '',\s*currentCard\?\.prompt \?\? '',\s*\);/,
  'The screen must apply the shared condition to the current card only.',
);
assert.doesNotMatch(
  screenSource,
  /isLesson11ListenLayoutPrototype|cardIndex === 20|girl-walking.*boy-running/,
  'The approved standard must not retain prototype lesson, position, or image coupling.',
);
assert.match(
  screenSource,
  /const useCompactHeaderInstruction = useCompactListenInstruction\s*\|\| useCompactRecognizeInstruction\s*\|\| useCompactSpeakInstruction;[\s\S]*const promptFontSize = useCompactHeaderInstruction\s*\? 14\s*:\s*basePromptFontSize/,
  'Instruction-only Listen prompts must be 14 dp while learning phrases keep the responsive base size.',
);
assert.match(
  screenSource,
  /const promptLineHeight = useCompactHeaderInstruction\s*\? 18\s*:\s*basePromptLineHeight/,
  'Instruction-only Listen prompts must use the compact 18 dp line height.',
);
assert.match(
  screenSource,
  /promptTapTargetPhraseBox:\s*\{\s*paddingHorizontal:\s*44\s*\}/,
  'Replay-button space must be balanced so the instruction is centered across the full header.',
);
assert.match(
  screenSource,
  /contentHeaderCompactInstruction:\s*\{\s*paddingBottom:\s*6,\s*paddingTop:\s*6\s*\}/,
  'Instruction-only Listen headers must keep the approved compact vertical padding.',
);
assert.match(
  screenSource,
  /promptCompactInstruction:\s*\{\s*fontWeight:\s*'600'\s*\}/,
  'The compact Listen instruction must remain semibold.',
);
assert.match(
  guardrails,
  /Section instructions in the middle importance box are visual-only Spanish text[\s\S]*Listen uses semibold 14 dp `¡Escucha y elige la frase!`[\s\S]*`¡Escucha y elige la foto!`[\s\S]*never from a specific slide/,
  'Durable product memory must define the reusable Listen instruction contract and its scope.',
);
assert.match(
  guardrails,
  /middle importance box shows authored English learning content[\s\S]*Preserve its exact copy and start at the established responsive size/,
  'Durable product memory must protect authored learning phrases from the compact instruction style.',
);
assert.match(
  interactionVerifier,
  /node tests\/listen-instruction-header\.test\.cjs/,
  'Preview interaction verification must run the Listen header guardrail.',
);

console.log(`All ${listenCards.length} standard-lesson Listen cards across seven units use the compact instruction header; authored learning phrases remain unchanged.`);
