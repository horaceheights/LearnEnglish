// User decision 2026-11-19: a course taught to English speakers (German now,
// Spanish next) runs its app screens in English; A1 and A1+ keep Spanish.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const mobileRoot = path.resolve(__dirname, '..');
const repositoryRoot = path.resolve(mobileRoot, '..');
const read = relative => fs.readFileSync(path.join(mobileRoot, relative), 'utf8');

function load(relative) {
  const output = ts.transpileModule(read(relative), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const exports = {};
  vm.runInNewContext(output, { exports, require: () => ({}) });
  return exports;
}

function sourceFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) return entry.name === 'generated' ? [] : sourceFiles(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

const { UI_ENGLISH, ui } = load('src/uiText.ts');
const sources = sourceFiles(path.join(mobileRoot, 'src'))
  .filter(file => !file.endsWith('uiText.ts'))
  .map(file => fs.readFileSync(file, 'utf8'));
const literal = /ui\(lang, '((?:[^'\\]|\\.)*)'/g;

test('every Spanish screen text passed to ui() has an English version', () => {
  const missing = new Set();
  for (const source of sources) {
    for (const match of source.matchAll(literal)) {
      const key = match[1].replace(/\\'/g, "'");
      if (!(key in UI_ENGLISH)) missing.add(key);
    }
  }
  assert.deepEqual([...missing], []);
});

test('the English table holds no text the app no longer shows', () => {
  const unused = Object.keys(UI_ENGLISH).filter(key => !sources.some(source =>
    source.includes(`'${key.replace(/'/g, "\\'")}'`)));
  assert.deepEqual(unused, []);
});

test('ui() keeps Spanish for Spanish courses and fills values in both languages', () => {
  assert.equal(ui('es', 'Continuar'), 'Continuar');
  assert.equal(ui('en', 'Continuar'), 'Continue');
  assert.equal(ui('en', 'Siguiente lección: {name}', { name: '1.2 Hallo' }), 'Next lesson: 1.2 Hallo');
  assert.equal(ui('es', 'Siguiente lección: {name}', { name: '1.2 Hello' }), 'Siguiente lección: 1.2 Hello');
});

test('only courses for English speakers declare an English app language', () => {
  const courses = JSON.parse(fs.readFileSync(path.join(repositoryRoot, 'backend/courses.json'), 'utf8'));
  const catalogs = JSON.parse(read('src/generated/course-catalogs.json'));
  for (const course of courses) {
    const exported = catalogs.find(entry => entry.id === course.id);
    assert.equal(exported.uiLanguage, course.uiLanguage, course.id);
  }
  assert.equal(courses.find(course => course.id === 'de-a1').uiLanguage, 'en');
  assert.deepEqual(courses.filter(course => !course.uiLanguage).map(course => course.id), ['a1', 'a1-plus', 'a2']);
});

test('each course names the language it teaches and its complete help languages', () => {
  // Multilingual app (user decision 2026-11-28): onboarding offers only the pairs
  // listed here, and a course's default help language is always one of them.
  const courses = JSON.parse(fs.readFileSync(path.join(repositoryRoot, 'backend/courses.json'), 'utf8'));
  const catalogs = JSON.parse(read('src/generated/course-catalogs.json'));
  for (const course of courses) {
    const exported = catalogs.find(entry => entry.id === course.id);
    assert.equal(exported.targetLanguage, course.targetLanguage, course.id);
    assert.deepEqual(exported.helpLanguages, course.helpLanguages, course.id);
    assert.ok(course.helpLanguages.includes(course.uiLanguage || 'es'), `${course.id} must offer its default help language`);
  }
  assert.deepEqual(Object.fromEntries(courses.map(course => [course.id, [course.targetLanguage, course.helpLanguages]])), {
    'a1': ['en', ['es']], 'a1-plus': ['en', ['es']], 'a2': ['en', ['es']], 'de-a1': ['de', ['en']], 'es-a1': ['es', ['en']], 'es-a1-plus': ['es', ['en']],
    'fr-a1': ['fr', ['en']],
    'it-a1': ['it', ['en']],
    'pt-a1': ['pt', ['en', 'es', 'de', 'fr']],
  });
});

test('a help language is offered only once its screen text is complete', () => {
  const { UI_GERMAN, UI_FRENCH } = load('src/uiText.ts');
  const tables = { en: UI_ENGLISH, de: UI_GERMAN, fr: UI_FRENCH };
  const offered = new Set(JSON.parse(fs.readFileSync(path.join(repositoryRoot, 'backend/courses.json'), 'utf8'))
    .flatMap(course => course.helpLanguages));
  for (const language of offered) {
    if (language === 'es') continue;
    const missing = Object.keys(UI_ENGLISH).filter(key => !(key in tables[language]));
    assert.deepEqual(missing, [], `${language} screen text is incomplete`);
  }
  for (const table of [UI_GERMAN, UI_FRENCH]) {
    assert.deepEqual(Object.keys(table).filter(key => !(key in UI_ENGLISH)), [], 'German and French use the English keys');
  }
  // German and French have their own tables (2026-11-29).
  assert.equal(ui('de', 'Continuar'), "Weiter");
  assert.equal(ui('fr', 'Siguiente lección: {name}', { name: '1.2' }), "Leçon suivante : 1.2");
});

test('helpers with Spanish and English copy read English for any other help language', () => {
  const instructions = load('src/lessonInstructions.ts');
  assert.equal(instructions.lessonStageLabel('x', 'Recognize', 'de'), 'Recognize');
  assert.equal(instructions.pronunciationInstruction('fr'), 'Listen and repeat!');
});

test('English courses see English stage names and instructions', () => {
  const instructions = load('src/lessonInstructions.ts');
  assert.equal(instructions.lessonStageLabel('x', 'Recognize', 'en'), 'Recognize');
  assert.equal(instructions.lessonStageLabel('x', 'Recognize'), 'Reconoce');
  assert.equal(instructions.lessonStageShortLabel('x', 'Use', 'en'), 'Complete');
  assert.equal(instructions.pronunciationInstruction('en'), 'Listen and repeat!');
  assert.equal(instructions.listeningChoiceInstruction([{ image_url: 'a' }, { image_url: 'b' }], 'en'), 'Listen and choose the photo!');
  assert.equal(instructions.recognizeChoiceInstruction([{ label: 'Hallo.' }, { label: 'Tschüss.' }], 'en'), 'Choose the word that matches the picture!');
  assert.equal(instructions.lessonPromptText('x', 'Listen and choose.', 'en'), 'Listen and choose!');
});

test('lessons and the course home take the learner help language; the tutor follows it in every course', () => {
  // Since 2026-11-28 the learner's help language for the lesson's target language
  // wins when the course offers it; otherwise the course's default help language.
  assert.match(read('App.tsx'), /helpLanguageForLesson\(\s*screen\.lessonId,\s*learnerLanguageFor\(profile, targetLanguageForLesson\(screen\.lessonId\)\)\?\.help,/);
  assert.match(read('App.tsx'), /UiLanguageContext\.Provider value=\{lessonHelp\}/);
  assert.match(read('src/screens/CourseScreen.tsx'), /const lang = helpLanguage \|\| uiLanguageForCourse\(activeCourseId\)/);
  // User decision 2026-12-14: the AI tutor is on in every course and explains in the help language.
  assert.match(read('src/screens/LessonScreen.tsx'), /tutorContext = useMemo\(\(\) => lesson\?\.cards\[cardIndex\]\s*\? tutorCardContext\([^)]*tutorMission, lang\)/);
  assert.doesNotMatch(read('src/screens/LessonScreen.tsx'), /lang === 'es' && lesson\?\.cards/);
  // It starts lower right and steps aside for wrong-answer feedback, which has its own AI button.
  assert.match(read('src/screens/LessonScreen.tsx'), /visible=\{isAppActive && !showHelp && !isPageTurning && !\(result === 'wrong' && !usesMissionGameSurface\)/);
  const guardrails = fs.readFileSync(path.join(repositoryRoot, 'docs/product/project-guardrails.md'), 'utf8');
  assert.match(guardrails, /uiLanguage/);
});

test('learner screens put no hard-coded Spanish words on screen', () => {
  // User report 2026-12-14: a French lesson with English help showed "Entiendo",
  // "AHORA" and "10 tarjetas". Every button, label and hint a learner can reach
  // goes through ui() so it follows the help language. Exempt: QA-only screens,
  // Liam practice (A1 units only), and the unused login screen. The AI tutor is
  // checked too since it runs in every help language (2026-12-14).
  const exemptFiles = new Set(['EngineQAScreen.tsx', 'LoginScreen.tsx', 'LessonPracticeEntry.tsx']);
  // The QA bar inside the lesson screen is tester-only.
  const exemptText = new Set(['Lección anterior', 'Tarjeta anterior', 'Reiniciar tarjeta', 'Reiniciar',
    'Tarjeta siguiente', 'Lección siguiente', 'Avance automático']);
  const spanish = /[áéíóúñ¿¡]|\b(?:AHORA|Ahora|Ayuda|Cancelar|Cerrar|Continuar|Deshacer|Elige|Entiendo|Escucha|Ficha|Fichas|Guardar|Guardando|Imagen|Intento|Pista|Reiniciar|Reintentar|RETOS?|Salir|Sin|Toca|tarjetas?|Tu|VOZ|Volver)\b/;
  // A template's own words, without the code inside ${...}.
  const templateWords = node => [node.head.text, ...node.templateSpans.map(span => span.literal.text)].join(' ');
  const labelProp = /^(?:accessibilityLabel|accessibilityHint|label|title|subtitle|placeholder|eyebrow|message)$/;
  const found = [];
  for (const file of sourceFiles(path.join(mobileRoot, 'src')).filter(file => file.endsWith('.tsx'))) {
    if (exemptFiles.has(path.basename(file))) continue;
    const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const report = (node, text) => {
      const value = text.trim();
      if (!value || exemptText.has(value) || !spanish.test(value)) return;
      const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
      found.push(`${path.relative(mobileRoot, file).replace(/\\/g, '/')}:${line} ${value}`);
    };
    const visit = node => {
      if (ts.isJsxText(node)) report(node, node.text);
      if (ts.isJsxAttribute(node) && node.initializer && labelProp.test(node.name.getText())) {
        let value = node.initializer;
        if (ts.isJsxExpression(value)) value = value.expression;
        if (value && (ts.isStringLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value))) report(value, value.text);
        if (value && ts.isTemplateExpression(value)) report(value, templateWords(value));
      }
      if (ts.isJsxExpression(node) && node.expression && (ts.isStringLiteral(node.expression)
        || ts.isTemplateExpression(node.expression)) && ts.isJsxElement(node.parent)) {
        report(node.expression, ts.isStringLiteral(node.expression) ? node.expression.text : templateWords(node.expression));
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  assert.deepEqual(found, []);
});
