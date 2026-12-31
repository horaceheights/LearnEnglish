// Design system (approved 2026-11-30): colours, type and shared controls have one
// home. A file that has moved to the system must not grow its own values again.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const mobile = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(mobile, file), 'utf8');
const filesIn = (directory) => fs.readdirSync(path.join(mobile, directory))
  .filter((name) => /\.tsx?$/.test(name)).map((name) => `${directory}/${name}`);

// Screens and components already moved to the design system. Add a file here in
// the pull request that moves it; from then on it reads tokens only.
const MIGRATED = [
  'src/components/AccountGate.tsx',
  'src/components/BrandHeader.tsx',
  'src/components/ContentDownloadsPanel.tsx',
  'src/components/DailyGoalCard.tsx',
  'src/components/DictationMascot.tsx',
  'src/components/DictationOffer.tsx',
  'src/components/DictationSession.tsx',
  'src/components/GreetingCycle.tsx',
  'src/components/GuidedDictationCamera.tsx',
  'src/components/LaunchScreen.tsx',
  'src/components/CourseLevelCards.tsx',
  'src/components/CourseDownloadBanner.tsx',
  'src/components/LegacyProgressImportDialog.tsx',
  'src/components/LessonPracticeEntry.tsx',
  'src/components/LessonResultScreen.tsx',
  'src/components/LessonRetakePrompt.tsx',
  'src/components/LessonSectionBriefing.tsx',
  'src/components/LessonTutorSheet.tsx',
  'src/components/MissionCompletion.tsx',
  'src/components/ReminderOffer.tsx',
  'src/components/ReminderSchedule.tsx',
  'src/components/ReminderSettingsCard.tsx',
  'src/components/SectionHost.tsx',
  'src/components/WelcomeScreen.tsx',
  'src/screens/LanguageMenuScreen.tsx',
  'src/screens/OnboardingScreen.tsx',
  'src/screens/ProfileScreen.tsx',
  'src/screens/WelcomeVideoScreen.tsx',
];

