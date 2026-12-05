// First impression (user picks 2026-12-05: logo A "soft depth", mascot B "soft 3D"):
// the launch screen, the welcome screen, the logo's depth, the squirrel, and the app icon
// with the phone's own launch picture.
// docs/product/project-guardrails.md, "First impression".
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const mobile = path.resolve(__dirname, '..');
const repository = path.resolve(mobile, '..');
const read = (file) => fs.readFileSync(path.join(mobile, file), 'utf8');
const bytes = (file) => fs.readFileSync(path.join(mobile, file));
const png = (file) => {
  const data = bytes(file);
  assert.equal(data.toString('latin1', 1, 4), 'PNG', `${file} is not a PNG`);
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20), colourType: data[25] };
};
const sourceFiles = (directory) => fs.readdirSync(path.join(mobile, directory), { withFileTypes: true })
  .flatMap((entry) => (entry.isDirectory() ? sourceFiles(`${directory}/${entry.name}`) : /\.tsx?$/.test(entry.name) ? [`${directory}/${entry.name}`] : []));

// --- The squirrel: one soft 3D set, same frame meanings and sizes as before.
const frames = ['listening', 'grading'].flatMap((name) => [1, 2, 3, 4, 5, 6].map((frame) => `assets/mascots/soft3d/${name}-0${frame}.png`));
for (const file of frames) {
  assert.deepEqual(png(file), { width: 512, height: 512, colourType: 6 }, `${file} must be a 512x512 transparent frame`);
}
for (const file of ['assets/mascots/soft3d/celebrating.png', 'assets/mascots/soft3d/waving.png']) {
  assert.deepEqual(png(file), { width: 768, height: 768, colourType: 6 }, `${file} must be a 768x768 transparent picture`);
}
for (const file of ['App.tsx', ...sourceFiles('src')]) {
  assert.doesNotMatch(read(file), /assets\/mascots\/(?!soft3d\/)/, `${file} loads a squirrel from outside the soft 3D set`);
}
for (const [file, picture] of [
  ['src/components/PronunciationPractice.tsx', 'listening-01.png'],
  ['src/components/PronunciationPractice.tsx', 'grading-06.png'],
  ['src/components/DictationMascot.tsx', 'grading-06.png'],
  ['src/components/DictationMascot.tsx', 'celebrating.png'],
  ['src/components/LessonResultScreen.tsx', 'celebrating.png'],
  ['src/components/ConstructionCelebration.tsx', 'celebrating.png'],
  ['src/components/SentenceHelpOverlay.tsx', 'listening-06.png'],
  ['src/components/PlayfulLoading.tsx', 'listening-06.png'],
  ['src/components/WelcomeScreen.tsx', 'waving.png'],
]) {
  assert.ok(read(file).includes(`assets/mascots/soft3d/${picture}`), `${file} must show ${picture} from the soft 3D set`);
}
// The web app shows the same squirrel (mobile/assets is not deployed with it).
for (const [web, native] of [
  ['frontend/public/mascots/squirrel-professor-celebrating-v1.png', 'assets/mascots/soft3d/celebrating.png'],
  ['frontend/public/mascots/squirrel-professor-goodbye-v1.png', 'assets/mascots/soft3d/listening-06.png'],
  ['frontend/public/lesson-help-avatar.png', 'assets/mascots/soft3d/listening-06.png'],
]) {
  assert.ok(fs.readFileSync(path.join(repository, web)).equals(bytes(native)), `${web} must be the same file as mobile/${native}`);
}

