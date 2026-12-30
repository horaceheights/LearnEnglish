import Ionicons from '@expo/vector-icons/Ionicons';
import { setAudioModeAsync } from 'expo-audio';
import { useFonts } from 'expo-font';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBackAction } from '../backNavigation';
import { stageIcon } from '../components/StageJourney';
import { captureDiagnosticError } from '../diagnostics';
import { useReducedMotion } from '../hooks/useReducedMotion';
import type { LearnerLanguage } from '../learnerLanguages';
import { colors, elevation, fontFamily, minTouchTarget, radii, spacing } from '../theme';
import { AppText, Button, IconButton, LanguageThemeProvider, languageScene } from '../ui';
import {
  captionAt, chapterAt, WELCOME_COPY, WELCOME_EXAMPLE, welcomeChapters,
  type WelcomeChapter, type WelcomeCopy, type WelcomeLanguage,
} from '../welcomeVideo';

// Neo's welcome (user decision 2026-12-30): one video per help language, played once
// after the last onboarding question and again from the profile whenever the learner
// wants. The app draws everything around Neo in step with what he says.
const VIDEOS = {
  en: require('../../assets/welcome/neo-welcome-en-v1.mp4'),
  es: require('../../assets/welcome/neo-welcome-es-v1.mp4'),
};
// The dictation's example is handwritten, as on the learner's own paper (user request 2026-12-30).
const HANDWRITING = { [fontFamily.handwriting]: require('../../assets/welcome/Caveat_700Bold.ttf') };
const NEO = require('../../assets/welcome/neo.webp');
const BOY = require('../../assets/welcome/boy.webp');
const GIRL = require('../../assets/welcome/girl.webp');

const TICK_SECONDS = 0.1;
const RESTART_PART_AFTER_SECONDS = 2;
/** The chapters where Neo fills the screen instead of sharing it with a picture. */
const LARGE_NEO = new Set(['hello', 'start']);

type IconName = ComponentProps<typeof Ionicons>['name'];
type Props = {
  language: WelcomeLanguage;
  learner: LearnerLanguage;
  /** Opened from the profile, not as the end of onboarding. */
  replay: boolean;
  onDone: () => void;
};

