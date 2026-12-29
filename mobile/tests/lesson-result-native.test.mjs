import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { element as e, lessonHarness } from './native-lesson-harness.mjs';

const noop = () => {};
// A long real A1+ name, so narrow phones prove the name wraps instead of clipping.
const NEXT_NAME = '1.6 Always, usually, sometimes, never';
const NEXT_LABEL = `Continuar. Siguiente lección: ${NEXT_NAME}`;
function renderResult(width, height, score, extra = {}) {
  const h = lessonHarness({width,height,fontScale:extra.fontScale || 1}, {sourceTransform: (file, source) => {
    if (!file.endsWith('LessonResultScreen.tsx')) return source;
    // Inert audio, and measure ScrollView's content using its production style.
    return source.replace("import { useMissionSoundEffects } from '../missionSoundEffects';", 'const useMissionSoundEffects = () => ({playMissionSound: () => {},stopMissionSound: () => {}});')
      .replaceAll('Animated.Image', 'View')
      .replaceAll('<ScrollView', '<View').replaceAll('</ScrollView>', '</View>')
      .replace('style={styles.page} contentContainerStyle={styles.pageContent}', 'style={[styles.page, styles.pageContent]}');
  }});
  const { LessonResultScreen } = h.load('components/LessonResultScreen.tsx');
  return h.render(() => e(LessonResultScreen, {result:{id:'r',userId:'u',lessonId:'l',totalCards:10,initialScore:score,
    missedCards:Array.from({length:10-score},(_,i)=>score+i),ungradedCards:[],recoveredCards:[],completedAt:'2026-09-20T10:00:00Z'},
    lessonLabel:'UNIT 1 | LESSON 1.10',hasNext:true,nextLessonName:NEXT_NAME,width,height,active:true,celebrate:false,saving:false,error:'',
    onNext:noop,onLessons:noop,onRestart:noop,onReview:noop,onExit:noop,onRetrySave:noop,...extra}), width,height);
}

for (const [width,height] of [[390,844],[320,640],[844,390],[1024,768]]) {
  for (const score of [7,8,10]) test(`native result ${score*10}% at ${width}x${height} has reachable actions and unclipped text`, () => {
    const records=renderResult(width,height,score);
    assert.ok(records.some(r=>r.text===`${score*10}%`));
    for (const r of records) {
      assert.ok(r.box.left>=-1 && r.box.left+r.box.width<=width+1, `horizontal overflow: ${r.text || r.type}`);
      if (r.type==='Text') assert.ok(r.textHeight<=r.box.height+1.5, `clipped ${r.text}`);
      if (r.type==='Pressable') assert.ok(r.box.height>=48 && r.box.width>=48, `small action ${r.props.accessibilityLabel}`);
    }
    const labels=records.filter(r=>r.type==='Pressable').map(r=>r.props.accessibilityLabel);
    assert.equal(labels.includes(NEXT_LABEL),score>=8);
    assert.equal(records.some(r=>r.text===`Siguiente lección: ${NEXT_NAME}`),score>=8, 'a pass names the next lesson on the button');
    assert.equal(labels.includes('Repasar solo los errores. Recomendado'),score<8);
  });
}
test('without a known next lesson the pass keeps a plain Continuar',()=>{
  const labels=renderResult(390,844,9,{nextLessonName:''}).filter(r=>r.type==='Pressable').map(r=>r.props.accessibilityLabel);
  assert.ok(labels.includes('Continuar'));
});
test('a lesson the squirrel closes also offers its missed cards after a pass',()=>{
  const recorded={text:'¡Lo lograste! Hoy sabes más inglés que ayer.',starts:[0,1,2,3,4,5,6,7],end:8,audio:1};
  const review='Repasar solo los errores';
  const actions=extra=>renderResult(390,844,extra.score,extra).filter(r=>r.type==='Pressable').map(r=>r.props.accessibilityLabel);
  assert.ok(actions({score:9,ending:{live:null,recorded}}).includes(review));
  assert.ok(!actions({score:10,ending:{live:null,recorded}}).includes(review));
  assert.ok(!actions({score:9}).includes(review));
});
test('a storage failure disables leaving and presents a save retry',()=>{
  const records=renderResult(390,844,8,{error:'Sin espacio'});
  const actions=records.filter(r=>r.type==='Pressable');
  assert.ok(actions.slice(0,-1).every(r=>r.props.disabled));
  assert.equal(actions.at(-1).props.disabled,false);
  assert.ok(records.some(r=>r.text==='Guardar de nuevo'));
});