// --- The logo: depth, in the same pixel sizes, so the logo-size rule still holds.
assert.deepEqual(png('assets/neoglot-header-logo.png'), { width: 950, height: 414, colourType: 6 });
assert.deepEqual(png('assets/neoglot-logo-trimmed.png'), { width: 736, height: 182, colourType: 6 });
for (const [depth, flat] of [
  ['assets/neoglot-header-logo.png', 'assets/brand-source/neoglot-header-logo-flat.png'],
  ['assets/neoglot-logo-trimmed.png', 'assets/brand-source/neoglot-logo-trimmed-flat.png'],
]) {
  assert.deepEqual(png(flat), png(depth), `${flat} is the flat original of ${depth}`);
  assert.ok(!bytes(flat).equals(bytes(depth)), `${depth} must carry the depth, not the flat artwork`);
}
// The launch pieces share one canvas so they stack exactly.
for (const piece of ['bubble-left', 'bubble-right', 'lens']) {
  assert.deepEqual(png(`assets/launch/${piece}.png`), { width: 952, height: 608, colourType: 6 });
}
assert.deepEqual(png('assets/launch/wordmark.png'), { width: 1038, height: 304, colourType: 6 });

// --- The launch screen.
const launch = read('src/components/LaunchScreen.tsx');
assert.match(launch, /const MARK_RATIO = 608 \/ 952;/);
assert.match(launch, /const WORD_RATIO = 304 \/ 1038;/);
assert.match(launch, /accessibilityRole="progressbar"/, 'the launch screen is one progress state for screen readers');
assert.match(launch, /accessibilityLabel=\{label\}/);
assert.match(launch, /useReducedMotion\(\)/);
assert.match(launch, /if \(reduceMotion\) \{\s*intro\.setValue\(1\);/, 'reduced motion shows the finished logo');
assert.match(launch, /let introStartedAt: number \| null = null;/, 'the cold-start gates share one clock');
assert.ok((launch.match(/useNativeDriver: true/g) || []).length >= 2, 'the opening and the wave run off the JS thread');
assert.doesNotMatch(launch, /useNativeDriver: false/);
assert.match(launch, /textReady \? \(/, 'no text is drawn before the typeface is ready');
assert.doesNotMatch(launch, /expo-audio|expo-av|createAudioPlayer/, 'the launch plays no sound: none was chosen');

const app = read('App.tsx');
assert.equal((app.match(/<LaunchScreen (?:textReady=\{false\} )?\/>/g) || []).length, 3, 'three cold-start sites show the launch screen');
assert.match(app, /fontsReady \? \([\s\S]*?\) : \(\s*<LaunchScreen textReady=\{false\} \/>/, 'before the typeface loads the launch screen shows the logo only');
assert.match(launch, /label = ui\(deviceHelpLanguage\(\), 'Preparando Neoglot…'\)/, 'the status line is in the device language');
assert.match(read('src/components/BundledLessonImagesGate.tsx'), /if \(status === 'loading'\) return <LaunchScreen label=/);

const gate = read('src/components/AccountGate.tsx');
assert.match(gate, /return <LaunchScreen label=\{ui\(lang, 'Preparando tu cuenta…'\)\} \/>;/);
assert.match(gate, /onPrimary=\{\(\) => isSignedIn \? void restore\(\) : void open\('sign-up'\)\}/, '"Empezar" creates an account');
assert.match(gate, /onSecondary=\{\(\) => isSignedIn \? void leave\(\) : void open\('sign-in'\)\}/, '"Ya tengo una cuenta" signs in');
assert.match(gate, /restoreFailed=\{!!isSignedIn\}/);

// --- The welcome screen.
const welcome = read('src/components/WelcomeScreen.tsx');
for (const text of ['Aprende idiomas. Habla con confianza.', 'Lecciones cortas con fotos y audio. Hablas desde el primer día.',
  'Empezar', 'Ya tengo una cuenta', 'Reintentar', 'Cerrar sesión', 'Tu aprendizaje, contigo', 'Las voces de práctica pueden ser generadas con IA.']) {
  assert.ok(welcome.includes(`'${text}'`), `the welcome screen must say "${text}"`);
}
assert.match(welcome, /languageOffers\(courseCatalogs as CourseIndexEntry\[\]\)\.filter\(offer => offer\.help\.length > 0\)/,
  'the flags show only languages this build can teach');
assert.match(welcome, /if \(reduceMotion\) return undefined;/);
assert.match(welcome, /<Button label=\{ui\(lang, restoreFailed \? 'Reintentar' : 'Empezar'\)\} onPress=\{onPrimary\} \/>/);
assert.doesNotMatch(welcome, /startHostedAuth|useAuth/, 'account logic stays in AccountGate');

// --- "Hello" once per taught language, in the onboarding order.
const greetings = read('src/components/GreetingCycle.tsx');
assert.match(greetings, /export const GREETINGS = \['Hello', 'Hola', 'Hallo', 'Bonjour', 'Ciao', 'Olá'\] as const;/);
assert.match(read('src/learnerLanguages.ts'), /TARGET_ORDER: readonly TargetLanguage\[\] = \['en', 'es', 'de', 'fr', 'it', 'pt'\]/);
assert.match(greetings, /importantForAccessibility="no-hide-descendants"/, 'the greetings are decoration');
assert.match(greetings, /if \(reduceMotion\) \{\s*turn\.setValue\(0\);\s*return undefined;/, 'reduced motion shows the first greeting only');
assert.match(greetings, /let cycleStartedAt: number \| null = null;/, 'screens that follow each other share the greeting clock');

// --- Every help language has the new text.
const text = read('src/uiText.ts');
for (const key of ['Aprende idiomas. Habla con confianza.', 'Lecciones cortas con fotos y audio. Hablas desde el primer día.',
  'Ya tengo una cuenta', 'Preparando Neoglot…', 'Preparando imágenes…']) {
  assert.equal(text.split(new RegExp(`['"]${key.replace(/[.…]/g, '\\$&')}['"]: `)).length - 1, 3, `"${key}" needs English, German and French`);
}

// --- The logo's colours are their own tokens and never double as a meaning.
const colours = read('src/theme/colors.ts');
const brand = colours.match(/brand: \{([\s\S]*?)\}/)[1].match(/#[0-9a-f]{6}/g);
assert.equal(brand.length, 3);
const elsewhere = colours.replace(/brand: \{[\s\S]*?\}/, '');
for (const colour of brand) assert.ok(!elsewhere.includes(colour), `${colour} is a brand colour and also something else`);

// --- The app icon and the phone's own launch picture (user go-ahead 2026-12-05; native build).
const zlib = require('node:zlib');
/** Reads an 8-bit RGB or RGBA PNG, the kind scripts/build_brand_depth.py writes, pixel by pixel. */
const pixels = (file) => {
  const data = bytes(file);
  const { width, height, colourType } = png(file);
  assert.ok(data[24] === 8 && (colourType === 2 || colourType === 6) && data[28] === 0, `${file} must be a plain 8-bit RGB or RGBA PNG`);
  const size = colourType === 6 ? 4 : 3;
  const packed = [];
  for (let at = 8; at < data.length;) {
    const length = data.readUInt32BE(at);
    if (data.toString('latin1', at + 4, at + 8) === 'IDAT') packed.push(data.subarray(at + 8, at + 8 + length));
    at += length + 12;
  }
  const raw = zlib.inflateSync(Buffer.concat(packed));
  const stride = width * size;
  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x += 1) {
      const left = x >= size ? out[y * stride + x - size] : 0;
      const up = y > 0 ? out[(y - 1) * stride + x] : 0;
      const corner = x >= size && y > 0 ? out[(y - 1) * stride + x - size] : 0;
      const toLeft = Math.abs(up - corner);
      const toUp = Math.abs(left - corner);
      const toCorner = Math.abs(left + up - 2 * corner);
      const nearest = toLeft <= toUp && toLeft <= toCorner ? left : toUp <= toCorner ? up : corner;
      const predicted = [0, left, up, (left + up) >> 1, nearest][filter];
      out[y * stride + x] = (raw[y * (stride + 1) + 1 + x] + predicted) & 255;
    }
  }
  return { width, height, at: (x, y) => [...out.subarray(y * stride + x * size, y * stride + x * size + size)] };
};
/** The farthest pixel from the picture's centre that passes `test`, as a share of the picture's width. */
const reach = (picture, test) => {
  let farthest = 0;
  for (let y = 0; y < picture.height; y += 1) {
    for (let x = 0; x < picture.width; x += 1) {
      if (test(picture.at(x, y))) farthest = Math.max(farthest, Math.hypot(x - (picture.width - 1) / 2, y - (picture.height - 1) / 2) / picture.width);
    }
  }
  return farthest;
};
const appConfig = JSON.parse(read('app.json')).expo;
// One bubble, lit like the logo, in every copy; the flat original stays as the source.
assert.equal(appConfig.icon, './assets/icon.png');
assert.deepEqual(png('assets/icon.png'), { width: 1254, height: 1254, colourType: 2 });
assert.deepEqual(png('assets/brand-source/icon-flat.png'), png('assets/icon.png'), 'the flat icon is the source of the lit one');
assert.ok(!bytes('assets/brand-source/icon-flat.png').equals(bytes('assets/icon.png')), 'the app icon must carry the depth');
assert.deepEqual(png('assets/play-store-icon.png'), { width: 512, height: 512, colourType: 6 });
assert.deepEqual(png('assets/favicon.png'), { width: 48, height: 48, colourType: 6 });
// Android shows the middle 72 of the icon layer's 108 units and may round it to a circle:
// the whole bubble stays inside the 66-unit safe circle and only cream reaches the cut.
assert.equal(appConfig.android.adaptiveIcon.foregroundImage, './assets/android-icon-foreground.png');
const foreground = pixels('assets/android-icon-foreground.png');
assert.equal(foreground.width, foreground.height);
const cream = foreground.at(0, 0);
const offCream = (pixel) => Math.abs(pixel[0] - cream[0]) + Math.abs(pixel[1] - cream[1]) + Math.abs(pixel[2] - cream[2]);
assert.ok(reach(foreground, (pixel) => offCream(pixel) > 150) <= 33 / 108, 'the bubble must fit the launcher safe zone, or Android cuts it off');
assert.ok(reach(foreground, (pixel) => offCream(pixel) > 12) <= 36 / 108, 'nothing but cream may reach the edge Android cuts');
// The launch picture: the same bubble on the app's page colour, set once in the app config.
const launchPicture = appConfig.plugins.find((plugin) => Array.isArray(plugin) && plugin[0] === 'expo-splash-screen');
assert.ok(launchPicture, 'the phone launch picture is configured through expo-splash-screen');
const page = read('src/theme/colors.ts').match(/page: '(#[0-9a-f]{6})'/)[1];
assert.deepEqual(launchPicture[1], { backgroundColor: page, image: './assets/splash-icon.png', imageWidth: 200 },
  'the launch picture sits on the page colour, so the launch screen takes over without a flash');
assert.ok(JSON.parse(read('package.json')).dependencies['expo-splash-screen'], 'expo-splash-screen keeps the picture up until the first screen is drawn');
const picture = pixels('assets/splash-icon.png');
assert.deepEqual([picture.width, picture.height, picture.at(0, 0)[3]], [1024, 1024, 0], 'the launch picture is 1024x1024 on a clear background');
// Android draws it `imageWidth` wide on a 288-unit canvas and shows the middle 192 as a circle.
assert.ok(reach(picture, (pixel) => pixel[3] > 4) <= 96 / launchPicture[1].imageWidth, 'the bubble and its shadow must stay inside the circle Android shows');
assert.ok(reach(picture, (pixel) => pixel[3] > 200) >= 0.38, 'the bubble should fill the launch circle, not float small in it');
// Installed builds without the module still take updates: the app's code never asks for it.
for (const file of ['App.tsx', 'index.ts', ...sourceFiles('src')]) {
  assert.doesNotMatch(read(file), /expo-splash-screen/, `${file} must not import expo-splash-screen; an update would break builds that lack it`);
}

console.log('First impression checks passed.');
