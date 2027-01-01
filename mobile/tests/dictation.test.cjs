// Optional end-of-lesson dictation (user decision 2026-12-03): taught, recorded
// lines; offered once after a full run; never part of the lesson score. Since
// 2026-12-05 a round is five lines and one photo, and the learner may ask for more.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

const mobile = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(mobile, file), 'utf8');
function load(file, mocks = {}) {
  const exports = {};
  const code = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('require', 'exports', code)(id => { assert.ok(id in mocks, id); return mocks[id]; }, exports);
  return exports;
}

const items = load('src/dictation/dictationItems.ts');
const asset = (id, text, purpose = 'prompt', mode = 'prompt') => ({ id, text, purpose, mode, variant: purpose });
const card = (slide_id, ...audio_assets) => ({ slide_id, audio_assets });

test('only taught single-line clips become dictation lines, once each', () => {
  const lesson = { id: 'l', content_revision: 1, cards: [
    card('L1', asset('a1', 'It is a watch.')),
    card('R1', asset('a2', 'A watch'), asset('a3', 'Yes, I do.', 'answer')),
    card('A1', asset('a4', 'Do you have headphones?', 'prompt-turn-1'), asset('a9', 'Ana necesita tu ayuda.', 'mission-intro')),
    card('S1', asset('a5', 'I have a watch.', 'prompt-turn-1', 'pronunciation_slow')),
    card('U1', asset('a6', 'I have a ____.'), asset('a7', 'it is a WATCH')),
    card('U2', asset('a8', 'one two three four five six seven eight nine ten')),
  ] };
  assert.deepEqual(items.dictationCandidates(lesson).map(item => item.asset.id), ['a1', 'a2', 'a3', 'a4']);
  assert.equal(items.dictationCandidates(lesson)[0].slideId, 'L1');
});

test('five lines a round, sentences first, kept in lesson order; the next round takes new lines first', () => {
  assert.equal(items.DICTATION_ITEM_COUNT, 5);
  const sentences = ['I have a watch.', 'Diego has a wallet.', 'Do you have a camera?', 'Ana has headphones.',
    'I have a phone.', 'Ben has a bag.', 'Do you have a pen?'];
  const lesson = { id: 'l', content_revision: 1, cards: [card('0', asset('w1', 'Watch')),
    ...sentences.map((text, i) => card(String(i + 1), asset(`s${i + 1}`, text))), card('9', asset('w2', 'A camera'))] };
  for (const seed of [0.1, 0.5, 0.9]) {
    let n = 0;
    const random = () => ((n++ * 7919 + seed * 1000) % 97) / 97;
    const picked = items.pickDictationItems(lesson, random);
    assert.equal(picked.length, items.DICTATION_ITEM_COUNT);
    assert.ok(picked.every(item => item.asset.id.startsWith('s')), 'sentences come before single words');
    const order = picked.map(item => Number(item.slideId));
    assert.deepEqual(order, [...order].sort((a, b) => a - b));
    // Another five: the four lines not yet dictated, topped up with one already done.
    const used = new Set(picked.map(item => item.asset.id));
    const next = items.pickDictationItems(lesson, random, items.DICTATION_ITEM_COUNT, used);
    assert.equal(next.length, 5);
    assert.equal(next.filter(item => !used.has(item.asset.id)).length, 4);
  }
  const short = { ...lesson, cards: lesson.cards.filter(c => ['0', '1', '9'].includes(c.slide_id)) };
  assert.deepEqual(items.pickDictationItems(short, () => 0.5).map(item => item.asset.id), ['w1', 's1', 'w2']);
  assert.deepEqual(items.pickDictationItems({ ...lesson, cards: [] }), []);
});

test('every shipped lesson, missions included, fills a round of five in the language it teaches', () => {
  const generated = path.join(mobile, 'src/generated');
  const empty = [];
  const narrated = [];
  let lessons = 0;
  for (const name of fs.readdirSync(generated)) {
    const lesson = JSON.parse(fs.readFileSync(path.join(generated, name), 'utf8'));
    if (!Array.isArray(lesson.cards)) continue;
    lessons++;
    if (items.pickDictationItems(lesson).length < items.DICTATION_ITEM_COUNT) empty.push(lesson.id);
    // Courses for English speakers voice the help language with bare teacher roles
    // (mission intros). A dictation line there must come from a target-language voice.
    if (/^(de|es|fr|it|pt)-/.test(name)) {
      for (const item of items.dictationCandidates(lesson)) {
        if (['teacher', 'co-teacher'].includes(item.asset.speaker_role)) narrated.push(`${lesson.id} ${item.asset.id}`);
      }
    }
  }
  assert.ok(lessons > 100, 'lesson files were found');
  assert.deepEqual(empty, []);
  assert.deepEqual(narrated, []);
});