// Neo waits for the end of the unit (user decision 2026-12-29).
for (const [width,height] of [[320,640],[844,390]]) for (const uiLanguage of ['es','en']) {
  test(`Neo's card (${uiLanguage}) at ${width}x${height} is locked until the unit is finished`,()=>{
    const h=lessonHarness({width,height,fontScale:1},{uiLanguage,sourceTransform:(file,source)=>file.endsWith('NeoPracticeEntry.tsx')
      ? source.replace('useState<NeoStatus | null>(null)','useState<NeoStatus | null>({available:true,remaining:1,limit:0,reply_limit:6})') : source});
    const {NeoPracticeEntry}=h.load('components/NeoPracticeEntry.tsx');
    const card=unitProgress=>h.render(()=>e(NeoPracticeEntry,{unitId:'unit-1',disabled:false,unitProgress}),width,height);
    const action=records=>records.find(r=>r.type==='Pressable');
    const locked=card({done:12,total:13,finished:false}), open=card({done:13,total:13,finished:true});
    assert.equal(action(locked).props.disabled,true);
    assert.equal(action(open).props.disabled,false);
    const message=/12 (de|of) 13/;
    assert.ok(locked.some(r=>message.test(r.text)));
    assert.ok(!open.some(r=>message.test(r.text)));
    assert.match(action(locked).props.accessibilityHint,message);
    for (const r of [...locked,...open]) if (r.type==='Text') assert.ok(r.textHeight<=r.box.height+1.5,`clipped ${r.text}`);
  });
}

// Reopening a completed lesson asks first (user decision 2026-12-24).
function renderRetake(width, height, extra = {}, uiLanguage) {
  const h = lessonHarness({width,height,fontScale:1}, {uiLanguage, sourceTransform: (file, source) => file.endsWith('LessonRetakePrompt.tsx')
    ? source.replaceAll('<ScrollView', '<View').replaceAll('</ScrollView>', '</View>')
      .replace('style={styles.page} contentContainerStyle={styles.pageContent}', 'style={[styles.page, styles.pageContent]}')
    : source});
  const { LessonRetakePrompt } = h.load('components/LessonRetakePrompt.tsx');
  return h.render(() => e(LessonRetakePrompt, {lessonLabel:'UNIT 1 | LESSON 1.10',mission:false,width,height,
    onRestart:noop,onSections:noop,onResult:noop,onLessons:noop,...extra}), width, height);
}
const retakeActions = records => records.filter(r=>r.type==='Pressable').map(r=>r.props.accessibilityLabel).slice(1);
for (const [width,height] of [[390,844],[320,640],[844,390],[1024,768]]) for (const uiLanguage of ['es','en','de','fr']) {
  test(`retake prompt (${uiLanguage}) at ${width}x${height} has reachable actions and unclipped text`, () => {
    const records=renderRetake(width,height,{},uiLanguage);
    for (const r of records) {
      assert.ok(r.box.left>=-1 && r.box.left+r.box.width<=width+1, `horizontal overflow: ${r.text || r.type}`);
      if (r.type==='Text') assert.ok(r.textHeight<=r.box.height+1.5, `clipped ${r.text}`);
      if (r.type==='Pressable') assert.ok(r.box.height>=48 && r.box.width>=48, `small action ${r.props.accessibilityLabel}`);
    }
    assert.equal(retakeActions(records).length,4);
  });
}
test('the retake prompt offers only what the lesson has',()=>{
  assert.deepEqual(retakeActions(renderRetake(390,844)),['Sí, empezar de nuevo','No, elegir una sección','Ver mi resultado','Volver a las lecciones']);
  const mission=renderRetake(390,844,{mission:true,onSections:undefined,onResult:undefined});
  assert.deepEqual(retakeActions(mission),['Repetir la misión','Volver a las lecciones']);
  assert.ok(mission.some(r=>r.text==='Ya completaste esta misión. ¿Quieres repetirla?'));
});
test('the lesson screen asks before the kickoff and the score, and stays silent meanwhile',()=>{
  const screen=fs.readFileSync(new URL('../src/screens/LessonScreen.tsx', import.meta.url),'utf8');
  const prompt=screen.indexOf('if (isRetakePrompt) {');
  assert.ok(prompt>0 && prompt<screen.indexOf('if (showMissionKickoff) {') && prompt<screen.indexOf('  if (isComplete) {'));
  assert.match(screen,/!qaMode && !restoringReview\s+&& shouldOfferRetake\(storedResult, Boolean\(savedRun\), previouslyCompleted\)/);
  assert.match(screen,/setIsComplete\(restoringReview \|\| offerRetake \? false/);
  assert.match(screen,/&& !isRetakePrompt\s+&& !missionKickoffComplete/);
  assert.match(screen,/\|\| showMissionKickoff\s+\|\| isRetakePrompt/);
  assert.match(screen,/const isCompletedSectionPicker = isRetakePrompt/);
});
