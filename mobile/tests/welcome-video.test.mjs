// Neo's welcome video (user decision 2026-12-30): docs/product/project-guardrails.md, "Welcome video".
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { element as e, lessonHarness } from './native-lesson-harness.mjs';

const mobile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => fs.readFileSync(path.join(mobile, file), 'utf8');
const script = JSON.parse(read('../scripts/welcome_video_script.json'));
const times = JSON.parse(read('src/generated/welcome-video.json'));
const app = read('App.tsx').replaceAll('\r\n', '\n');
const screen = read('src/screens/WelcomeVideoScreen.tsx');
const builder = read('../scripts/build_welcome_video.py');
const IDS = ['hello', 'method', 'sections', 'dictation', 'mistakes', 'tutor', 'tips', 'plan', 'start'];
const plain = text => text.replace(/\{\w+\}/g, '');
const model = lessonHarness({ width: 390, height: 844, fontScale: 1 }).load('welcomeVideo.ts');

test('Mexican Spanish and American English are the two recordings, each complete', () => {
  assert.deepEqual(Object.keys(script), ['es', 'en']);
  assert.deepEqual(Object.keys(times).sort(), ['en', 'es']);
  assert.match(builder, /"es": "iDEmt5MnqUotdwCIVplo", "en": "TX3LPaxmHKxFdv7VOQHJ"/);
  for (const language of ['es', 'en']) {
    assert.deepEqual(Object.keys(script[language]), IDS);
    assert.deepEqual(times[language].map(chapter => chapter.id), IDS);
    const video = fs.statSync(path.join(mobile, `assets/welcome/neo-welcome-${language}-v1.mp4`));
    assert.ok(video.size > 1_000_000 && video.size < 4_000_000, `${language} video is ${video.size} bytes`);
    let end = 0, last = -1;
    for (const chapter of times[language]) {
      assert.equal(chapter.start, end, `${language}:${chapter.id} follows the part before it`);
      end = chapter.end;
      const words = chapter.captions.flat();
      assert.equal(words.map(([word]) => word).join(' '), plain(script[language][chapter.id]), `${language}:${chapter.id} shows what was recorded`);
      for (const [word, at] of words) {
        assert.ok(at >= last && at >= chapter.start && at < chapter.end, `${language}:${chapter.id} "${word}" at ${at}`);
        last = at;
      }
      const cues = [...script[language][chapter.id].matchAll(/\{(\w+)\}/g)].map(match => match[1]);
      assert.deepEqual(Object.keys(chapter.cues), cues);
    }
  }
  assert.deepEqual(times.es.map(chapter => Object.keys(chapter.cues)), times.en.map(chapter => Object.keys(chapter.cues)),
    'both languages bring in the same pictures in the same order');
  assert.equal(model.welcomeLanguage('es'), 'es');
  assert.equal(model.welcomeLanguage('en'), 'en');
  for (const help of ['de', 'fr', null, undefined]) assert.equal(model.welcomeLanguage(help), null);
});

