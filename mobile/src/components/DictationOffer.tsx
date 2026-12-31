import Ionicons from '@expo/vector-icons/Ionicons';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useFonts } from 'expo-font';
import { useVideoPlayer, VideoView } from 'expo-video';
import { type ComponentProps, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Image, ScrollView, StyleSheet, View } from 'react-native';

import { useBackAction } from '../backNavigation';
import { captureDiagnosticError } from '../diagnostics';
import {
  invitePhase, NEO_INVITES, SQUIRREL_INVITES, type InviteCues, type InvitePhase, type SquirrelInviteLanguage,
} from '../dictation/dictationInvite';
import { DICTATION_ITEM_COUNT } from '../dictation/dictationItems';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { colors, elevation, fontFamily, radii, spacing } from '../theme';
import { AppText, Button, Card, IconButton, useLanguageTheme } from '../ui';
import { ui, type TargetLanguage } from '../uiText';
import { useUiLanguage } from '../uiLanguage';
import { captionAt, WELCOME_COPY, WELCOME_EXAMPLE, type WelcomeLanguage } from '../welcomeVideo';
import { DictationMascot } from './DictationMascot';

type Icon = ComponentProps<typeof Ionicons>['name'];
type Props = {
  onStart: () => void; onSkip: () => void; onDecline: (declined: boolean) => void; active: boolean; width: number; height: number;
  /** The studied language: its words are the ones on the example paper. */
  target: TargetLanguage;
  /** After the first invitations the offer only asks (user decision 2026-12-31). */
  brief: boolean;
};
type GuideProps = Props & { onHow: () => void };
type Control = { icon: Icon; label: string; onPress: () => void };

const HANDWRITING = { [fontFamily.handwriting]: require('../../assets/welcome/Caveat_700Bold.ttf') };
const NEO = require('../../assets/welcome/neo.webp');
const TICK_SECONDS = 0.1;
/** The short invitation stops this long before the second sentence. */
const BREATH_SECONDS = 0.25;

/**
 * Asked once, right after the last card. The lesson score is already saved.
 * Neo explains the dictation (user request 2026-12-31) while the page shows it
 * being done: write on paper, one photo inside the app, checked. Help languages
 * without a Neo recording keep the squirrel's spoken invitation, same pictures.
 */
export function DictationOffer(props: Props) {
  const lang = useUiLanguage();
  const [brief, setBrief] = useState(props.brief);
  const [declined, setDeclined] = useState(false);
  const decline = (value: boolean) => { setDeclined(value); props.onDecline(value); };
  if (declined) return <Declined onClose={props.onSkip} onUndo={() => decline(false)} />;
  const guide = { ...props, brief, onDecline: decline, onHow: () => setBrief(false) };
  return lang === 'es' || lang === 'en' ? <NeoOffer {...guide} lang={lang} /> : <SquirrelOffer {...guide} lang={lang} />;
}

/** `No me interesa` says where to turn the dictation back on, and can be taken back here (user request 2026-12-31). */
function Declined({ onClose, onUndo }: { onClose: () => void; onUndo: () => void }) {
  const lang = useUiLanguage();
  useBackAction(onClose);
  return <View style={styles.page}>
    <ScrollView contentContainerStyle={[styles.column, styles.narrow]} style={styles.flex}>
      <AppText accessibilityRole="header" align="center" variant="title">{ui(lang, 'Ya no te ofreceré el dictado')}</AppText>
      <AppText align="center" color={colors.ink.secondary} variant="reading">
        {ui(lang, '¿Cambias de opinión? Actívalo otra vez cuando quieras en tu perfil.')}
      </AppText>
      <AppText align="center" color={colors.teal[600]} variant="bodyStrong">
        {`${ui(lang, 'Perfil')} › ${ui(lang, 'Dictado al final de la lección')}`}
      </AppText>
      <Card style={styles.setting}>
        <View style={styles.flex}>
          <AppText variant="bodyStrong">{ui(lang, 'Dictado al final de la lección')}</AppText>
          <AppText color={colors.ink.secondary} variant="label">{ui(lang, 'Con papel, lápiz y la cámara. No cambia tu puntuación.')}</AppText>
        </View>
        <View accessible={false} style={styles.switch}><View style={styles.knob} /></View>
      </Card>
    </ScrollView>
    <View style={[styles.footer, styles.narrow, styles.actions]}>
      <Button label={ui(lang, 'Entendido')} onPress={onClose} />
      <Button label={ui(lang, 'Mejor sí, sigue ofreciéndolo')} onPress={onUndo} variant="outline" />
    </View>
  </View>;
}

