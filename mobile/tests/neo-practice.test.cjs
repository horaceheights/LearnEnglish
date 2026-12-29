const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const neo={};new Function('exports',ts.transpileModule(read('src/neoPractice.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(neo);

test('Neo pilot is offered for Unit 1 of every language course, after the unit\'s last lesson',()=>{
 const pilot=['unit-1','es-a1-unit-1','de-a1-unit-1','fr-a1-unit-1','pt-a1-unit-1','it-a1-unit-1'];
 assert.deepEqual([...neo.NEO_PILOT_UNITS],pilot);
 // The server holds the same units: a card never shows for a unit Neo has no call for.
 const server=JSON.parse(read('../backend/app/neo_courses.json')).courses;
 assert.deepEqual([...new Set(Object.values(server).map(course=>course.unit_id))].sort(),[...pilot].sort());
 const catalog=require('../src/generated/all-courses.json');
 const units=new Set(catalog.filter(lesson=>neo.neoUnit(lesson)).map(lesson=>lesson.unit_id));
 assert.deepEqual([...units].sort(),[...pilot].sort());
 const unit=catalog.filter(lesson=>lesson.unit_id==='unit-1');
 assert.ok(unit.length>1);
 // The sequence the app ships names each unit's lessons in every language, not only English.
 const sequence=require('../src/generated/course-lesson-sequence.json');
 for(const id of pilot){
  const lessons=catalog.filter(lesson=>lesson.unit_id===id);
  assert.deepEqual(neo.neoUnitLessons(lessons[0],sequence),lessons.map(lesson=>lesson.id),id);
 }
 assert.deepEqual(catalog.filter(lesson=>neo.neoAfterLesson(lesson,sequence)).map(lesson=>lesson.id).sort(),
  pilot.map(id=>catalog.filter(lesson=>lesson.unit_id===id).at(-1).id).sort());
 assert.equal(neo.neoUnit(),'');
 assert.equal(neo.neoUnit({id:'x',unit_id:'a1plus-unit-1'}),'');
});
test('Neo opens only when every lesson of the unit is passed',()=>{
 const unit=['a','b','c'];
 const progress=(...ids)=>Object.fromEntries(ids.map(id=>[id,{passed:true}]));
 assert.deepEqual({...neo.neoUnitProgress(unit,{})},{done:0,total:3,finished:false});
 assert.deepEqual({...neo.neoUnitProgress(unit,{...progress('a','c'),b:{passed:false}})},{done:2,total:3,finished:false});
 assert.deepEqual({...neo.neoUnitProgress(unit,progress('a','b','c'))},{done:3,total:3,finished:true});
 assert.equal(neo.neoUnitProgress([],{}).finished,false);
 assert.equal(neo.neoText(neo.NEO_COPY.es.locked,{n:1}),'Termina la Unidad 1 para llamar a Neo');
 assert.equal(neo.neoLockedLine({done:0,total:13},neo.NEO_COPY.es),'Son 13 lecciones. ¡Empieza con la primera!');
 assert.equal(neo.neoLockedLine({done:2,total:13},neo.NEO_COPY.es),'Llevas 2 de 13 lecciones. ¡Te faltan 11!');
 assert.equal(neo.neoLockedLine({done:12,total:13},neo.NEO_COPY.en),'You have done 12 of 13 lessons. Just 1 to go!');
 const entry=read('src/components/NeoPracticeEntry.tsx');
 // The reason stands out in its own panel with a progress bar, above the closed button (user, 2026-12-29).
 assert.match(entry,/locked \? <View style=\{styles\.locked\}>[\s\S]*<ProgressBar[\s\S]*<\/View> : null\}\s*<Button/);
 // Locked, the card stays in its place on the unit screen and says what is missing.
 assert.match(entry,/disabled=\{disabled \|\| opening \|\| Boolean\(locked\) \|\| !neoCanStart\(status\)\}/);
 assert.match(entry,/shown\?\.finished \? <NeoPracticeEntry/);
 assert.match(read('src/screens/CourseScreen.tsx'),/unitProgress=\{neoUnitProgress\(selectedUnit\.lessons\.map\(lesson => lesson\.id\), progressByLesson\)\}/);
 assert.match(read('src/screens/LessonScreen.tsx'),/<LessonResultScreen [^\n]*sequence=\{courseLessonSequence\} qaMode=\{qaMode\}/);
});
test('the entry needs the server\'s yes and stays closed with no conversations left',()=>{
 assert.equal(neo.neoVisible(null),false);
 assert.equal(neo.neoVisible({available:false,remaining:2,limit:2,reply_limit:6}),false);
 assert.equal(neo.neoCanStart({available:true,remaining:1,limit:2,reply_limit:6}),true);
 assert.equal(neo.neoVisible({available:true,remaining:0,limit:2,reply_limit:6}),true);
 assert.equal(neo.neoCanStart({available:true,remaining:0,limit:2,reply_limit:6}),false);
 assert.equal(neo.neoText(neo.NEO_COPY.es.left,{remaining:1,limit:2}),'Te quedan 1 de 2 conversaciones esta semana.');
 const week={available:true,remaining:1,limit:2,reply_limit:6};
 assert.equal(neo.neoCountLine(week,neo.NEO_COPY.es),'Te quedan 1 de 2 conversaciones esta semana.');
 assert.equal(neo.neoCountLine({...week,remaining:0},neo.NEO_COPY.es),'Ya usaste tus 2 conversaciones de esta semana.');
 // No weekly limit (limit 0): the button opens and no count is shown.
 const open={available:true,remaining:1,limit:0,reply_limit:6};
 assert.equal(neo.neoCanStart(open),true);
 assert.equal(neo.neoCountLine(open,neo.NEO_COPY.es),'');
 assert.equal(neo.neoText(neo.NEO_COPY.en.title,{n:neo.neoUnitNumber('unit-1')}),'Practice Unit 1 with Neo');
});
test('both languages tell the learner Neo is an AI',()=>{
 assert.match(neo.NEO_COPY.es.body,/Neo es una IA/);
 assert.match(neo.NEO_COPY.en.body,/Neo is an AI/);
 assert.deepEqual(Object.keys(neo.NEO_COPY.es),Object.keys(neo.NEO_COPY.en));
});
test('the entry shows on every channel when the server allows it; Neo opens inside the app, or in a browser tab on builds without the web view',()=>{
 const entry=read('src/components/NeoPracticeEntry.tsx');
 // Production too (user, 2026-12-07): the server alone decides, never the update channel.
 assert.doesNotMatch(entry,/Updates\.channel|expo-updates/);
 assert.match(entry,/if \(!neoVisible\(status\)\) return null/);
 assert.match(entry,/icon=\{locked \? 'lock-closed' : 'call'\}/); // a phone on the call button, a lock until the unit is finished
 assert.match(entry,/if \(neoWebViewInstalled\(\) && await neoMicrophoneAllowed\(\)\) setPage\(url\);\s+else await WebBrowser\.openBrowserAsync\(url\)/);
 // The web view is a native module: never imported at load, so an update cannot crash an older build.
 const screen=read('src/components/NeoPracticeScreen.tsx'), native=read('src/neoWebView.ts');
 assert.doesNotMatch(entry+screen+native,/^import .*react-native-webview/m);
 assert.match(entry,/page \? \(require\('\.\/NeoPracticeScreen'\)/);
 assert.match(screen,/require\('react-native-webview'\)/);
 // The page is a video call that fills the screen; its hang-up asks the app to close.
 assert.match(screen,/onMessage=\{event => \{ if \(event\.nativeEvent\.data === 'close'\) onClose\(\); \}\}/);
 assert.match(screen,/onRequestClose=\{onClose\}/);
 assert.match(native,/TurboModuleRegistry\.get\('RNCWebViewModule'\)/);
 assert.match(screen,/onShouldStartLoadWithRequest=\{request => neoSameOrigin\(request\.url, API_BASE_URL\)\}/);
 const api=read('src/neoApi.ts');
 assert.match(api,/\/api\/account\/neo\//);
 assert.match(api,/startsWith\('\/neo\/practice#t='\)/);
 // The learner's help language goes with the request, so Neo explains in it.
 assert.match(api,/JSON\.stringify\(\{ unit_id: unitId, help \}\)/);
 assert.match(entry,/const help = useUiLanguage\(\);[\s\S]*neoLink\(unitId, help\)/);
 assert.doesNotMatch(entry+api+read('src/neoPractice.ts'),/ELEVENLABS|SIMLI|xi-api-key/i);
 const pkg=JSON.parse(read('package.json'));
 assert.ok(pkg.dependencies['expo-web-browser']);
 assert.equal(pkg.dependencies['react-native-webview'],'13.16.1');
 for(const name of ['@livekit/react-native','react-native-webrtc']) assert.equal(pkg.dependencies[name],undefined,name);
 const same=new Function('exports',ts.transpileModule(read('src/neoWebView.ts').replace(/^import .*$/m,''),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText+';return exports.neoSameOrigin')({});
 assert.equal(same('https://api.example/neo/practice#t=x','https://api.example'),true);
 assert.equal(same('https://api.example.evil.test/neo','https://api.example'),false);
 assert.equal(same('https://other.test/','https://api.example'),false);
 assert.match(read('app.json'),/para conversar con Neo/);
 assert.match(read('src/screens/CourseScreen.tsx'),/neoUnit\(selectedUnit\.lessons\[0\]\) \? <NeoPracticeEntry/);
 assert.match(read('src/components/LessonResultScreen.tsx'),/summary\.passed && lesson && neoAfterLesson\(lesson, sequence\) \? <NeoAfterUnit/);
});