export function WelcomeVideoScreen({ language, learner, replay, onDone }: Props) {
  const copy = WELCOME_COPY[language];
  const chapters = welcomeChapters(language);
  const { height, width } = useWindowDimensions();
  // Ready long before the dictation; if it cannot load, the phone's own font shows.
  useFonts(HANDWRITING);
  const row = width > height;
  const reduceMotion = useReducedMotion();
  const [seconds, setSeconds] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const finished = useRef(false);

  const player = useVideoPlayer(VIDEOS[language], instance => {
    instance.loop = false;
    instance.timeUpdateEventInterval = TICK_SECONDS;
    instance.play();
  });

  useEffect(() => {
    // A phone on silent still plays what the learner is here to hear, as lessons do.
    void setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
    const subscriptions = [
      player.addListener('timeUpdate', ({ currentTime }) => setSeconds(currentTime)),
      player.addListener('playingChange', ({ isPlaying }) => setPlaying(isPlaying)),
      player.addListener('statusChange', ({ status, error }) => {
        if (status !== 'error') return;
        captureDiagnosticError(new Error(error?.message || 'welcome video failed'), 'welcome_video');
        setFailed(true);
      }),
    ];
    return () => subscriptions.forEach(subscription => subscription.remove());
  }, [player]);

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    onDone();
  };
  useBackAction(finish);

  const index = chapterAt(chapters, seconds);
  const chapter = chapters[index];
  const last = index === chapters.length - 1;
  const large = LARGE_NEO.has(chapter.id);
  // Without a video there is no clock: each part shows all its words and pictures at once.
  const now = failed ? chapter.end : seconds;

  const open = (next: number) => {
    const target = chapters[next].start;
    setSeconds(target);
    if (failed) return;
    player.currentTime = target;
    player.play();
  };
  const back = () => open(seconds - chapter.start > RESTART_PART_AFTER_SECONDS ? index : Math.max(0, index - 1));
  const forward = () => (last ? finish() : open(index + 1));
  const toggle = () => {
    if (playing) player.pause();
    else if (last && seconds >= chapter.end - TICK_SECONDS * 3) open(0);
    else player.play();
  };

  // Neo gives way to the words and buttons under him, so nothing overlaps on a small phone.
  const face = row
    ? Math.min(height * 0.4, width * 0.3, large ? 420 : 280)
    : large
      ? Math.min(width - spacing.lg * 2, height * 0.42, height - (last ? 450 : 260))
      : Math.min(144, Math.max(104, height * 0.17));
  // Where the pictures do not all fit, they scroll along with what Neo has named.
  const cues = Object.values(chapter.cues);
  const named = cues.filter(cue => now >= cue).length;
  const pictures = useRef<ScrollView>(null);
  const room = useRef({ content: 0, frame: 0 });
  useEffect(() => {
    const hidden = room.current.content - room.current.frame;
    if (hidden > 0 && cues.length > 1) {
      pictures.current?.scrollTo({ animated: !reduceMotion, y: hidden * Math.max(0, named - 1) / (cues.length - 1) });
    }
  }, [chapter.id, cues.length, named, reduceMotion]);

  const progress = chapters.map((item, at) => (
    at < index ? 1 : at > index ? 0 : Math.min(1, Math.max(0, (now - item.start) / (item.end - item.start)))
  ));
  const line = captionAt(chapter, now);
  const words = failed ? chapter.captions.flat() : chapter.captions[line];

  return (
    <LanguageThemeProvider target={learner.target}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.top}>
          <View accessibilityLabel={copy.chapter.replace('{n}', String(index + 1)).replace('{total}', String(chapters.length))}
            accessibilityRole="progressbar" accessibilityValue={{ max: chapters.length, min: 0, now: index + 1 }} style={styles.marks}>
            {progress.map((done, at) => (
              <View key={chapters[at].id} style={styles.mark}><View style={[styles.markDone, { width: `${done * 100}%` }]} /></View>
            ))}
          </View>
          <Button label={copy.skip} onPress={finish} style={styles.skip} variant="ghost" />
        </View>

        <View style={[styles.body, row ? styles.bodyRow : null]}>
          {/* The same views in every part, so the video never restarts when its size changes. */}
          <View style={[styles.stage, row ? styles.stageRow : null, large || row ? styles.stageLarge : null, large && !row ? styles.stageAlone : null]}>
            <View accessibilityLabel={copy.neo} accessibilityRole="image" accessible
              style={[styles.face, { height: face, width: face }]}>
              {failed ? null : (
                <VideoView contentFit="cover" nativeControls={false} onFirstFrameRender={() => setReady(true)} player={player}
                  pointerEvents="none" style={styles.fill} surfaceType="textureView" />
              )}
              {!ready || failed ? <Image resizeMode="cover" source={NEO} style={styles.fill} /> : null}
              {large ? <View style={styles.name}><AppText variant="label">{copy.neo}</AppText></View> : null}
            </View>
            <View style={[styles.caption, large || row ? styles.captionLarge : styles.captionCard]}>
              <AppText align={large || row ? 'center' : 'left'} color={colors.ink.muted} variant={large && !row ? 'title' : 'heading'}>
                {words.map(([word, at], position) => (
                  <AppText color={at <= now + TICK_SECONDS / 2 ? colors.ink.primary : colors.ink.muted} key={`${at}-${position}`}
                    variant={large && !row ? 'title' : 'heading'}>
                    {position ? ` ${word}` : word}
                  </AppText>
                ))}
              </AppText>
            </View>
          </View>
          <ScrollView contentContainerStyle={[styles.demo, row ? styles.demoRow : null]} key={chapter.id}
            onContentSizeChange={(_width, content) => { room.current.content = content; }}
            onLayout={({ nativeEvent }) => { room.current.frame = nativeEvent.layout.height; }} ref={pictures}
            style={large && !row ? styles.demoShort : styles.demoFrame}>
            <ChapterPictures chapter={chapter} copy={copy} language={language} learner={learner} now={now} />
          </ScrollView>
        </View>

        <View style={[styles.bottom, row ? styles.bottomRow : null]}>
          {last ? <Button icon={replay ? undefined : 'arrow-forward'} label={replay ? copy.backToProfile : copy.startCourse} onPress={finish} /> : null}
          <View style={styles.controls}>
            <IconButton accessibilityLabel={copy.previous} icon="play-skip-back" onPress={back} />
            {failed ? null : (
              <IconButton accessibilityLabel={playing ? copy.pause : copy.play} icon={playing ? 'pause' : 'play'} onPress={toggle} variant="filled" />
            )}
            <IconButton accessibilityLabel={copy.next} icon="play-skip-forward" onPress={forward} />
          </View>
        </View>
      </SafeAreaView>
    </LanguageThemeProvider>
  );
}