const HEX = /#[0-9a-fA-F]{3,8}\b/g;
const RAW_COLOUR = /\brgba?\(/g;

for (const file of [...filesIn('src/ui'), ...MIGRATED]) {
  const source = read(file).replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.deepEqual(source.match(HEX) || [], [], `${file} writes its own hex colour; read it from src/theme`);
  assert.deepEqual(source.match(RAW_COLOUR) || [], [], `${file} writes its own rgb colour; read it from src/theme`);
  assert.doesNotMatch(source, /fontWeight\s*:/, `${file} sets a numeric font weight; use a typography variant`);
  assert.doesNotMatch(source, /fontSize\s*:/, `${file} sets its own font size; use a typography variant`);
}

// The lesson stage palette keeps its single approved home.
const colours = read('src/theme/colors.ts');
assert.match(colours, /import \{ LESSON_STAGE_COLORS \} from '\.\.\/lessonStageTheme'/);
for (const stage of read('src/lessonStageTheme.ts').match(HEX)) {
  assert.ok(!colours.includes(stage), `src/theme/colors.ts repeats the stage colour ${stage}`);
}

// One typeface, one face per weight, nothing smaller than 12.
const typography = read('src/theme/typography.ts');
assert.doesNotMatch(typography, /fontWeight/);
const sizes = [...typography.matchAll(/fontSize: (\d+)/g)].map((match) => Number(match[1]));
assert.ok(sizes.length >= 6 && Math.min(...sizes) >= 12, 'the smallest text size is 12');
const fonts = read('src/theme/fonts.ts');
for (const face of typography.match(/PlusJakartaSans_\w+/g)) {
  assert.ok(fonts.includes(face), `${face} is used by a text style but never loaded`);
}
assert.match(fonts, /return loaded \|\| Boolean\(error\)/, 'a failed font load must not block the app');
assert.match(read('App.tsx'), /const fontsReady = useAppFonts\(\);/);

// Every screen arrives through the one transition, which reduced motion skips.
const app = read('App.tsx');
const screens = app.match(/<(OnboardingScreen|LanguageMenuScreen|LessonScreen|ProfileScreen|EngineQAScreen|CourseScreen|WelcomeVideoScreen)\r?\n/g) || [];
assert.equal(screens.length, 7, 'App.tsx renders seven screens');
assert.equal((app.match(/<ScreenTransition key=/g) || []).length, screens.length, 'each screen in App.tsx sits in a keyed ScreenTransition');
const transition = read('src/ui/ScreenTransition.tsx');
assert.match(transition, /duration: motion\.screen/);
assert.match(transition, /isReduceMotionEnabled/);
assert.match(transition, /useNativeDriver: true/);

// Touch targets keep the mobile floor.
assert.match(read('src/theme/layout.ts'), /export const minTouchTarget = 48;/);
assert.match(read('src/ui/IconButton.tsx'), /height: minTouchTarget,[\s\S]*width: minTouchTarget,/);
const buttonHeights = [...read('src/ui/Button.tsx').matchAll(/minHeight: (\w+)/g)].map((match) => match[1]);
assert.ok(buttonHeights.length && buttonHeights.every((value) => value === 'minTouchTarget' || Number(value) >= 48));

// Native modules added for the design system stay optional, so an update never
// crashes a build that was made before them.
const dependencies = JSON.parse(read('package.json')).dependencies;
for (const name of ['expo-haptics', 'expo-linear-gradient', '@expo-google-fonts/plus-jakarta-sans']) {
  assert.ok(dependencies[name], `${name} is a design-system dependency`);
}
const optional = {
  'expo-haptics': ['src/ui/haptics.ts', 'ExpoHaptics'],
  'expo-linear-gradient': ['src/ui/GradientSurface.tsx', 'ExpoLinearGradient'],
  // The dictation camera (2026-12-03): builds without it never see the offer.
  'expo-image-picker': ['src/dictation/dictationCamera.ts', 'ExponentImagePicker'],
  'expo-image-manipulator': ['src/dictation/dictationCamera.ts', 'ExpoImageManipulator'],
  // The guided camera (2026-12-24): builds without it use the phone's camera app.
  'expo-camera': ['src/dictation/dictationCamera.ts', 'ExpoCamera'],
  // Practice reminders (2026-12-23): builds without it never see the offer.
  'expo-notifications': ['src/reminders/reminders.ts', 'ExpoNotificationScheduler'],
};
function sources(directory) {
  return fs.readdirSync(path.join(mobile, directory), { withFileTypes: true }).flatMap((entry) => {
    const file = `${directory}/${entry.name}`;
    if (entry.isDirectory()) return entry.name === 'generated' ? [] : sources(file);
    return /\.tsx?$/.test(entry.name) ? [file] : [];
  });
}
const allSources = ['App.tsx', ...sources('src')];
for (const [name, [home, nativeName]] of Object.entries(optional)) {
  const wrapper = read(home);
  assert.ok(wrapper.includes(`requireOptionalNativeModule('${nativeName}')`), `${home} must look ${nativeName} up optionally`);
  assert.doesNotMatch(wrapper, new RegExp(`^import .* from '${name}'`, 'm'), `${home} must not import ${name} at load time`);
  for (const file of allSources) {
    if (file === home) continue;
    assert.ok(!read(file).includes(`'${name}'`), `${file} must use ${home} instead of ${name}`);
  }
}

// The standard is written down where the project keeps its standards.
const guardrails = fs.readFileSync(path.resolve(mobile, '../docs/product/project-guardrails.md'), 'utf8');
assert.match(guardrails, /## Design system: tokens and shared components — approved 2026-11-30/);
assert.match(guardrails, /mobile\/tests\/design-tokens\.test\.cjs/);

console.log(`Design tokens hold for ${filesIn('src/ui').length} shared files and ${MIGRATED.length} migrated screens.`);
