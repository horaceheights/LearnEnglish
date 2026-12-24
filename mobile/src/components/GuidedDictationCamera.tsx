import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, BackHandler, Easing, Image, type LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';

import { cropToFrame, dictationFrame, guidedCamera, type FramedPhoto } from '../dictation/dictationCamera';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { colors, radii, spacing } from '../theme';
import { AppText, Button, IconButton } from '../ui';
import { ui } from '../uiText';
import { useUiLanguage } from '../uiLanguage';

const TIP_MS = 3500;
const SWEEP_MS = 2200;
const START_MS = 6000;

/**
 * The guided dictation photo (user request 2026-12-24). It opens inside the app and
 * tells the learner to put only the lines they just wrote inside the frame. Whatever
 * is outside the frame, such as an earlier round on the same page, is cut off before
 * the photo is sent. The learner checks the cut-out before it is graded.
 */
export function GuidedDictationCamera({ lineCount, active, landscape, onPhoto, onClose, onUnavailable }: {
  lineCount: number; active: boolean; landscape: boolean;
  onPhoto: (base64: string) => void; onClose: () => void; onUnavailable: () => void;
}) {
  const lang = useUiLanguage();
  const reduceMotion = useReducedMotion();
  const { CameraView } = guidedCamera();
  const camera = useRef<InstanceType<typeof CameraView>>(null);
  const mounted = useRef(true);
  const [area, setArea] = useState({ width: 0, height: 0 });
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [light, setLight] = useState(false);
  const [tip, setTip] = useState(0);
  const [photo, setPhoto] = useState<FramedPhoto | null>(null);
  const [retry, setRetry] = useState(false);
  const sweep = useRef(new Animated.Value(0)).current;

  const one = lineCount === 1;
  const tips = [
    one ? ui(lang, 'Acércate hasta que llene el marco.') : ui(lang, 'Acércate hasta que llenen el marco.'),
    ui(lang, 'Deja fuera lo que escribiste antes.'),
    ui(lang, 'Busca buena luz, sin sombras.'),
    ui(lang, 'No muevas el teléfono y toca el botón.'),
  ];

  // The preview box keeps the camera's own 3:4 shape, so the frame on screen and
  // the cut-out of the photo are the same piece of paper.
  const shape = landscape ? 4 / 3 : 3 / 4;
  const boxWidth = Math.floor(Math.min(area.width, area.height * shape));
  const boxHeight = Math.floor(boxWidth / shape);
  const frame = dictationFrame(lineCount, landscape);
  const frameWidth = boxWidth * frame.width;
  const frameHeight = boxHeight * frame.height;
  const sideWidth = (boxWidth - frameWidth) / 2;
  const bandHeight = (boxHeight - frameHeight) / 2;

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  // A camera that never starts hands over to the phone's own camera app.
  useEffect(() => {
    if (ready || photo || !active || !boxWidth) return;
    const timer = setTimeout(onUnavailable, START_MS);
    return () => clearTimeout(timer);
  }, [active, boxWidth > 0, onUnavailable, photo, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (photo || !active) return;
    const timer = setInterval(() => setTip(current => (current + 1) % tips.length), TIP_MS);
    return () => clearInterval(timer);
  }, [active, photo, tips.length]);

  useEffect(() => {
    if (reduceMotion || photo || !active) { sweep.setValue(0); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(sweep, { toValue: 1, duration: SWEEP_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(sweep, { toValue: 0, duration: SWEEP_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [active, photo, reduceMotion, sweep]);

  const retake = useCallback(() => { setPhoto(null); setReady(false); setRetry(false); }, []);

  // Android's back button leaves the check first, then the camera, never the lesson.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (photo) retake(); else onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose, photo, retake]);

  const shoot = useCallback(async () => {
    if (!camera.current || !ready || busy) return;
    setBusy(true);
    setRetry(false);
    try {
      const taken = await camera.current.takePictureAsync({ quality: 1, exif: false });
      const framed = await cropToFrame(taken, shape, frame);
      if (mounted.current) { setPhoto(framed); setLight(false); }
    } catch {
      if (mounted.current) setRetry(true);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }, [busy, frame, ready, shape]);

  const measure = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setArea({ width, height });
  };

  return <View style={[styles.page, landscape ? styles.row : null]}>
    <View style={[styles.guide, landscape ? styles.side : null]}>
      <View style={styles.bar}>
        <IconButton accessibilityLabel={ui(lang, 'Cerrar la cámara')} icon="close" onPress={onClose} />
        {photo ? null : <IconButton accessibilityLabel={light ? ui(lang, 'Apagar la luz') : ui(lang, 'Encender la luz')}
          icon={light ? 'flashlight' : 'flashlight-outline'} onPress={() => setLight(current => !current)} />}
      </View>
      <AppText accessibilityRole="header" align="center" color={colors.ink.inverse} variant="heading">
        {photo ? (one ? ui(lang, '¿Se lee bien tu frase?') : ui(lang, '¿Se leen bien tus {count} frases?', { count: lineCount }))
          : one ? ui(lang, 'Enfoca solo tu frase nueva.') : ui(lang, 'Enfoca solo tus {count} frases nuevas.', { count: lineCount })}
      </AppText>
      {photo ? null : <View style={styles.tip}>
        <AppText align="center" color={colors.ink.inverse} variant="reading">
          {retry ? ui(lang, 'La foto no salió. Inténtalo otra vez.') : tips[tip]}
        </AppText>
      </View>}
    </View>

    <View onLayout={measure} style={styles.stage}>
      {photo ? <Image accessibilityLabel={ui(lang, 'Tu foto')} resizeMode="contain" source={{ uri: photo.uri }} style={styles.check} />
        : boxWidth > 0 ? <View style={{ height: boxHeight, width: boxWidth }}>
          <CameraView animateShutter={false} active={active} enableTorch={light} facing="back" mode="picture" mute
            onCameraReady={() => setReady(true)} onMountError={onUnavailable} ratio="4:3" ref={camera} style={StyleSheet.absoluteFill} />
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <View style={[styles.shade, { height: bandHeight }]} />
            <View style={[styles.frameRow, { height: frameHeight }]}>
              <View style={[styles.shade, { width: sideWidth }]} />
              <View style={styles.frame}>
                <View style={[styles.corner, styles.topLeft]} />
                <View style={[styles.corner, styles.topRight]} />
                <View style={[styles.corner, styles.bottomLeft]} />
                <View style={[styles.corner, styles.bottomRight]} />
                {reduceMotion ? null : <Animated.View style={[styles.sweep, { transform: [{
                  translateY: sweep.interpolate({ inputRange: [0, 1], outputRange: [spacing.md, Math.max(spacing.md, frameHeight - spacing.md)] }) }] }]} />}
              </View>
              <View style={[styles.shade, { width: sideWidth }]} />
            </View>
            <View style={[styles.shade, { height: bandHeight }]} />
          </View>
        </View> : null}
    </View>

    <View style={[styles.controls, landscape ? styles.side : null]}>
      {photo ? <>
        <Button icon="checkmark" label={ui(lang, 'Sí, revisar')} onPress={() => onPhoto(photo.base64)} />
        <Button icon="camera-outline" label={ui(lang, 'Otra foto')} onPress={retake} variant="tonal" />
      </> : <Pressable accessibilityLabel={ui(lang, 'Tomar la foto')} accessibilityRole="button"
        accessibilityState={{ busy, disabled: !ready || busy }} disabled={!ready || busy} onPress={() => void shoot()}
        style={({ pressed }) => [styles.shutter, !ready || pressed ? styles.shutterDim : null]}>
        {busy ? <ActivityIndicator color={colors.action[600]} size="large" /> : <Ionicons color={colors.action[600]} name="scan" size={34} />}
      </Pressable>}
    </View>
  </View>;
}

const CORNER = 34;
const styles = StyleSheet.create({
  page: { backgroundColor: colors.ink.primary, flex: 1 },
  row: { flexDirection: 'row' },
  guide: { gap: spacing.sm, padding: spacing.md },
  side: { justifyContent: 'center', width: 208 },
  bar: { flexDirection: 'row', justifyContent: 'space-between' },
  // Two lines of room, so the frame never moves when the tip changes.
  tip: { justifyContent: 'center', minHeight: 60 },
  stage: { alignItems: 'center', flex: 1, justifyContent: 'center' },
  check: { alignSelf: 'stretch', flex: 1, margin: spacing.md },
  frameRow: { flexDirection: 'row' },
  frame: { flex: 1, overflow: 'hidden' },
  shade: { backgroundColor: colors.surface.scrim },
  corner: { borderColor: colors.ink.inverse, height: CORNER, position: 'absolute', width: CORNER },
  topLeft: { borderLeftWidth: 4, borderTopLeftRadius: radii.sm, borderTopWidth: 4, left: 0, top: 0 },
  topRight: { borderRightWidth: 4, borderTopRightRadius: radii.sm, borderTopWidth: 4, right: 0, top: 0 },
  bottomLeft: { borderBottomLeftRadius: radii.sm, borderBottomWidth: 4, borderLeftWidth: 4, bottom: 0, left: 0 },
  bottomRight: { borderBottomRightRadius: radii.sm, borderBottomWidth: 4, borderRightWidth: 4, bottom: 0, right: 0 },
  sweep: { backgroundColor: colors.teal[100], borderRadius: radii.pill, height: 3, left: spacing.md, opacity: .85, position: 'absolute', right: spacing.md, top: 0 },
  controls: { alignItems: 'stretch', gap: spacing.sm, justifyContent: 'center', minHeight: 124, padding: spacing.md },
  shutter: { alignItems: 'center', alignSelf: 'center', backgroundColor: colors.surface.card, borderColor: colors.action[500], borderRadius: radii.pill, borderWidth: 5, height: 84, justifyContent: 'center', width: 84 },
  shutterDim: { opacity: .6 },
});