type PicturesProps = { chapter: WelcomeChapter; copy: WelcomeCopy; language: WelcomeLanguage; learner: LearnerLanguage; now: number };

/**
 * A whole 3:2 photo. The frame carries the shape, never the picture: on a phone an
 * Image also has its file's own height, which wins over a width beside an aspectRatio,
 * so the photo grew wider than its card and only its left side showed (2026-12-30).
 */
function Photo({ label, source, style }: { label: string; source: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.photo, style]}>
      <Image accessibilityLabel={label} resizeMode="cover" source={source} style={styles.fill} />
    </View>
  );
}

/** What stands beside Neo: each piece arrives when he names it. */
function ChapterPictures({ chapter, copy, language, learner, now }: PicturesProps) {
  const example = WELCOME_EXAMPLE[learner.target];
  const at = (cue: string) => chapter.cues[cue];
  const said = (cue: string) => now >= at(cue);
  const during = (cue: string, until?: string) => said(cue) && (until ? !said(until) : true);

  if (chapter.id === 'hello') return null;

  if (chapter.id === 'method') {
    return (
      <>
        <Shown when={said('photo')}>
          <View style={styles.photoCard}>
            <Photo label={copy.boy} source={BOY} />
            <View style={[styles.photoText, said('voice') ? null : styles.waiting]}>
              <Badge icon="volume-high" />
              <View style={styles.flex}>
                <AppText variant="title">{example.boy}</AppText>
                <AppText color={colors.ink.secondary} style={said('understand') ? null : styles.waiting}>{copy.boy}</AppText>
              </View>
            </View>
          </View>
        </Shown>
        <Shown when={said('say')}><Row color={colors.stage.speak} icon="mic" text={[copy.nowYou, `“${example.boy}”`]} /></Shown>
      </>
    );
  }

  if (chapter.id === 'sections') {
    const names = ['learn', 'recognize', 'listen', 'speak', 'complete'] as const;
    return names.map((name, position) => {
      const active = during(name, names[position + 1]);
      const stage = name === 'complete' ? 'use' : name;
      const accent = colors.stage[stage];
      // Gold carries dark ink; every other section colour carries white.
      const ink = stage === 'use' ? colors.ink.primary : colors.ink.inverse;
      return (
        <View key={name} style={[styles.section, active ? { backgroundColor: accent } : null, said(name) ? null : styles.waiting]}>
          <View style={styles.rowInner}>
            <Badge color={active ? colors.surface.card : accent} icon={stageIcon(stage)} ink={active && stage !== 'use' ? accent : ink} />
            <View style={styles.flex}>
              <AppText color={active ? ink : colors.ink.primary} variant="bodyStrong">{copy[name][0]}</AppText>
              <AppText color={active ? ink : colors.ink.secondary} variant="label">{copy[name][1]}</AppText>
            </View>
          </View>
          {name === 'recognize' && active ? (
            <View style={styles.examples}>
              <View style={[styles.example, during('image', 'text') ? styles.exampleNow : styles.waiting]}>
                <AppText align="center" variant="bodyStrong">{example.girl}</AppText>
                <View style={styles.choices}>
                  <Photo label={copy.boy} source={BOY} style={styles.choicePhoto} />
                  <Photo label={copy.girl} source={GIRL}
                    style={[styles.choicePhoto, during('image', 'text') ? styles.chosenPhoto : null]} />
                </View>
              </View>
              <View style={[styles.example, during('text', 'listen') ? styles.exampleNow : styles.waiting]}>
                <Photo label={copy.girl} source={GIRL} style={styles.questionPhoto} />
                <View style={styles.choiceText}><AppText align="center" variant="label">{example.boy}</AppText></View>
                <View style={[styles.choiceText, said('text') ? styles.chosenText : null]}>
                  <AppText align="center" color={said('text') ? colors.ink.inverse : colors.ink.primary} variant="label">{example.girl}</AppText>
                </View>
              </View>
            </View>
          ) : null}
        </View>
      );
    });
  }

  if (chapter.id === 'dictation') {
    const steps: [string, string, IconName, string][] = [
      ['pencil', 'write', 'pencil', copy.pencil], ['write', 'photo', 'ear', copy.write], ['photo', 'optional', 'camera', copy.photo],
    ];
    return (
      <>
        <Shown when={said('paper')}>
          <View style={styles.paper}>
            <View style={styles.paperTop}>
              <AppText style={styles.flex} variant="bodyStrong">{copy.dictation}</AppText>
              {said('optional') ? <View style={styles.tag}><AppText color={colors.action.ink} variant="label">{copy.optional}</AppText></View> : null}
            </View>
            {[[example.boy, 'write'], [example.girl, 'second']].map(([text, cue], position) => (
              <View key={cue} style={styles.paperLine}>
                <AppText color={colors.stage.learn} style={[styles.flex, said(cue) ? null : styles.hidden]} variant="handwriting">{`${position + 1}. ${text}`}</AppText>
                {said('check') ? <Ionicons color={colors.status.success} name="checkmark-circle" size={26} /> : null}
              </View>
            ))}
          </View>
        </Shown>
        <View style={styles.steps}>
          {steps.map(([cue, until, icon, label]) => {
            const active = during(cue, until);
            return (
              <View key={cue} style={[styles.step, active ? styles.stepNow : null]}>
                <Ionicons color={active ? colors.ink.inverse : colors.teal[600]} name={icon} size={26} />
                <AppText align="center" color={active ? colors.ink.inverse : colors.ink.primary} variant="label">{label}</AppText>
              </View>
            );
          })}
        </View>
        <Shown when={said('remember')}><Row icon="bulb" text={copy.remember} tint={colors.tint.mint} /></Shown>
      </>
    );
  }

  if (chapter.id === 'mistakes') {
    const right = said('again');
    return (
      <>
        <Photo label={copy.girl} source={GIRL} style={styles.quizPhoto} />
        <View style={styles.pair}>
          <View style={[styles.answer, !right && said('wrong') ? styles.answerWrong : null]}>
            <AppText align="center" color={right ? colors.ink.primary : colors.status.error} variant="bodyStrong">{example.boy}</AppText>
          </View>
          <View style={[styles.answer, right ? styles.answerRight : null]}>
            <AppText align="center" color={right ? colors.status.success : colors.ink.primary} variant="bodyStrong">{example.girl}</AppText>
          </View>
        </View>
        <Shown when={said('why')}><Row icon="chatbubble-ellipses" ring={said('more')} text={copy.more} /></Shown>
      </>
    );
  }

  if (chapter.id === 'tutor') {
    const asks = [['example', 'easier', copy.example], ['easier', 'grammar', copy.easier], ['grammar', 'ask', copy.grammar]] as const;
    return said('pause') ? (
      <View style={styles.sheet}>
        <View style={styles.paperTop}>
          <AppText style={styles.flex} variant="heading">{copy.tutor}</AppText>
          <View style={styles.tag}><AppText color={colors.action.ink} variant="label">{copy.paused}</AppText></View>
        </View>
        <View style={styles.rowInner}>
          <View style={[styles.question, during('type', 'microphone') ? styles.ring : null]}>
            <AppText style={said('type') ? null : styles.hidden}>{example.question[language]}</AppText>
          </View>
          <Badge color={during('microphone', 'example') ? colors.action[600] : colors.teal[600]} icon="mic" />
          <Badge icon="send" />
        </View>
        <View style={styles.chips}>
          {asks.map(([cue, until, label]) => {
            const active = during(cue, until);
            return (
              <View key={cue} style={[styles.chip, active ? styles.chipNow : null]}>
                <AppText color={active ? colors.ink.inverse : colors.ink.primary} variant="label">{label}</AppText>
              </View>
            );
          })}
        </View>
        <View style={[styles.rowInner, said('score') ? null : styles.hidden]}>
          <Ionicons color={colors.status.success} name="shield-checkmark" size={20} />
          <AppText color={colors.status.success} style={styles.flex} variant="label">{copy.score}</AppText>
        </View>
      </View>
    ) : (
      <View style={styles.photoCard}>
        <Photo label={copy.girl} source={GIRL} />
        <View style={styles.photoText}>
          <View style={styles.flex}>
            <AppText variant="title">{example.girl}</AppText>
            <AppText color={colors.ink.secondary}>{copy.girl}</AppText>
          </View>
          <View style={[styles.tutorButton, said('button') ? styles.ring : null]}>
            <Ionicons color={colors.ink.inverse} name="sparkles" size={20} />
            <AppText color={colors.ink.inverse} variant="label">{copy.ai}</AppText>
          </View>
        </View>
      </View>
    );
  }

  if (chapter.id === 'tips') {
    const tips: [string, IconName, WelcomeCopy['tipDaily']][] = [
      ['one', 'calendar', copy.tipDaily], ['two', 'mic', copy.tipSpeak], ['three', 'repeat', copy.tipReplay],
    ];
    return tips.map(([cue, icon, text]) => <Shown key={cue} when={said(cue)}><Row icon={icon} text={text} /></Shown>);
  }

  if (chapter.id === 'plan') {
    const scene = languageScene(learner.target);
    // The week fills day by day between the daily goal and the streak.
    const step = (at('profile') - at('days')) / 9;
    return (
      <>
        <View style={styles.plan}>
          <View style={styles.rowInner}>
            {scene ? <Image accessible={false} resizeMode="cover" source={scene.hero} style={styles.planPhoto} /> : null}
            <View style={styles.flex}>
              <AppText variant="title">{copy.minutes(learner.dailyMinutes)}</AppText>
              <AppText color={colors.ink.secondary} variant="bodyStrong">{copy.days(learner.daysPerWeek)}</AppText>
            </View>
          </View>
          <View accessible={false} importantForAccessibility="no-hide-descendants" style={styles.week}>
            {copy.week.map((letter, day) => {
              const met = day < learner.daysPerWeek && now >= at('days') + day * step;
              return (
                <View key={day} style={[styles.day, met ? styles.dayMet : null]}>
                  <AppText color={met ? colors.ink.inverse : colors.ink.primary} variant="label">{letter}</AppText>
                </View>
              );
            })}
          </View>
        </View>
        <Shown when={said('streak')}><Row color={colors.action[600]} icon="flame" text={copy.streak} /></Shown>
        <Shown when={said('profile')}><Row icon="person" text={copy.profile} /></Shown>
      </>
    );
  }

  return <Shown when={said('call')}><Row icon="videocam" text={copy.call} tint={colors.tint.mint} /></Shown>;
}

