import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tutorContextKey, tutorSuggestions, type TutorContext } from '../lessonTutor';
import { tutorGrammarQuestions } from '../tutorGrammarQuestions';
import { ui } from '../uiText';
import type { useLessonTutor } from '../hooks/useLessonTutor';
import { speakTutor, transcribeTutor } from '../tutorApi';
import { useTutorVoicePreference } from '../hooks/useTutorVoicePreference';
import { setTutorVoiceIntent } from '../tutorPresentation';
import { useTutorReplyReveal } from '../hooks/useTutorReplyReveal';
import { tutorSpeechQueue } from '../tutorSpeechStream';
import { playNativeTutorSegment } from '../tutorSpeechPlayback';
import type { PracticePresentation } from '../lessonPractice';
import { colors } from '../theme/colors';
import { elevation, minTouchTarget, radii, spacing } from '../theme/layout';
import { typography } from '../theme/typography';
import { LiamAvatar } from './LiamAvatar';
import { TutorActivity } from './TutorActivity';

type Props = { tutor: ReturnType<typeof useLessonTutor>; context: TutorContext; title: string; answer: string; active: boolean; practice?: PracticePresentation };
export function LessonTutorSheet({ tutor, context, title, answer, active, practice }: Props) {
  // The help language rides on the tutor context; this sheet's voice test loads it without React context.
  const lang = context.help_language || 'es';
  const speechTransport = practice?.speak || speakTutor;
  const transcriptionTransport = practice?.transcribe || transcribeTutor;
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const [draft, setDraft] = useState('');
  const { enabled: voiceReplies, ready: voicePreferenceReady, setEnabled: setVoiceReplies } = useTutorVoicePreference(AsyncStorage);
  const [voiceError, setVoiceError] = useState('');
  const [phase, setPhase] = useState<'idle' | 'preparing' | 'recording' | 'transcribing' | 'loading' | 'speaking'>('idle');
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true });
  const recording = useAudioRecorderState(recorder, 200);
  const player = useAudioPlayer(null);
  const playback = useAudioPlayerStatus(player);
  const scroll = useRef<ScrollView>(null);
  const run = useRef(0);
  const voiceAbort = useRef<AbortController | null>(null);
  const audioFile = useRef<File | null>(null);
  const recordingStarted = useRef(false);
  const permissionRun = useRef<number | null>(null);
  const resumeCapture = useRef<(() => void) | null>(null);
  const recorderWork = useRef<Promise<void>>(Promise.resolve());
  const serializeRecorder = useCallback((work: () => Promise<void>) => {
    const task = recorderWork.current.catch(() => undefined).then(work);
    recorderWork.current = task.catch(() => undefined);
    return task;
  }, []);
  const lastSpoken = useRef('');
  const speechMessage = useRef('');
  const foreground = useRef(AppState.currentState === 'active');
  const visible = useRef(tutor.visible && active);
  visible.current = tutor.visible && active;
  const cardKey = tutorContextKey(context);
  const { latestKey, reveal, waiting } = useTutorReplyReveal(tutor.messages, cardKey, voiceReplies, voicePreferenceReady);
  useEffect(() => {
    if (practice) return;
    setTutorVoiceIntent(voiceReplies && voicePreferenceReady);
    return () => setTutorVoiceIntent(false);
  }, [practice, voiceReplies, voicePreferenceReady]);

  const stopVoice = useCallback((revealPending = true) => {
    if (revealPending && speechMessage.current) reveal(speechMessage.current);
    speechMessage.current = '';
    run.current++; voiceAbort.current?.abort(); voiceAbort.current = null;
    permissionRun.current = null;
    try { player.pause(); } catch { /* May already be released on unmount. */ }
    if (recordingStarted.current) {
      recordingStarted.current = false;
      void serializeRecorder(async () => {
        await recorder.stop();
        if (recorder.uri) { try { new File(recorder.uri).delete(); } catch {} }
        await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: false });
      }).catch(() => undefined);
    }
    if (audioFile.current) { try { audioFile.current.delete(); } catch {} audioFile.current = null; }
    setPhase('idle');
  }, [player, recorder, serializeRecorder, reveal]);
  useEffect(() => {
    // A system permission dialog can temporarily make the app inactive. Keep
    // this tap alive, but wait for both AppState and the parent before capture.
    if (!tutor.visible || (!active && permissionRun.current === null)) stopVoice();
    resumeCapture.current?.();
  }, [tutor.visible, active, stopVoice]);
  useEffect(() => () => stopVoice(), [cardKey, stopVoice]);
  useEffect(() => { setDraft(''); setVoiceError(''); lastSpoken.current = ''; }, [cardKey]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      foreground.current = state === 'active';
      if (!foreground.current && permissionRun.current === null) stopVoice();
      resumeCapture.current?.();
    });
    return () => subscription.remove();
  }, [stopVoice]);
  const play = useCallback(async (text: string, messageKey = latestKey) => {
    stopVoice(false); setVoiceError(''); setPhase('loading');
    speechMessage.current = messageKey;
    const generation = run.current;
    const controller = new AbortController(); voiceAbort.current = controller;
    const timer = setTimeout(() => controller.abort(), 45000);
    const queue = tutorSpeechQueue(async base64 => {
      if (controller.signal.aborted || generation !== run.current || !visible.current || !foreground.current) throw new Error('Audio cancelled');
      const file = new File(Paths.cache, `lesson-tutor-${Date.now()}-${generation}.mp3`);
      audioFile.current = file;
      try {
        file.write(base64, { encoding: 'base64' });
        setPhase('loading');
        await playNativeTutorSegment(player, file.uri, controller.signal, () => {
          if (generation === run.current && visible.current && foreground.current) { reveal(messageKey); setPhase('speaking'); }
        }, () => setAudioModeAsync({ allowsRecording: false, playsInSilentMode: false }));
        if (generation === run.current) setPhase('loading');
      } finally {
        try { file.delete(); } catch {}
        if (audioFile.current === file) audioFile.current = null;
      }
    }, () => controller.abort());
    try {
      await speechTransport(context, text, controller.signal, queue.add);
      clearTimeout(timer);
      await queue.finish();
      if (controller.signal.aborted) throw new Error('Audio cancelled');
      if (generation === run.current) setPhase('idle');
    } catch {
      controller.abort();
      await queue.finish().catch(() => undefined);
      if (generation === run.current && visible.current) {
        reveal(messageKey); setVoiceError(ui(lang, 'No pudimos reproducir la voz. Puedes leer la explicación.')); setPhase('idle');
      }
    } finally { clearTimeout(timer); if (generation === run.current) voiceAbort.current = null; }
  }, [context, lang, latestKey, player, reveal, speechTransport, stopVoice]);
  useEffect(() => {
    const last = tutor.messages[tutor.messages.length - 1];
    const messageKey = latestKey;
    if (!tutor.visible || !active || !foreground.current || !voicePreferenceReady || !voiceReplies || tutor.busy || phase !== 'idle' || last?.role !== 'assistant' || lastSpoken.current === messageKey) return;
    lastSpoken.current = messageKey;
    void play(last.content);
  }, [active, latestKey, phase, play, tutor.busy, tutor.messages, tutor.visible, voicePreferenceReady, voiceReplies]);

  const startRecording = async () => {
    stopVoice(); setVoiceError(''); setPhase('preparing');
    const generation = run.current;
    const controller = new AbortController(); voiceAbort.current = controller;
    try {
      let permission = await AudioModule.getRecordingPermissionsAsync();
      if (generation !== run.current) return;
      if (!permission.granted) {
        permissionRun.current = generation;
        permission = await AudioModule.requestRecordingPermissionsAsync();
      }
      if (generation !== run.current) return;
      if (!foreground.current || !visible.current) {
        await new Promise<void>((resolve, reject) => {
          const finish = (error?: Error) => {
            clearTimeout(timer); controller.signal.removeEventListener('abort', cancel);
            if (resumeCapture.current === resume) resumeCapture.current = null;
            if (error) reject(error); else resolve();
          };
          const cancel = () => finish(new Error(ui(lang, 'Grabación cancelada.')));
          const resume = () => { if (foreground.current && visible.current) finish(); };
          const timer = setTimeout(() => finish(new Error(ui(lang, 'Vuelve a tocar el micrófono para grabar.'))), 10000);
          resumeCapture.current = resume;
          controller.signal.addEventListener('abort', cancel, { once: true });
          if (controller.signal.aborted) cancel(); else resume();
        });
      }
      if (permissionRun.current === generation) permissionRun.current = null;
      if (generation !== run.current || !visible.current || !foreground.current) return;
      if (!permission.granted) throw new Error(ui(lang, 'Permite el micrófono en Ajustes, o escribe tu respuesta.'));
      await serializeRecorder(async () => {
        if (generation !== run.current || !visible.current || !foreground.current) return;
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        if (generation !== run.current || !visible.current || !foreground.current) {
          await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: false });
          return;
        }
        await recorder.prepareToRecordAsync();
        if (generation !== run.current || !visible.current || !foreground.current) {
          await recorder.stop();
          if (recorder.uri) { try { new File(recorder.uri).delete(); } catch {} }
          await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: false });
          return;
        }
        recorder.record(); recordingStarted.current = true;
      });
      if (generation !== run.current || !visible.current) return;
      lastSpoken.current = latestKey;
      setPhase('recording');
    } catch (cause) {
      if (generation === run.current) { setPhase('idle'); setVoiceError(cause instanceof Error ? cause.message : ui(lang, 'No pudimos abrir el micrófono.')); }
    } finally {
      if (permissionRun.current === generation) permissionRun.current = null;
      if (voiceAbort.current === controller) voiceAbort.current = null;
    }
  };
  const finishRecording = useCallback(async () => {
    if (!recordingStarted.current) return;
    recordingStarted.current = false; setPhase('transcribing');
    const generation = run.current;
    const controller = new AbortController(); voiceAbort.current = controller;
    const timer = setTimeout(() => controller.abort(), 45000);
    let file: File | null = null;
    try {
      let uri: string | null = null;
      await serializeRecorder(async () => {
        await recorder.stop();
        uri = recorder.uri;
        await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: false });
      });
      if (!uri) throw new Error('No recording');
      file = new File(uri);
      const encoded = await file.base64();
      if (generation !== run.current || !visible.current) return;
      const text = await transcriptionTransport(context, encoded, Platform.OS === 'web' ? 'webm' : 'm4a', controller.signal);
      if (generation === run.current && visible.current) setDraft(text);
    } catch {
      if (generation === run.current && visible.current) setVoiceError(ui(lang, 'No pudimos transcribir tu pregunta. Graba otra vez o escríbela.'));
    } finally {
      clearTimeout(timer); if (file) { try { file.delete(); } catch {} }
      if (generation === run.current) { voiceAbort.current = null; setPhase('idle'); }
    }
  }, [context, lang, recorder, serializeRecorder, transcriptionTransport]);
  useEffect(() => {
    if (phase !== 'recording') return;
    const timer = setTimeout(() => void finishRecording(), 60000);
    return () => clearTimeout(timer);
  }, [finishRecording, phase]);
  const send = async (text = draft) => {
    if (practice?.complete) return;
    stopVoice(); setVoiceError('');
    if (await tutor.send(text)) setDraft('');
  };
  const close = () => { stopVoice(); tutor.close(); };
  const voiceBusy = phase === 'preparing' || phase === 'recording' || phase === 'transcribing';
  const landscape = viewport.width > viewport.height;
  const avatarState = phase === 'speaking' && playback.playing ? 'speaking' : phase === 'recording' ? 'listening' : tutor.busy || phase === 'loading' ? 'thinking' : practice?.complete ? 'complete' : 'idle';
  const avatarCaption = avatarState === 'speaking' ? ui(lang, 'Liam está hablando') : avatarState === 'listening' ? ui(lang, 'Te escucho') : avatarState === 'thinking' ? ui(lang, 'Preparando tu respuesta…') : avatarState === 'complete' ? ui(lang, '¡Buen trabajo!') : ui(lang, 'Tu turno · Toca el micrófono');
  return <Modal visible={tutor.visible} transparent animationType="fade" onRequestClose={close}>
    <View style={[styles.backdrop, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }]}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.sheet}>
        <View style={styles.heading}>
          <View style={styles.headingRow}><View style={styles.headingText}><Text accessibilityRole="header" style={styles.title}>{practice ? ui(lang, 'Practica con Liam') : ui(lang, 'Tutor IA')}</Text></View>
            <Pressable accessibilityRole="switch" accessibilityLabel={ui(lang, 'Respuestas con voz')} accessibilityState={{ checked: voiceReplies }}
              onPress={() => { setVoiceReplies(!voiceReplies); if (voiceReplies && (phase === 'speaking' || phase === 'loading')) stopVoice(); }} style={styles.voiceToggle}>
              <Ionicons name={voiceReplies ? 'volume-high-outline' : 'volume-mute-outline'} size={23} color={colors.teal[600]} />
              <Text maxFontSizeMultiplier={1.3} style={styles.preferenceText}>{voiceReplies ? ui(lang, 'Voz') : ui(lang, 'Sin voz')}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={practice ? ui(lang, 'Cerrar repaso y volver al curso') : ui(lang, 'Cerrar tutor y volver a la lección')} onPress={close} style={styles.iconButton}><Ionicons name="close" size={26} color={colors.ink.secondary} /></Pressable>
          </View><Text style={styles.subheading}>{title} · {practice ? ui(lang, 'Repaso opcional') : ui(lang, 'Lección en pausa')}</Text>
        </View>
        <View style={[styles.conversation, practice && landscape ? styles.conversationLandscape : null]}>
        {practice ? <View style={[styles.avatarStage, landscape ? styles.avatarStageLandscape : null]}>
          <LiamAvatar speaking={avatarState === 'speaking'} state={avatarState} player={player} active={tutor.visible && active}
            size={landscape ? 150 : viewport.height < 720 || viewport.fontScale > 1.3 ? 140 : Math.min(280, viewport.width - 64)} />
          <Text style={styles.avatarCaption}>{avatarCaption}</Text>
        </View> : null}
        <ScrollView ref={scroll} style={styles.messages} contentContainerStyle={styles.messageContent} keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}>
          {practice ? <Text style={styles.context}>{ui(lang, 'Liam guía el intercambio. {answers} de {limit} respuestas. Tu progreso no cambia.', { answers: practice.answers, limit: practice.limit })}</Text> : answer ? <Text style={styles.context}>{ui(lang, 'Tu respuesta: {answer}', { answer })}</Text> : <Text style={styles.context}>{ui(lang, 'Una pista para esta tarjeta. Tú eliges la respuesta.')}</Text>}
          {tutor.messages.map((message, index) => waiting && index === tutor.messages.length - 1 ? null : <View key={index} style={[styles.bubble, message.role === 'user' && styles.userBubble]}>
            <Text selectable style={styles.message}>{message.content}</Text>
            {message.role === 'assistant' ? <Pressable accessibilityRole="button" accessibilityLabel={ui(lang, 'Escuchar explicación')} disabled={voiceBusy}
              onPress={() => void play(message.content)} style={styles.speaker}><Ionicons name="volume-medium-outline" size={24} color={colors.teal[600]} /></Pressable> : null}
          </View>)}
          {tutor.busy || waiting || phase === 'loading' || phase === 'speaking' ? <View style={[styles.status, (tutor.busy || waiting) && styles.pending]}>
            {!practice ? <TutorActivity state={phase === 'speaking' && playback.playing ? 'speaking' : 'thinking'} active={tutor.visible && active} /> : null}
            <Text accessibilityLiveRegion="polite" style={styles.statusText}>{tutor.busy || waiting || phase === 'loading' ? ui(lang, 'Pensando…') : ui(lang, 'Hablando…')}</Text></View> : null}
          {tutor.error ? <View accessibilityLiveRegion="polite"><Text style={styles.error}>{tutor.error}</Text><Pressable accessibilityRole="button" onPress={tutor.retry} style={styles.chip}><Text style={styles.chipText}>{ui(lang, 'Reintentar')}</Text></Pressable></View> : null}
          {!practice?.complete && !tutor.busy && !waiting && tutor.messages.length > 0 ? <View style={styles.suggestions}>{(practice ? [ui(lang, 'Dame una pista.'), ui(lang, 'Más fácil, por favor.')] : [...tutorSuggestions(lang), ...tutorGrammarQuestions(tutor.messages, lang)]).map(text => <Pressable key={text} accessibilityRole="button" disabled={voiceBusy}
            hitSlop={suggestionSlop} onPress={() => void send(text)} style={styles.suggestion}><Text style={styles.suggestionText}>{text}</Text></Pressable>)}</View> : null}
        </ScrollView>
        </View>
        <View style={styles.composer}>
          {voiceError ? <View><Text accessibilityLiveRegion="polite" style={styles.error}>{voiceError}</Text>{tutor.messages.at(-1)?.role === 'assistant' ? <Pressable accessibilityRole="button" accessibilityLabel={ui(lang, 'Reintentar voz')} onPress={() => void play(tutor.messages.at(-1)!.content)} style={styles.chip}><Text style={styles.chipText}>{ui(lang, 'Reintentar voz')}</Text></Pressable> : null}</View> : null}
          {practice?.complete ? <View style={styles.recording}><Text accessibilityLiveRegion="polite" style={styles.statusText}>{waiting ? ui(lang, 'Preparando tu feedback…') : ui(lang, 'Repaso terminado · Tu feedback está arriba.')}</Text><Pressable accessibilityRole="button" onPress={close} style={styles.finish}><Text style={styles.finishText}>{ui(lang, 'Volver a mi resultado')}</Text></Pressable></View> : voiceBusy ? <View style={styles.recording}>
            <Text accessibilityLiveRegion="polite" style={styles.statusText}>{phase === 'recording' ? ui(lang, 'Grabando… {seconds} s', { seconds: Math.floor(recording.durationMillis / 1000) }) : phase === 'transcribing' ? ui(lang, 'Transcribiendo…') : ui(lang, 'Abriendo micrófono…')}</Text>
            {phase === 'recording' ? <><View style={styles.recordingVisual}><TutorActivity state="listening" active={tutor.visible && active} level={Math.max(0.2, ((recording.metering ?? -60) + 60) / 45)} /></View><Pressable accessibilityRole="button" accessibilityLabel={ui(lang, 'Terminar grabación')} onPress={() => void finishRecording()} style={styles.finish}><Text style={styles.finishText}>{ui(lang, 'Terminar grabación')}</Text></Pressable></> : <ActivityIndicator color={colors.teal[600]} />}
            <Pressable accessibilityRole="button" onPress={() => stopVoice()} style={styles.chip}><Text style={styles.chipText}>{ui(lang, 'Cancelar')}</Text></Pressable>
          </View> : <View style={styles.inputRow}>
            <TextInput accessibilityLabel={practice ? ui(lang, 'Tu respuesta para Liam') : ui(lang, 'Tu pregunta para el tutor')} placeholder={practice ? ui(lang, 'Escribe o graba tu respuesta…') : ui(lang, 'Escribe tu pregunta…')} multiline maxLength={1200} value={draft} onChangeText={setDraft} style={styles.input} />
            <Pressable accessibilityRole="button" accessibilityLabel={practice ? ui(lang, 'Grabar respuesta') : ui(lang, 'Grabar pregunta')} disabled={tutor.busy} onPress={() => void startRecording()} style={styles.iconButton}><Ionicons name="mic-outline" size={25} color={colors.teal[600]} /></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={practice ? ui(lang, 'Enviar respuesta') : ui(lang, 'Enviar pregunta')} disabled={tutor.busy || !draft.trim()} onPress={() => void send()} style={[styles.send, (tutor.busy || !draft.trim()) && styles.disabled]}><Ionicons name="send" size={23} color={colors.ink.inverse} /></Pressable>
          </View>}
          {phase === 'speaking' || phase === 'loading' ? <Pressable accessibilityRole="button" onPress={() => stopVoice()} style={styles.chip}><Text style={styles.chipText}>{ui(lang, 'Detener voz')}</Text></Pressable> : null}
          <Text style={styles.notice}>{practice ? ui(lang, 'Práctica con IA · La transcripción no es una nota de pronunciación.') : ui(lang, 'Tutor con IA · Puede equivocarse. Se necesita internet.')}</Text>
        </View>
      </KeyboardAvoidingView>
    </View>
  </Modal>;
}
// Short chips sit close together; the slop fills the gap, so each keeps a 48-point tap height.
const suggestionHeight = 40;
const suggestionSlop = { top: (minTouchTarget - suggestionHeight) / 2, bottom: (minTouchTarget - suggestionHeight) / 2 };
const styles = StyleSheet.create({
  backdrop: { alignItems: 'center', backgroundColor: colors.surface.scrim, flex: 1, justifyContent: 'center', paddingHorizontal: spacing.sm },
  sheet: { backgroundColor: colors.surface.page, borderRadius: radii.lg, flex: 1, maxHeight: 880, maxWidth: 680, overflow: 'hidden', width: '100%', ...elevation.raised },
  heading: { backgroundColor: colors.surface.card, borderBottomWidth: 1, borderColor: colors.line.soft, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  headingRow: { alignItems: 'center', flexDirection: 'row', gap: spacing.xs },
  voiceToggle: { alignItems: 'center', backgroundColor: colors.teal[100], borderRadius: radii.md, justifyContent: 'center', minHeight: minTouchTarget, minWidth: 64, paddingHorizontal: spacing.sm },
  headingText: { flex: 1 }, title: { ...typography.title, color: colors.ink.primary }, subheading: { ...typography.label, color: colors.ink.secondary, marginTop: 2 },
  conversation: { flex: 1, minHeight: 0 }, conversationLandscape: { flexDirection: 'row' },
  avatarStage: { alignItems: 'center', backgroundColor: colors.teal[50], flexShrink: 1, paddingBottom: spacing.xs, paddingTop: spacing.sm },
  avatarStageLandscape: { justifyContent: 'center', width: 176 },
  avatarCaption: { ...typography.label, color: colors.teal[700], marginTop: 2, paddingHorizontal: spacing.sm, textAlign: 'center' },
  messages: { flex: 1, minHeight: 0 }, messageContent: { gap: spacing.md, padding: spacing.lg },
  context: { ...typography.body, backgroundColor: colors.action[100], borderRadius: radii.md, color: colors.action.ink, padding: spacing.md },
  bubble: { alignSelf: 'flex-start', backgroundColor: colors.surface.card, borderRadius: radii.md, maxWidth: '96%', padding: spacing.lg, ...elevation.card },
  userBubble: { alignSelf: 'flex-end', backgroundColor: colors.teal[100], elevation: 0, shadowOpacity: 0 },
  message: { ...typography.reading, color: colors.ink.primary },
  speaker: { alignItems: 'center', alignSelf: 'flex-end', justifyContent: 'center', marginBottom: -spacing.sm, marginRight: -spacing.sm, minHeight: minTouchTarget, minWidth: minTouchTarget },
  status: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm }, statusText: { ...typography.button, color: colors.teal[600] },
  pending: { justifyContent: 'center', minHeight: 130 },
  suggestions: { columnGap: spacing.sm, flexDirection: 'row', flexWrap: 'wrap', paddingVertical: spacing.xs, rowGap: minTouchTarget - suggestionHeight },
  suggestion: { backgroundColor: colors.teal[50], borderRadius: radii.md, justifyContent: 'center', minHeight: suggestionHeight, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  suggestionText: { ...typography.label, color: colors.teal[700] },
  chip: { alignSelf: 'flex-start', backgroundColor: colors.teal[50], borderRadius: radii.md, justifyContent: 'center', minHeight: minTouchTarget, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  chipText: { ...typography.bodyStrong, color: colors.teal[700] },
  composer: { backgroundColor: colors.surface.card, borderColor: colors.line.soft, borderTopWidth: 1, paddingBottom: spacing.sm, paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  preferenceText: { ...typography.caption, color: colors.teal[700] },
  inputRow: { alignItems: 'center', flexDirection: 'row', gap: spacing.xs },
  input: { ...typography.button, backgroundColor: colors.surface.page, borderColor: colors.line.strong, borderRadius: radii.md, borderWidth: 1.5, color: colors.ink.primary, flex: 1, maxHeight: 100, minHeight: minTouchTarget, paddingHorizontal: spacing.md },
  iconButton: { alignItems: 'center', justifyContent: 'center', minHeight: minTouchTarget, minWidth: minTouchTarget },
  send: { alignItems: 'center', backgroundColor: colors.action[600], borderRadius: radii.pill, height: minTouchTarget, justifyContent: 'center', width: minTouchTarget },
  disabled: { opacity: 0.4 },
  error: { ...typography.body, color: colors.status.error, paddingVertical: spacing.xs }, notice: { ...typography.caption, color: colors.ink.muted, marginTop: spacing.sm, textAlign: 'center' },
  recording: { gap: spacing.sm }, recordingVisual: { alignItems: 'center', padding: spacing.sm },
  finish: { alignItems: 'center', backgroundColor: colors.action[600], borderRadius: radii.md, justifyContent: 'center', minHeight: minTouchTarget, padding: spacing.md },
  finishText: { ...typography.button, color: colors.ink.inverse },
});