test('"No me interesa" is remembered per learner and the profile switch undoes it', async () => {
  const store = new Map();
  const storage = { getItem: async k => store.get(k) ?? null, setItem: async (k, v) => { store.set(k, v); }, removeItem: async k => { store.delete(k); } };
  const { createDictationPreference } = load('src/dictation/dictationPreference.ts');
  const preference = createDictationPreference(storage);
  assert.equal(await preference.declined('a'), false);
  await preference.setDeclined('a', true);
  assert.equal(await preference.declined('a'), true);
  assert.equal(await preference.declined('b'), false);
  await preference.setDeclined('a', false);
  assert.equal(await preference.declined('a'), false);
  const broken = createDictationPreference({ getItem: async () => { throw new Error('x'); }, setItem: async () => { throw new Error('x'); }, removeItem: async () => undefined });
  assert.equal(await broken.declined('a'), false);
  await broken.setDeclined('a', true);
});

test('one photo of the round goes to the signed-in dictation endpoint with only canonical ids', async () => {
  const account = load('src/accountSession.ts');
  account.setAccountSession({ userId: 'a', generation: 'g', profileVersion: 1 });
  account.setAccessTokenProvider(async () => 'token');
  const calls = [];
  const reply = { legible: true, lines: [{ correct: true }] };
  const fetch = async (url, init) => { calls.push({ url, init }); return { ok: true, json: async () => reply }; };
  const api = load('src/tutorApi.ts', { 'expo/fetch': { fetch }, './config': { API_BASE_URL: 'https://fixture.invalid', APP_API_KEY: 'k' },
    './accountSession': account, './tutorSpeechStream': {}, './tutorPresentation': { tutorVoiceIntent: () => false },
    './lessonTutor': load('src/lessonTutor.ts') });
  const body = { lesson_id: 'l', content_revision: 2, lines: [{ slide_id: 'U1', asset_id: 'a1' }], image: 'abc' };
  assert.deepEqual(await api.gradeDictationSet(body), reply);
  assert.equal(calls[0].url, 'https://fixture.invalid/api/account/dictation/grade-set');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer token');
  assert.deepEqual(JSON.parse(calls[0].init.body), body);
  account.setAccessTokenProvider(async () => null);
  await assert.rejects(api.gradeDictationSet(body), /dictado/);
});

