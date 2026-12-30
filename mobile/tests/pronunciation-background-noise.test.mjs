// Background talking keeps Azure's segment open, so the last word is never
// scored and the room is never quiet. The microphone must still close once
// every word was heard, by running the component's own listeners and timer.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import { lessonHarness } from './native-lesson-harness.mjs';

const ts = createRequire(import.meta.url)('typescript');
const engine = lessonHarness({ width: 390, height: 844, fontScale: 1 }).load('pronunciationEngine.ts');
const component = fs.readFileSync(new URL('../src/components/PronunciationPractice.tsx', import.meta.url), 'utf8')
  .replace(/\r\n/g, '\n');

// Extract the two production effects: native speech listeners and stop timer.
function effect(marker) {
  const at = component.indexOf(marker);
  assert.ok(at > 0, `missing ${marker}`);
  const start = component.lastIndexOf('useEffect(() => {', at) + 'useEffect('.length;
  return component.slice(start, component.indexOf('\n  }, [', at) + '\n  }'.length);
}
const constant = name => Number(component.match(new RegExp(`const ${name} = (-?[\\d.]+);`))[1]);

function session(phrase) {
  let now = 1000, tick;
  const listeners = {}, stops = [], timers = [];
  const ref = current => ({ current });
  let green = [];
  const names = ['SPEECH_THRESHOLD_FLOOR_DB', 'SPEECH_ABOVE_NOISE_DB', 'MIN_CONFIRMED_VOICE_MS',
    'VOICE_PEAK_ABOVE_THRESHOLD_DB', 'NO_SPEECH_LISTEN_MS'];
  const streamingCapture = ref(true);
  const context = {
    ...engine, listenMs: constant('NO_SPEECH_LISTEN_MS'), ...Object.fromEntries(names.map(name => [name, constant(name)])),
    Date: { now: () => now }, nativeStreamingAvailable: true, phase: 'listening', phrase,
    expectedTokens: engine.speechTokens(phrase), expectedSyllables: engine.referenceSyllables(phrase),
    streamingCapture, streamingStartedAt: ref(now), noiseFloorDb: ref(-60), lastVoiceAt: ref(0),
    heardSpeech: ref(false), voiceCandidateStartedAt: ref(null), voiceCandidatePeakDb: ref(-160),
    voiceLastActiveSampleAt: ref(null), liveProgressComplete: ref(false), liveMatchedCountRef: ref(0),
    liveRecognizedText: ref(''), phraseCapturedAt: ref(null), scoredSyllableKeysRef: ref(new Set()),
    phraseCompleteTimer: ref(null), setLiveLevel() {}, setMessage() {}, recordActiveVoiceSample() {},
    addDiagnosticBreadcrumb() {}, captureDiagnosticError() {},
    voiceEvidence: () => ({ strong: context.heardSpeech.current }),
    azureSignalEvidence: () => ({ recognized: true }),
    setRecognizedSyllableKeys: update => { green = update(green); },
    finishNativeCapture: (reason = 'score') => { if (streamingCapture.current) { streamingCapture.current = false; stops.push({ at: now, reason }); } },
    addSpeechListener: (name, fn) => { listeners[name] = fn; return { remove() {} }; },
    setTimeout: (fn, ms) => timers.push({ at: now + ms, fn }), clearTimeout() {},
    setInterval: fn => { tick = fn; }, clearInterval() {},
  };
  for (const marker of ["'onSpeechLevel'", 'const hardLimitMs']) {
    const js = ts.transpileModule(`(${effect(marker)})()`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
    vm.runInNewContext(js, context);
  }
  return {
    stops, green: () => green, now: () => now,
    say: text => listeners.onSpeechProgress({ text }),
    result: (text, words) => listeners.onSpeechResult({ text, segmentText: text, json: JSON.stringify({ NBest: [{ Words: words }] }) }),
    // 80 ms microphone levels at the given loudness, with the 100 ms stop timer.
    run(ms, levelDb) {
      for (const end = now + ms; now < end;) {
        now += 20;
        if (now % 80 === 0) listeners.onSpeechLevel({ active: levelDb > -48, levelDb, elapsedMs: now });
        for (const timer of timers.splice(0)) timer.at <= now ? timer.fn() : timers.push(timer);
        if (now % 100 === 0) tick();
      }
    },
  };
}
const word = (Word, AccuracyScore) => ({ Word, PronunciationAssessment: { AccuracyScore, ErrorType: 'None' },
  Syllables: [{ Syllable: Word, Grapheme: Word, PronunciationAssessment: { AccuracyScore } }] });

test('nearby talking after the phrase cannot keep the microphone open', () => {
  const s = session('She is a woman.');
  s.run(1000, -20); s.say('she is a');
  s.run(400, -20); s.say('she is a woman');
  const heardAt = s.now();
  s.run(6000, -25); // someone else keeps talking; Azure never finalizes
  assert.equal(s.stops.length, 1);
  assert.equal(s.stops[0].reason, 'score');
  assert.ok(s.stops[0].at - heardAt <= 1400, `stopped after ${s.stops[0].at - heardAt} ms`);
  assert.ok(!s.green().includes('3:0'), 'an unscored last word is never colored as confirmed');
});

test('a changing background transcript does not restart the wait', () => {
  const s = session('She is a woman.');
  s.run(1000, -20); s.say('she is a woman');
  const heardAt = s.now();
  for (const extra of ['and', 'and then', 'and then we', 'and then we went']) { s.run(400, -25); s.say(`she is a woman ${extra}`); }
  assert.equal(s.stops.length, 1);
  assert.ok(s.stops[0].at - heardAt <= 1400);
});

test('an unfinished phrase keeps listening through the noise', () => {
  const s = session('She is a woman.');
  s.run(1000, -20); s.say('she is a');
  s.run(5000, -25);
  assert.deepEqual(s.stops, []);
});

test('a withdrawn last word restarts the wait', () => {
  const s = session('She is a woman.');
  s.run(1000, -20); s.say('she is a woman');
  s.run(600, -20); s.say('she is a');
  s.run(2000, -20);
  assert.deepEqual(s.stops, []);
});

test('a weakly scored last word leaves a fresh window, then still closes in noise', () => {
  const s = session('He is walking.');
  s.run(1000, -20); s.say('he is walking');
  s.run(1000, -20);
  s.result('he is walking', [word('he', 90), word('is', 90), word('walking', 5)]);
  s.run(1000, -20);
  assert.deepEqual(s.stops, []);
  s.say('he is walking yeah');
  s.run(1400, -25);
  assert.equal(s.stops.length, 1);
});

test('in a quiet room the scored result still closes the capture first', () => {
  const s = session('She is a woman.');
  s.run(1000, -20); s.say('she is a woman');
  s.run(900, -70);
  assert.deepEqual(s.stops, []);
  s.result('she is a woman', ['she', 'is', 'a', 'woman'].map(w => word(w, 90)));
  s.run(300, -70);
  assert.equal(s.stops.length, 1);
});

test('the wait outlasts the segment silence set in the native module', () => {
  const kotlin = fs.readFileSync(new URL('../modules/spanglish-speech/android/src/main/java/com/gorre/spanglish/speech/SpanGlishSpeechModule.kt', import.meta.url), 'utf8');
  const silence = Number(kotlin.match(/Speech_SegmentationSilenceTimeoutMs, "(\d+)"/)[1]);
  assert.ok(engine.CAPTURED_PHRASE_SETTLE_MS >= silence + 300);
});