/** Holds a piece's place until Neo names it, so nothing already on screen moves. */
function Shown({ when, children }: { when: boolean; children: ReactNode }) {
  return (
    <View accessibilityElementsHidden={!when} importantForAccessibility={when ? 'auto' : 'no-hide-descendants'} style={when ? null : styles.hidden}>
      {children}
    </View>
  );
}

function Badge({ icon, color = colors.teal[600], ink = colors.ink.inverse }: { icon: IconName; color?: string; ink?: string }) {
  return <View style={[styles.badge, { backgroundColor: color }]}><Ionicons color={ink} name={icon} size={22} /></View>;
}

function Row({ icon, text, color, tint, ring }: { icon: IconName; text: readonly [string, string]; color?: string; tint?: string; ring?: boolean }) {
  const surface: ViewStyle = { backgroundColor: tint ?? colors.surface.card, borderColor: tint ?? colors.surface.card };
  return (
    <View style={[styles.row, surface, ring ? styles.ring : null]}>
      <Badge color={color} icon={icon} />
      <View style={styles.flex}>
        <AppText variant="bodyStrong">{text[0]}</AppText>
        <AppText color={colors.ink.secondary}>{text[1]}</AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: colors.surface.page, flex: 1 },
  flex: { flex: 1, minWidth: 0 },
  hidden: { opacity: 0 },
  waiting: { opacity: 0.45 },
  fill: { bottom: 0, height: '100%', left: 0, position: 'absolute', right: 0, top: 0, width: '100%' },
  top: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm, paddingLeft: spacing.lg, paddingRight: spacing.xs },
  marks: { flex: 1, flexDirection: 'row', gap: spacing.xs },
  mark: { backgroundColor: colors.line.soft, borderRadius: radii.pill, flex: 1, height: 6, overflow: 'hidden' },
  markDone: { backgroundColor: colors.action[600], height: '100%' },
  skip: { minHeight: minTouchTarget },
  body: { alignSelf: 'center', flex: 1, gap: spacing.md, maxWidth: 560, paddingHorizontal: spacing.lg, width: '100%' },
  bodyRow: { flexDirection: 'row', gap: spacing.xl, maxWidth: 1100 },
  stage: { flexDirection: 'row', gap: spacing.md },
  stageRow: { flex: 1, justifyContent: 'center' },
  stageLarge: { alignItems: 'center', flexDirection: 'column' },
  stageAlone: { flex: 1, justifyContent: 'center' },
  face: { backgroundColor: colors.surface.sunken, borderRadius: radii.lg, overflow: 'hidden' },
  name: { backgroundColor: colors.surface.veil, borderRadius: radii.pill, bottom: spacing.md, left: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, position: 'absolute' },
  caption: { justifyContent: 'center' },
  captionCard: { backgroundColor: colors.surface.card, borderRadius: radii.md, flex: 1, minHeight: 104, minWidth: 0, padding: spacing.md, ...elevation.card },
  captionLarge: { minHeight: 92, width: '100%' },
  demoFrame: { flex: 1 },
  demoShort: { flexGrow: 0, flexShrink: 1 },
  demo: { gap: spacing.md, paddingBottom: spacing.md, paddingHorizontal: spacing.xs, paddingTop: spacing.xs },
  demoRow: { flexGrow: 1, justifyContent: 'center' },
  bottom: { alignSelf: 'center', gap: spacing.md, maxWidth: 560, padding: spacing.lg, paddingTop: spacing.sm, width: '100%' },
  bottomRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'center', paddingVertical: spacing.xs },
  controls: { flexDirection: 'row', gap: spacing.xl, justifyContent: 'center' },
  badge: { alignItems: 'center', borderRadius: radii.pill, height: 42, justifyContent: 'center', width: 42 },
  rowInner: { alignItems: 'center', flexDirection: 'row', gap: spacing.md },
  row: { alignItems: 'center', borderRadius: radii.md, borderWidth: 3, flexDirection: 'row', gap: spacing.md, padding: spacing.md, ...elevation.card },
  ring: { borderColor: colors.brand.orange, borderWidth: 3 },
  photoCard: { backgroundColor: colors.surface.card, borderRadius: radii.lg, overflow: 'hidden', ...elevation.card },
  photo: { aspectRatio: 3 / 2, overflow: 'hidden' },
  photoText: { alignItems: 'center', flexDirection: 'row', gap: spacing.md, padding: spacing.md },
  section: { backgroundColor: colors.surface.card, borderRadius: radii.md, gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, ...elevation.card },
  examples: { flexDirection: 'row', gap: spacing.sm },
  example: { backgroundColor: colors.surface.card, borderColor: colors.surface.card, borderRadius: radii.sm, borderWidth: 3, flex: 1, gap: spacing.xs, justifyContent: 'space-between', padding: spacing.xs },
  exampleNow: { borderColor: colors.action[100] },
  pair: { flexDirection: 'row', gap: spacing.sm },
  choices: { alignItems: 'center', gap: spacing.xs },
  choicePhoto: { borderColor: colors.surface.card, borderRadius: radii.sm, borderWidth: 3, width: '76%' },
  chosenPhoto: { borderColor: colors.status.success },
  questionPhoto: { borderRadius: radii.sm },
  choiceText: { backgroundColor: colors.surface.sunken, borderRadius: spacing.sm, paddingVertical: 3 },
  chosenText: { backgroundColor: colors.status.success },
  paper: { backgroundColor: colors.surface.card, borderRadius: radii.lg, padding: spacing.lg, ...elevation.card },
  paperTop: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm, minHeight: 32 },
  paperLine: { alignItems: 'center', borderBottomColor: colors.tint.sky, borderBottomWidth: 2, flexDirection: 'row', minHeight: 48 },
  tag: { backgroundColor: colors.tint.peach, borderRadius: radii.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  steps: { flexDirection: 'row', gap: spacing.sm },
  step: { alignItems: 'center', backgroundColor: colors.surface.card, borderRadius: radii.md, flex: 1, gap: spacing.xs, padding: spacing.sm, paddingVertical: spacing.md },
  stepNow: { backgroundColor: colors.teal[600] },
  quizPhoto: { borderRadius: radii.lg },
  answer: { backgroundColor: colors.surface.card, borderColor: colors.surface.card, borderRadius: radii.md, borderWidth: 3, flex: 1, justifyContent: 'center', minHeight: 54, padding: spacing.sm },
  answerWrong: { backgroundColor: colors.status.errorTint, borderColor: colors.status.error },
  answerRight: { backgroundColor: colors.tint.mint, borderColor: colors.status.success },
  sheet: { backgroundColor: colors.surface.card, borderRadius: radii.lg, gap: spacing.md, padding: spacing.lg, ...elevation.raised },
  question: { backgroundColor: colors.surface.sunken, borderColor: colors.surface.sunken, borderRadius: radii.md, borderWidth: 3, flex: 1, minWidth: 0, padding: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { borderColor: colors.line.strong, borderRadius: radii.pill, borderWidth: 1.5, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  chipNow: { backgroundColor: colors.teal[600], borderColor: colors.teal[600] },
  tutorButton: { alignItems: 'center', backgroundColor: colors.teal[600], borderColor: colors.teal[600], borderRadius: radii.pill, borderWidth: 3, height: 64, justifyContent: 'center', width: 64 },
  plan: { backgroundColor: colors.tint.gold, borderRadius: radii.lg, gap: spacing.lg, padding: spacing.lg },
  planPhoto: { borderRadius: radii.pill, height: 56, width: 56 },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { alignItems: 'center', backgroundColor: colors.surface.card, borderRadius: radii.pill, height: 34, justifyContent: 'center', width: 34 },
  dayMet: { backgroundColor: colors.teal[600] },
});