test('the offer follows only a full run and never touches the saved lesson result', () => {
  const screen = read('src/screens/LessonScreen.tsx');
  const gate = screen.slice(screen.indexOf('const offerDictation = useCallback'), screen.indexOf('const advance = useCallback'));
  for (const condition of ['(dictationDeclined && !qaMode)', "completedLessonMode !== 'standard'", 'getAccountSession()', 'dictationCameraAvailable()']) {
    assert.ok(gate.includes(condition), `the offer checks ${condition}`);
  }
  assert.equal((screen.match(/offerDictation\(\);/g) || []).length, 2, 'offered only where a full run reaches its last card');
  // QA shows it too, even after `No me interesa`, so testers can always reach it (2026-12-04).
  assert.doesNotMatch(gate, /lesson \|\| qaMode/);
  // A repeated end-of-lesson advance never restarts a dictation already offered or running.
  assert.ok(gate.includes("setDictation(current => current ?? { phase: 'offer', items, brief })"));
  // The camera backgrounds the app: coming back must not replay the last card's advance,
  // which finished the lesson again, reset the offer and dropped the photo (2026-12-04 phone test).
  const resume = screen.slice(screen.indexOf('if (!appWasInterruptedRef.current) return;'));
  assert.match(resume, /^if \(!appWasInterruptedRef\.current\) return;\s+appWasInterruptedRef\.current = false;\s+(\/\/.*\s+)*if \(isCompleteRef\.current\) return;/);
  const session = read('src/components/DictationSession.tsx');
  assert.match(session, /scanning\.current = true;\s+try \{ photo = await takeDictationPhoto\(\);/);
  assert.match(session, /step === 'listen' && active && !scanning\.current/);
  // The result is saved by the isComplete effect before the offer shows; the
  // dictation screens neither read nor write lesson results or progress.
  for (const file of ['src/components/DictationOffer.tsx', 'src/components/DictationSession.tsx', 'src/dictation/dictationItems.ts']) {
    assert.doesNotMatch(read(file), /lessonResult|persistResult|LessonResult|lessonProgress|card-attempts/, file);
  }
  const offer = read('src/components/DictationOffer.tsx');
  for (const label of ['¡Sí, vamos!', 'Ahora no', 'No me interesa']) assert.ok(offer.includes(`ui(lang, '${label}')`), label);
  // No spelling framing: spelling and the alphabet stay out of the courses (2026-11-20).
  for (const file of ['src/components/DictationOffer.tsx', 'src/components/DictationSession.tsx']) {
    assert.doesNotMatch(read(file), /deletre|ortograf|spell/i, file);
  }
});

test('the invitation is spoken in every help language: Neo on video in Spanish and English, the squirrel elsewhere', () => {
  // User requests 2026-12-04 (spoken) and 2026-12-31 (Neo, and the steps shown rather than listed).
  const invite = read('src/dictation/dictationInvite.ts');
  const { UI_ENGLISH } = load('src/uiText.ts');
  const script = JSON.parse(read('../scripts/dictation_invite_script.json'));
  const times = JSON.parse(read('src/generated/dictation-invite.json'));
  for (const lang of ['es', 'en']) {
    const asset = `assets/dictation/neo-invite-${lang}-v1.mp4`;
    assert.ok(invite.includes(`video: require('../../${asset}')`), lang);
    const { size } = fs.statSync(path.join(mobile, asset));
    assert.ok(size > 100_000 && size < 1_000_000, `${asset} is ${size} bytes`);
    const [{ captions, cues, end }] = times[lang];
    assert.equal(captions.flat().map(([word]) => word).join(' '), script[lang].invite.replace(/\{\w+\}/g, ''), `${lang} shows what was recorded`);
    assert.ok(end < 20, `${lang} stays under 20 seconds (user, 2026-12-31), not ${end} s`);
    assert.ok(cues.paper <= 2.5 && captions[0].at(-1)[1] < cues.paper - 0.25, `${lang}: the short invitation is the whole first sentence, about two seconds`);
    const order = ['paper', 'write', 'second', 'camera', 'shoot', 'check', 'remember'].map(cue => cues[cue]);
    assert.ok(order.every((at, index) => at > (order[index - 1] ?? 0) && at < end), `${lang} cues in order`);
  }
  // The learner must not think they take a photo elsewhere and upload it.
  assert.match(script.es.invite, /^¡Vamos al siguiente nivel![^]*la cámara se abre aquí mismo[^]*¡Te recomiendo hacerlo siempre que puedas!$/);
  assert.match(script.en.invite, /^Let's go to the next level![^]*the camera opens right here[^]*I recommend doing it as much as you can!$/);
  for (const lang of ['de', 'fr']) {
    const asset = `assets/dictation/invite-${lang}-v2.mp3`;
    assert.ok(invite.includes(`${lang}: { audio: require('../../${asset}')`), lang);
    assert.ok(fs.statSync(path.join(mobile, asset)).size > 50_000, `${asset} is a real recording`);
  }
  const offer = read('src/components/DictationOffer.tsx');
  for (const line of ['¡Vamos al siguiente nivel!', 'Si tienes libreta y lápiz a la mano, vamos a hacer un dictado.',
    'Muy recomendado', 'Escribir te ayuda a recordar mucho mejor. ¡Hazlo siempre que puedas!', '¿Cómo funciona?',
    'Escucha y escribe', 'Una foto aquí mismo', 'Yo la reviso', 'La cámara se abre aquí. No tienes que guardar ni subir nada.']) {
    assert.ok(offer.includes(`ui(lang, '${line}')`), line);
    assert.ok(line in UI_ENGLISH, line);
  }
  // Leaving the app silences both speakers, and every button stops them before moving on.
  assert.equal((offer.match(/if \(!active\) \{ quiet\(\); return; \}/g) || []).length, 2);
  for (const action of ['onStart', 'onSkip', '() => onDecline(true)']) assert.ok(offer.includes(`onPress={leave(${action})}`), action);
  assert.match(read('src/screens/LessonScreen.tsx'), /<DictationOffer active=\{isForegroundActive\} brief=\{dictation\.brief\} target=\{lessonTargetLanguage \?\? 'en'\}/);
});

test('the first three invitations explain, later ones only ask, and declining says where to turn it back on', async () => {
  // User decisions 2026-12-31.
  const store = new Map();
  const { createDictationPreference, FULL_INVITATIONS } = load('src/dictation/dictationPreference.ts');
  const preference = createDictationPreference({ getItem: async k => store.get(k) ?? null, setItem: async (k, v) => { store.set(k, v); }, removeItem: async k => { store.delete(k); } });
  assert.equal(FULL_INVITATIONS, 3);
  assert.equal(await preference.shown('a'), 0);
  await preference.setShown('a', 3);
  assert.equal(await preference.shown('a'), 3);
  assert.equal(await preference.shown('b'), 0);
  await preference.setDeclined('a', true);
  await preference.setDeclined('a', false);
  assert.equal(await preference.shown('a'), 3, 'the opt-out and the count are separate');
  const screen = read('src/screens/LessonScreen.tsx');
  assert.match(screen, /const brief = dictationShown\.current >= FULL_INVITATIONS;/);
  const offer = read('src/components/DictationOffer.tsx');
  assert.match(offer, /if \(declined\) return <Declined onClose=\{props\.onSkip\} onUndo=\{\(\) => decline\(false\)\} \/>/);
  for (const line of ['¿Cambias de opinión? Actívalo otra vez cuando quieras en tu perfil.', 'Dictado al final de la lección', 'Mejor sí, sigue ofreciéndolo']) assert.ok(offer.includes(`ui(lang, '${line}')`), line);
  // The name on that screen is the profile switch's own.
  assert.ok(read('src/screens/ProfileScreen.tsx').includes("ui(lang, 'Dictado al final de la lección')"));
});

test('the camera button reads in full and the panel stays on screen in landscape', () => {
  const session = read('src/components/DictationSession.tsx');
  assert.ok(session.includes("ui(lang, 'Listo, tomar foto')"));
  // Beside the squirrel a full-width panel ran off the screen and cut the button (2026-12-04).
  assert.match(session, /styles\.panel, landscape \? styles\.panelLandscape : null/);
  assert.match(session, /panelLandscape: \{ flex: 1, width: undefined \}/);
});

test('the dictation has no score screen and ends on the lesson result', () => {
  // User request 2026-12-04: no stars or "N de 3 correctas"; the lesson's own result celebrates.
  const session = read('src/components/DictationSession.tsx');
  assert.doesNotMatch(session, /'summary'|correctas|Stars|mission-finale/);
  assert.match(session, /const finish = useCallback\(\(\) => \{ stopAudio\(\); onDone\(\); \}/);
  const screen = read('src/screens/LessonScreen.tsx');
  assert.match(screen, /<DictationSession [^>]*onDone=\{\(\) => setDictation\(null\)\}/s);
  assert.match(screen, /<LessonResultScreen result=\{lessonResult\}/);
});

test('a round plays five lines, grades one photo, then offers five more or the way on', () => {
  // User request 2026-12-05.
  const session = read('src/components/DictationSession.tsx');
  // Only the last line opens the camera; the others move on to the next line.
  assert.match(session, /\{isLast \? <>[\s\S]*'Listo, tomar foto'[\s\S]*: <Button [^>]*'Siguiente frase'/);
  // One request for the whole round, with every line of it.
  assert.equal((session.match(/gradeDictationSet\(/g) || []).length, 1);
  assert.match(session, /lines: items\.map\(line => \(\{ slide_id: line\.slideId, asset_id: line\.asset\.id \}\)\)/);
  assert.doesNotMatch(session, /gradeDictation\(/);
  // After the result: another five (new lines first) or on to the lesson result.
  assert.ok(session.includes("ui(lang, '¿Otras {count} frases o continuamos?', { count: DICTATION_ITEM_COUNT })"));
  assert.ok(session.includes("label={ui(lang, 'Otras {count} frases', { count: DICTATION_ITEM_COUNT })} onPress={anotherRound}"));
  assert.match(session, /pickDictationItems\(lesson, Math\.random, DICTATION_ITEM_COUNT, dictated\)/);
  assert.match(session, /label=\{ui\(lang, 'Continuar'\)\} onPress=\{finish\}/);
});

test('after a round with mistakes the learner can repeat only the lines they missed', () => {
  // User request 2026-12-07.
  const session = read('src/components/DictationSession.tsx');
  // The missed lines are the round's lines read wrong, in the same order (results come back in the order asked).
  assert.match(session, /const missed = step === 'result' && lines \? items\.filter\(\(_, position\) => lines\[position\] && !lines\[position\]\.correct\) : \[\];/);
  // Repeating starts a new round of just those lines; they count as dictated for the next "Otras 5 frases".
  assert.match(session, /const repeatMissed = useCallback\(\(\) => \{[\s\S]*?setUsed\([\s\S]*?setItems\(missed\);[\s\S]*?setLines\(null\);[\s\S]*?setIndex\(0\);[\s\S]*?setStep\('listen'\);/);
  // Offered only when something was missed, next to another five and the way on.
  assert.match(session, /\{missed\.length \? <>[\s\S]*'¿Repetimos las que fallaste\?'[\s\S]*onPress=\{repeatMissed\}[\s\S]*onPress=\{anotherRound\}[\s\S]*?<\/> : <>/);
  assert.ok(session.includes("ui(lang, 'Repetir las {count} que fallé', { count: missed.length })"));
  assert.ok(session.includes("ui(lang, 'Repetir la que fallé')"));
  // A one-line round asks for a photo of "the line", never "las 1 frases".
  assert.ok(session.includes("items.length === 1 ? ui(lang, 'Ahora toma una foto de la frase.')"));
});

test('the guided camera frames only the new lines and lets the learner check them', () => {
  // User request 2026-12-24: a guided photo that says to focus on the new text.
  const guided = read('src/components/GuidedDictationCamera.tsx');
  for (const line of ['Enfoca solo tu frase nueva.', 'Enfoca solo tus {count} frases nuevas.', 'Deja fuera lo que escribiste antes.', 'Sí, revisar', 'Otra foto']) {
    assert.ok(guided.includes(`ui(lang, '${line}'`), line);
  }
  // The photo is cut to the frame, and only the checked cut-out is sent.
  assert.match(guided, /await cropToFrame\(taken, shape, frame\)/);
  assert.match(guided, /'Sí, revisar'\)\} onPress=\{\(\) => onPhoto\(photo\.base64\)\}/);
  // A 4:3 preview shows exactly what the photo holds; other ratios crop the preview on Android.
  assert.match(guided, /ratio="4:3"/);
  assert.match(guided, /onMountError=\{onUnavailable\}/);
  assert.match(guided, /setTimeout\(onUnavailable, START_MS\)/);
  assert.match(guided, /if \(reduceMotion \|\| photo \|\| !active\)/);
  const session = read('src/components/DictationSession.tsx');
  assert.match(session, /if \(!guidedCameraAvailable\(\)\) \{ await phoneCamera\(\); return; \}/);
  assert.match(session, /<GuidedDictationCamera [^>]*lineCount=\{items\.length\}/);
  const plugin = require('../app.json').expo.plugins.find(entry => entry[0] === 'expo-camera');
  assert.equal(plugin[1].barcodeScannerEnabled, false);
});

test('the cut-out matches the frame on screen, whichever way the photo is saved', () => {
  const native = present => load('src/dictation/dictationCamera.ts', {
    '@react-native-async-storage/async-storage': { __esModule: true, default: { getItem: async () => null, setItem: async () => undefined } },
    expo: { requireOptionalNativeModule: name => (present.includes(name) ? {} : null) },
    'react-native': { Platform: { OS: 'android', constants: { uiMode: 'normal' } } },
  });
  const older = native(['ExponentImagePicker', 'ExpoImageManipulator']);
  assert.equal(older.dictationCameraAvailable(), true, 'an older build keeps the dictation');
  assert.equal(older.guidedCameraAvailable(), false);
  const camera = native(['ExponentImagePicker', 'ExpoImageManipulator', 'ExpoCamera']);
  assert.equal(camera.guidedCameraAvailable(), true);

  const frame = { width: .9, height: .5 };
  assert.deepEqual(camera.frameCrop({ width: 3000, height: 4000 }, 3 / 4, frame), { originX: 60, originY: 880, width: 2880, height: 2240 });
  // Saved a quarter turn from the screen: the same paper, with the sides swapped.
  assert.deepEqual(camera.frameCrop({ width: 4000, height: 3000 }, 3 / 4, frame), { originX: 880, originY: 60, width: 2240, height: 2880 });
  // Every round size, both ways round and other photo shapes stay inside the photo.
  for (const landscape of [false, true]) {
    let last = 0;
    for (let count = 1; count <= 5; count++) {
      const size = camera.dictationFrame(count, landscape);
      assert.ok(size.height > last && size.height <= .9 && size.width <= .92);
      last = size.height;
      for (const photo of [{ width: 3000, height: 4000 }, { width: 4000, height: 3000 }, { width: 2160, height: 3840 }, { width: 3000, height: 3000 }]) {
        const crop = camera.frameCrop(photo, landscape ? 4 / 3 : 3 / 4, size);
        assert.ok(crop.originX >= 0 && crop.originY >= 0 && crop.width > 0 && crop.height > 0);
        assert.ok(crop.originX + crop.width <= photo.width && crop.originY + crop.height <= photo.height);
      }
    }
  }
});

test('the camera stays optional on Android so Play keeps devices without one', () => {
  // 2026-12-07: without uses-feature required=false, Play treated the camera as
  // required and the 1.9.0 tester release dropped 457 devices (tablets, Chromebooks, cars, a TV).
  const plugin = require('../plugins/withOptionalCamera');
  assert.deepEqual(plugin.OPTIONAL_CAMERA_FEATURES, ['android.hardware.camera', 'android.hardware.camera.autofocus']);
  const features = manifest => manifest.manifest['uses-feature'].map(feature => feature.$);
  const fresh = plugin.markCameraOptional({ manifest: { $: {}, 'uses-permission': [{ $: { 'android:name': 'android.permission.CAMERA' } }] } });
  assert.deepEqual(features(fresh), [
    { 'android:name': 'android.hardware.camera', 'android:required': 'false' },
    { 'android:name': 'android.hardware.camera.autofocus', 'android:required': 'false' },
  ]);
  // A library that declares the camera required is overruled, and a second run adds nothing.
  const declared = plugin.markCameraOptional({ manifest: { 'uses-feature': [{ $: { 'android:name': 'android.hardware.camera', 'android:required': 'true' } }] } });
  assert.deepEqual(features(plugin.markCameraOptional(declared)), features(fresh));
  const config = require('../app.config.js')({ config: require('../app.json').expo });
  assert.ok(config.plugins.includes('./plugins/withOptionalCamera'), 'app.config.js applies the plugin');
  assert.ok(config.android.permissions.includes('android.permission.CAMERA'));

  // A device without a camera app says so once, goes on, and is never offered the dictation again.
  const camera = read('src/dictation/dictationCamera.ts');
  assert.match(camera, /if \(!isMissingCameraError\(error\)\) throw error;\s+markCameraMissing\(\);\s+return \{ noCamera: true \};/);
  assert.match(camera, /pickerInstalled && manipulatorInstalled && !cameraMissing/);
  assert.match(camera, /new Set\(\['tv', 'car', 'watch'\]\)/);
  const session = read('src/components/DictationSession.tsx');
  assert.match(session, /if \('noCamera' in photo\) \{ setStep\('noCamera'\); return; \}/);
  assert.match(session, /step === 'noCamera' \? <>[\s\S]*'Este dispositivo no tiene cámara para leer tu papel\.'[\s\S]*onPress=\{finish\}/);
  const { UI_ENGLISH } = load('src/uiText.ts');
  assert.ok('Este dispositivo no tiene cámara para leer tu papel.' in UI_ENGLISH);
});

test('the missing-camera rejection from expo-image-picker is recognised, other errors are not', () => {
  const asyncStore = new Map();
  const camera = load('src/dictation/dictationCamera.ts', {
    '@react-native-async-storage/async-storage': { __esModule: true, default: {
      getItem: async key => asyncStore.get(key) ?? null, setItem: async (key, value) => { asyncStore.set(key, value); } } },
    expo: { requireOptionalNativeModule: () => ({}) },
    'react-native': { Platform: { OS: 'android', constants: { uiMode: 'normal' } } },
  });
  assert.equal(camera.isMissingCameraError({ code: 'ERR_MISSING_ACTIVITY_TO_HANDLE_INTENT' }), true);
  assert.equal(camera.isMissingCameraError(new Error("Failed to resolve activity to handle the intent of type 'null'")), true);
  assert.equal(camera.isMissingCameraError(new Error('User rejected permissions')), false);
  assert.equal(camera.isMissingCameraError(undefined), false);
  assert.equal(camera.dictationCameraAvailable(), true);
  const tv = load('src/dictation/dictationCamera.ts', {
    '@react-native-async-storage/async-storage': { __esModule: true, default: { getItem: async () => null, setItem: async () => undefined } },
    expo: { requireOptionalNativeModule: () => ({}) },
    'react-native': { Platform: { OS: 'android', constants: { uiMode: 'tv' } } },
  });
  assert.equal(tv.dictationCameraAvailable(), false, 'a TV is never offered the dictation');
});