test('the user\'s own requests stay in the script', () => {
  const { es, en } = script;
  assert.match(plain(es.sections), /a veces eliges una imagen, y a veces eliges el texto, para que te familiarices con la escritura/);
  assert.match(plain(en.sections), /sometimes you choose a picture, and sometimes you choose the text, so you get used to the spelling/);
  assert.match(plain(es.dictation), /Es opcional, pero[^]*escribir ayuda muchísimo a que las palabras se queden en tu mente/);
  assert.match(plain(en.dictation), /It's optional, but[^]*writing really helps the words stick in your mind/);
  assert.match(plain(es.tutor), /un botón que dice IA[^]*micrófono[^]*otro ejemplo[^]*no cambia tu puntuación/);
  assert.match(plain(en.tutor), /a button that says AI[^]*microphone[^]*another example[^]*doesn't change your score/);
  assert.match(plain(es.hello), /inteligencia artificial/);
  assert.match(plain(en.hello), /powered by AI/);
  assert.doesNotMatch(JSON.stringify(es), /\bAI\b/);
  assert.doesNotMatch(JSON.stringify(en), /\bIA\b/);
  assert.match(builder, /re\.sub\(r"\\bIA\\b", "i a", text\) if language == "es"/, 'the Spanish voice is told to say "i a"');
});

test('it plays once after the first language, again from the profile, and never for an added language', () => {
  assert.match(app, /const welcome = !adding && welcomeLanguage\(language\.help\);\n\s*if \(welcome\) setScreen\(\{ name: 'welcome', replay: false \}\);\n\s*await saveLanguages/);
  assert.equal((app.match(/name: 'welcome', replay: false/g) || []).length, 1);
  assert.match(app, /onWatchWelcome=\{welcome \? \(\) => setScreen\(\{ name: 'welcome', replay: true \}\) : undefined\}/);
  assert.match(app, /onDone=\{\(\) => setScreen\(replay \? \{ name: 'profile' \} : \{ name: 'course' \}\)\}/);
  assert.match(screen, /useBackAction\(finish\)/);
  assert.equal((screen.match(/<VideoView/g) || []).length, 1, 'one video view, so Neo never restarts between parts');
  assert.doesNotMatch(read('src/welcomeVideo.ts').match(/WELCOME_COPY[^]*/)[0], /Liam/);
});

test('every photo shows whole, never only its left side', () => {
  for (const viewport of [{ width: 390, height: 844, fontScale: 1 }, { width: 320, height: 568, fontScale: 1.3 }, { width: 780, height: 360, fontScale: 1 }]) {
    for (const [id, cue, expected] of [['method', 'photo', 1], ['sections', 'image', 3], ['mistakes', null, 1], ['tutor', null, 1]]) {
      const chapter = times.es.find(item => item.id === id);
      const at = (cue ? chapter.cues[cue] : chapter.start) + 0.1;
      const h = lessonHarness(viewport, { uiLanguage: 'es', sourceTransform: (file, source) => file.endsWith('WelcomeVideoScreen.tsx')
        ? source.replace('useState(0)', `useState(${at})`) : source });
      const { WelcomeVideoScreen } = h.load('screens/WelcomeVideoScreen.tsx');
      const records = h.render(() => e(WelcomeVideoScreen, { language: 'es', replay: false, onDone: () => {},
        learner: { target: 'en', help: 'es', dailyMinutes: 10, daysPerWeek: 5, startedAt: '' } }), viewport.width, viewport.height);
      const photos = records.filter(record => record.type === 'Image' && /(boy|girl)\.webp$/.test(record.props.source));
      assert.equal(photos.length, expected, `${id} photos`);
      for (const { box, style } of photos) {
        assert.ok(style.width === '100%' && style.height === '100%', `${id}: the photo fills its frame, not its file's size`);
        assert.ok(Math.abs(box.width / box.height - 1.5) < 0.16, `${id} at ${viewport.width}: ${box.width}x${box.height} is not the whole 3:2 photo`);
        assert.ok(box.width >= 40 && box.left >= 0 && box.left + box.width <= viewport.width, `${id} at ${viewport.width}: the photo is on screen`);
      }
    }
  }
});

test('the dictation example is handwritten', () => {
  const chapter = times.es.find(item => item.id === 'dictation');
  const h = lessonHarness({ width: 320, height: 568, fontScale: 1.3 }, { uiLanguage: 'es', sourceTransform: (file, source) => file.endsWith('WelcomeVideoScreen.tsx')
    ? source.replace('useState(0)', `useState(${middle(chapter)})`) : source });
  const { WelcomeVideoScreen } = h.load('screens/WelcomeVideoScreen.tsx');
  for (const target of ['en', 'de', 'it']) {
    const records = h.render(() => e(WelcomeVideoScreen, { language: 'es', replay: false, onDone: () => {},
      learner: { target, help: 'es', dailyMinutes: 10, daysPerWeek: 5, startedAt: '' } }), 320, 568);
    const lines = records.filter(record => record.type === 'Text' && /^[12]\. /.test(record.text));
    const { boy, girl } = h.load('welcomeVideo.ts').WELCOME_EXAMPLE[target];
    assert.deepEqual(lines.map(line => line.text), [`1. ${boy}`, `2. ${girl}`]);
    for (const line of lines) assert.equal(line.style.fontFamily, 'Caveat_700Bold');
  }
  assert.match(screen, /useFonts\(HANDWRITING\)/);
  assert.ok(fs.statSync(path.join(mobile, 'assets/welcome/Caveat_700Bold.ttf')).size > 100_000);
});

const middle = chapter => (Object.values(chapter.cues).at(-1) ?? chapter.start) + 0.2;
for (const viewport of [{ width: 390, height: 844, fontScale: 1 }, { width: 320, height: 568, fontScale: 1 }, { width: 360, height: 740, fontScale: 1.3 },
  { width: 780, height: 360, fontScale: 1 }, { width: 820, height: 1180, fontScale: 1 }]) {
  for (const language of ['es', 'en']) {
    test(`Neo, his words and the buttons never overlap: ${language} ${JSON.stringify(viewport)}`, () => {
      for (const chapter of times[language]) {
        const h = lessonHarness(viewport, { uiLanguage: language, sourceTransform: (file, source) => file.endsWith('WelcomeVideoScreen.tsx')
          ? source.replace('useState(0)', `useState(${middle(chapter)})`) : source });
        const { WelcomeVideoScreen } = h.load('screens/WelcomeVideoScreen.tsx');
        let done = 0;
        const records = h.render(() => e(WelcomeVideoScreen, { language, replay: false, onDone: () => { done += 1; },
          learner: { target: language === 'es' ? 'de' : 'es', help: language, dailyMinutes: 10, daysPerWeek: 5, startedAt: '' } }), viewport.width, viewport.height);
        const copy = h.load('welcomeVideo.ts').WELCOME_COPY[language];
        const find = label => records.find(record => record.props.accessibilityLabel === label && record.props.onPress);
        const face = records.find(record => record.props.accessibilityLabel === copy.neo).box;
        const marks = records.find(record => record.props.accessibilityRole === 'progressbar').box;
        const shown = (chapter.captions.filter(line => line[0][1] <= middle(chapter)).at(-1) ?? chapter.captions[0]).map(([word]) => word).join(' ');
        const caption = records.find(record => record.type === 'Text' && record.text === shown);
        assert.ok(caption, `${chapter.id} shows "${shown}"`);
        const buttons = [copy.skip, copy.previous, copy.pause, copy.next, ...(chapter.id === 'start' ? [copy.startCourse] : [])].map(find);
        for (const button of buttons) {
          assert.ok(button, `${chapter.id} has every button`);
          assert.ok(button.box.height >= 48 && button.box.top >= 0 && button.box.top + button.box.height <= viewport.height + 1, `${chapter.id} buttons are on screen`);
        }
        const controls = Math.min(...buttons.slice(1).map(button => button.box.top));
        assert.ok(face.height >= 100 && face.top >= marks.top + marks.height, `${chapter.id}: Neo is clear of the progress marks`);
        assert.ok(face.top + face.height <= controls + 1, `${chapter.id}: Neo is clear of the buttons`);
        assert.ok(caption.box.top + caption.textHeight <= controls + 1, `${chapter.id}: the words are clear of the buttons`);
        const beside = caption.box.left >= face.left + face.width || caption.box.top >= face.top + face.height;
        assert.ok(beside, `${chapter.id}: the words are not on Neo`);
        find(copy.skip).props.onPress(); find(copy.skip).props.onPress();
        assert.equal(done, 1, 'leaving twice leaves once');
      }
    });
  }
}