function NeoOffer({ lang, ...props }: GuideProps & { lang: WelcomeLanguage }) {
  const { active, brief, onHow } = props;
  const invite = NEO_INVITES[lang];
  const copy = WELCOME_COPY[lang];
  const [seconds, setSeconds] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [ended, setEnded] = useState(false);
  const player = useVideoPlayer(invite.video, instance => {
    instance.loop = false;
    instance.timeUpdateEventInterval = TICK_SECONDS;
  });

  useEffect(() => {
    void setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
    const subscriptions = [
      player.addListener('timeUpdate', ({ currentTime }) => setSeconds(currentTime)),
      player.addListener('playingChange', ({ isPlaying }) => setPlaying(isPlaying)),
      player.addListener('playToEnd', () => setEnded(true)),
      player.addListener('statusChange', ({ status, error }) => {
        if (status !== 'error') return;
        captureDiagnosticError(new Error(error?.message || 'dictation invitation failed'), 'dictation_invite');
        setFailed(true);
      }),
    ];
    return () => subscriptions.forEach(subscription => subscription.remove());
  }, [player]);

  const quiet = useCallback(() => { try { player.pause(); } catch { /* Released on unmount. */ } }, [player]);
  const play = useCallback(() => { try { player.play(); } catch { /* The words stay on screen. */ } }, [player]);
  // Speaks on arrival; leaving the app stops Neo, and coming back lets him finish once.
  const over = ended || failed;
  useEffect(() => {
    if (!active) { quiet(); return; }
    if (!over) play();
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  const again = () => { setEnded(false); setSeconds(0); player.currentTime = 0; play(); };
  // The short invitation is the video's first sentence.
  const hush = brief && playing && seconds >= invite.cues.paper - BREATH_SECONDS;
  useEffect(() => { if (hush) { quiet(); setEnded(true); } }, [hush, quiet]);
  // Without a video, or once it is over, every word and picture is there.
  const now = over ? Infinity : seconds;
  const line = brief ? invite.captions[0] : failed ? invite.captions.flat() : invite.captions[captionAt(invite, now)];
  const control: Control | null = failed ? null
    : playing ? { icon: 'pause', label: copy.pause, onPress: quiet }
      : over ? { icon: 'refresh', label: copy.replay, onPress: again } : { icon: 'play', label: copy.play, onPress: play };

  return <OfferPage {...props} control={control} cues={invite.cues} now={brief ? Infinity : now} onHow={() => { onHow(); again(); }} quiet={quiet}
    caption={<>
      <AppText color={colors.ink.muted} variant="label">{copy.neo}</AppText>
      <AppText color={colors.ink.muted} variant="heading">
        {line.map(([word, at], position) => <AppText key={`${at}-${position}`} variant="heading"
          color={at <= now + TICK_SECONDS / 2 ? colors.ink.primary : colors.ink.muted}>{position ? ` ${word}` : word}</AppText>)}
      </AppText>
    </>}
    face={size => <View accessibilityLabel={copy.neo} accessibilityRole="image" accessible style={[styles.neo, { height: size, width: size }]}>
      {failed ? null : <VideoView contentFit="cover" nativeControls={false} onFirstFrameRender={() => setReady(true)} player={player}
        pointerEvents="none" style={styles.fill} surfaceType="textureView" />}
      {!ready || failed ? <Image resizeMode="cover" source={NEO} style={styles.fill} /> : null}
    </View>} />;
}

function SquirrelOffer({ lang, ...props }: GuideProps & { lang: SquirrelInviteLanguage }) {
  const { active, brief } = props;
  const invite = SQUIRREL_INVITES[lang];
  const player = useAudioPlayer(invite.audio, { updateInterval: TICK_SECONDS * 1000 });
  const status = useAudioPlayerStatus(player);
  const spoken = useRef(false);
  const speak = useCallback(() => {
    try { player.seekTo(0); player.play(); } catch { /* The words stay on screen. */ }
  }, [player]);
  const quiet = useCallback(() => { try { player.pause(); } catch { /* Released on unmount. */ } }, [player]);

  // Speaks once on arrival; leaving the app stops it, and the speaker button repeats it.
  // The short invitation has no recording here, so it is silent.
  useEffect(() => {
    if (!active) { quiet(); return; }
    if (brief || spoken.current) return;
    spoken.current = true;
    speak();
  }, [active, brief, quiet, speak]);

  const talking = status.playing && active;
  return <OfferPage {...props} cues={invite.cues} quiet={quiet}
    // Stopped halfway or finished, the page shows the whole dictation.
    now={talking ? status.currentTime : Infinity}
    control={brief ? null : { icon: talking ? 'volume-high' : 'volume-medium-outline', label: ui(lang, 'Escuchar otra vez'), onPress: speak }}
    caption={<AppText variant="heading">{brief ? ui(lang, '¡Vamos al siguiente nivel!') : ui(lang, 'Si tienes libreta y lápiz a la mano, vamos a hacer un dictado.')}</AppText>}
    face={size => <DictationMascot pose={talking ? 'talking' : 'happy'} size={size - spacing.xl} />} />;
}

function OfferPage({ onStart, onSkip, onDecline, onHow, brief, width, height, target, face, caption, control, cues, now, quiet }: Omit<GuideProps, 'active'> & {
  face: (size: number) => ReactNode; caption: ReactNode; control: Control | null; cues: InviteCues; now: number; quiet: () => void;
}) {
  const lang = useUiLanguage();
  const theme = useLanguageTheme();
  // If the handwriting cannot load, the phone's own font shows.
  useFonts(HANDWRITING);
  const landscape = width > height;
  const phase = invitePhase(cues, now);
  const leave = (action: () => void) => () => { quiet(); action(); };
  useBackAction(leave(onSkip));

  const steps: { icon: Icon; label: string; phase: InvitePhase }[] = [
    { icon: 'pencil', label: ui(lang, 'Escucha y escribe'), phase: 'write' },
    { icon: 'camera', label: ui(lang, 'Una foto aquí mismo'), phase: 'camera' },
    { icon: 'checkmark-done', label: ui(lang, 'Yo la reviso'), phase: 'checked' },
  ];
  const speaker = <View style={styles.speaker}>
    <View>
      {face(landscape ? Math.min(height * .34, 132) : Math.min(132, Math.max(100, height * .16)))}
      {control ? <IconButton accessibilityLabel={control.label} icon={control.icon} onPress={control.onPress} style={styles.control} /> : null}
    </View>
    <View style={styles.caption}>{caption}</View>
  </View>;
  const buttons = <View style={styles.actions}>
    <Button icon="create-outline" label={ui(lang, '¡Sí, vamos!')} onPress={leave(onStart)} />
    <View style={styles.no}>
      <Button label={ui(lang, 'Ahora no')} onPress={leave(onSkip)} style={styles.half} variant="outline" />
      <Button label={ui(lang, 'No me interesa')} onPress={leave(() => onDecline(true))} style={styles.half} variant="ghost" />
    </View>
  </View>;
  const recommended = <View style={styles.recommended}>
    <Ionicons color={colors.action[600]} name="trophy" size={26} />
    <View style={styles.flex}>
      <AppText variant="heading">{ui(lang, 'Muy recomendado')}</AppText>
      <AppText color={colors.ink.secondary} variant="label">{ui(lang, 'Escribir te ayuda a recordar mucho mejor. ¡Hazlo siempre que puedas!')}</AppText>
    </View>
  </View>;
  const explanation = brief ? <>
    <DictationScene cues={cues} now={now} phase={phase} target={target} />
    <AppText align="center" color={colors.ink.secondary} variant="reading">{ui(lang, '{count} frases, una foto y listo.', { count: DICTATION_ITEM_COUNT })}</AppText>
    {recommended}
    <Button label={ui(lang, '¿Cómo funciona?')} onPress={onHow} variant="ghost" />
  </> : <>
    <AppText accessibilityRole="header" align="center" variant="title">{ui(lang, '¡Vamos al siguiente nivel!')}</AppText>
    <DictationScene cues={cues} now={now} phase={phase} target={target} />
    <View accessibilityRole="list" style={styles.steps}>
      {steps.map((step, index) => {
        const current = step.phase === phase && now !== Infinity;
        return <View key={step.phase} style={[styles.step, current ? { backgroundColor: theme.accent } : null]}>
          <Ionicons color={current ? colors.ink.inverse : theme.accent} name={step.icon} size={24} />
          <AppText align="center" color={current ? colors.ink.inverse : colors.ink.primary} variant="label">{`${index + 1}. ${step.label}`}</AppText>
        </View>;
      })}
    </View>
    <View style={styles.easy}>
      <Ionicons color={colors.status.success} name="happy-outline" size={24} />
      <AppText style={styles.flex} variant="bodyStrong">{ui(lang, 'La cámara se abre aquí. No tienes que guardar ni subir nada.')}</AppText>
    </View>
    {recommended}
  </>;

  // The buttons never scroll away: on every phone the way in and the way out stay in sight.
  if (landscape) return <View style={[styles.page, styles.row]}>
    <ScrollView contentContainerStyle={styles.column} style={styles.flex}>{speaker}{buttons}</ScrollView>
    <ScrollView contentContainerStyle={styles.column} style={styles.flex}>{explanation}</ScrollView>
  </View>;
  return <View style={styles.page}>
    <ScrollView contentContainerStyle={[styles.column, styles.narrow]} style={styles.flex}>{speaker}{explanation}</ScrollView>
    <View style={[styles.footer, styles.narrow]}>{buttons}</View>
  </View>;
}

/** The whole dictation on one sheet of paper: written by hand, framed by the app's own camera, checked. */
function DictationScene({ cues, now, phase, target }: { cues: InviteCues; now: number; phase: InvitePhase; target: TargetLanguage }) {
  const theme = useLanguageTheme();
  const reduceMotion = useReducedMotion();
  const { boy, girl } = WELCOME_EXAMPLE[target];
  const camera = phase === 'camera';
  const taken = now >= cues.shoot;
  const flash = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!camera || !taken || reduceMotion) return;
    flash.setValue(1);
    const fade = Animated.timing(flash, { toValue: 0, duration: 420, useNativeDriver: true });
    fade.start();
    return () => { fade.stop(); flash.setValue(0); };
  }, [camera, flash, reduceMotion, taken]);

  return <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[styles.scene, { backgroundColor: camera ? colors.ink.primary : theme.tint }]}>
    <View style={styles.viewfinder}>
      <View style={styles.paper}>
        {[[boy, cues.write], [girl, cues.second]].map(([text, at], index) => <View key={index} style={styles.paperLine}>
          <AppText adjustsFontSizeToFit color={colors.stage.learn} minimumFontScale={0.6} numberOfLines={1} style={[styles.flex, now >= Number(at) ? null : styles.hidden]} variant="handwriting">{`${index + 1}. ${text}`}</AppText>
          <Ionicons color={colors.status.success} name="checkmark-circle" size={28} style={phase === 'checked' ? null : styles.hidden} />
        </View>)}
      </View>
      {camera ? <>
        <View style={[styles.corner, styles.topLeft]} />
        <View style={[styles.corner, styles.topRight]} />
        <View style={[styles.corner, styles.bottomLeft]} />
        <View style={[styles.corner, styles.bottomRight]} />
      </> : null}
    </View>
    {/* The same size in every phase, so the paper never moves. */}
    {camera ? <View style={[styles.side, styles.shutter, taken ? styles.shutterPressed : null]}>
      <Ionicons color={taken ? colors.ink.inverse : colors.action[600]} name="camera" size={24} />
    </View> : <View style={styles.side}>
      <Ionicons color={theme.accent} name={phase === 'write' ? 'pencil' : 'happy'} size={36} />
    </View>}
    <Animated.View pointerEvents="none" style={[styles.fill, styles.flash, { opacity: flash }]} />
  </View>;
}

const CORNER = 26;
const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  hidden: { opacity: 0 },
  fill: { bottom: 0, height: '100%', left: 0, position: 'absolute', right: 0, top: 0, width: '100%' },
  page: { backgroundColor: colors.surface.page, flex: 1 },
  row: { flexDirection: 'row' },
  column: { flexGrow: 1, gap: spacing.md, justifyContent: 'center', padding: spacing.lg },
  narrow: { alignSelf: 'center', maxWidth: 520, width: '100%' },
  footer: { paddingBottom: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  speaker: { alignItems: 'center', flexDirection: 'row', gap: spacing.md },
  neo: { backgroundColor: colors.surface.sunken, borderRadius: radii.lg, overflow: 'hidden' },
  control: { bottom: -spacing.sm, position: 'absolute', right: -spacing.sm },
  // Room for the longest line, so nothing below moves while Neo talks.
  caption: { backgroundColor: colors.surface.card, borderRadius: radii.md, flex: 1, gap: spacing.xs, justifyContent: 'center', minHeight: 140, minWidth: 0, padding: spacing.md, ...elevation.card },
  recommended: { alignItems: 'center', backgroundColor: colors.tint.gold, borderColor: colors.stage.use, borderRadius: radii.md, borderWidth: 2, flexDirection: 'row', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  setting: { alignItems: 'center', flexDirection: 'row', gap: spacing.md },
  switch: { backgroundColor: colors.line.strong, borderRadius: radii.pill, height: 28, justifyContent: 'center', padding: 3, width: 48 },
  knob: { backgroundColor: colors.surface.card, borderRadius: radii.pill, height: 22, width: 22 },
  scene: { alignItems: 'center', borderRadius: radii.lg, flexDirection: 'row', gap: spacing.md, overflow: 'hidden', padding: spacing.md },
  viewfinder: { flex: 1, minWidth: 0, padding: spacing.sm },
  paper: { backgroundColor: colors.surface.card, borderRadius: spacing.xs, paddingBottom: spacing.md, paddingHorizontal: spacing.md },
  paperLine: { alignItems: 'center', borderBottomColor: colors.tint.sky, borderBottomWidth: 2, flexDirection: 'row', minHeight: 46 },
  corner: { borderColor: colors.ink.inverse, height: CORNER, position: 'absolute', width: CORNER },
  topLeft: { borderLeftWidth: 4, borderTopLeftRadius: radii.sm, borderTopWidth: 4, left: 0, top: 0 },
  topRight: { borderRightWidth: 4, borderTopRightRadius: radii.sm, borderTopWidth: 4, right: 0, top: 0 },
  bottomLeft: { borderBottomLeftRadius: radii.sm, borderBottomWidth: 4, borderLeftWidth: 4, bottom: 0, left: 0 },
  bottomRight: { borderBottomRightRadius: radii.sm, borderBottomWidth: 4, borderRightWidth: 4, bottom: 0, right: 0 },
  side: { alignItems: 'center', height: 52, justifyContent: 'center', width: 52 },
  shutter: { backgroundColor: colors.surface.card, borderColor: colors.action[500], borderRadius: radii.pill, borderWidth: 4 },
  shutterPressed: { backgroundColor: colors.action[600] },
  flash: { backgroundColor: colors.surface.card },
  steps: { flexDirection: 'row', gap: spacing.sm },
  step: { alignItems: 'center', backgroundColor: colors.surface.card, borderRadius: radii.md, flex: 1, gap: spacing.xs, minWidth: 0, padding: spacing.sm },
  easy: { alignItems: 'center', backgroundColor: colors.tint.mint, borderRadius: radii.md, flexDirection: 'row', gap: spacing.sm, padding: spacing.md },
  actions: { gap: spacing.sm },
  no: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm },
  half: { flex: 1, minWidth: 0 },
});
