import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

// expo-image-picker and expo-image-manipulator are native modules added for the
// dictation (2026-12-03). Builds made before them do not carry them and an OTA
// update must never crash those builds, so both are looked up optionally and the
// dictation is simply not offered without them.
const pickerInstalled = Boolean(requireOptionalNativeModule('ExponentImagePicker'));
const manipulatorInstalled = Boolean(requireOptionalNativeModule('ExpoImageManipulator'));
// expo-camera draws the guided camera inside the app (2026-12-24). Builds made before
// it keep the phone's own camera app through expo-image-picker.
const guidedInstalled = Boolean(requireOptionalNativeModule('ExpoCamera'));

// The photo only has to show a line of handwriting: small enough for a quick upload.
const LONGEST_SIDE = 1280;
const JPEG_QUALITY = 0.6;

// The camera is optional Android hardware (2026-12-07): Play installs the app on
// tablets, Chromebooks, car units and TVs without one. TVs, cars and watches are
// known up front; any other device without a camera app is found at the first photo
// and remembered here, so it never offers the dictation again.
const NO_CAMERA_KEY = 'neoglot-dictation-no-camera';
const NO_CAMERA_UI_MODES = new Set(['tv', 'car', 'watch']);
let cameraMissing = NO_CAMERA_UI_MODES.has(String((Platform.constants as { uiMode?: string } | undefined)?.uiMode || ''));
if (Platform.OS !== 'web' && !cameraMissing) {
  void AsyncStorage.getItem(NO_CAMERA_KEY).then(value => { if (value === 'true') cameraMissing = true; }).catch(() => undefined);
}

function markCameraMissing() {
  cameraMissing = true;
  void AsyncStorage.setItem(NO_CAMERA_KEY, 'true').catch(() => undefined);
}

/** expo-image-picker rejects with this when nothing on the device can take a photo. */
export function isMissingCameraError(error: unknown) {
  const { code, message } = (error || {}) as { code?: unknown; message?: unknown };
  return /MISSING_ACTIVITY/i.test(String(code || '')) || /resolve activity/i.test(String(message || ''));
}

export function dictationCameraAvailable() {
  return Platform.OS === 'web' || (pickerInstalled && manipulatorInstalled && !cameraMissing);
}

export type DictationPhoto = { base64: string } | { cancelled: true } | { denied: true } | { noCamera: true };

/** Asks for the camera the first time, takes one photo and returns it as a small JPEG. */
export async function takeDictationPhoto(): Promise<DictationPhoto> {
  if (!dictationCameraAvailable()) return { denied: true };
  const ImagePicker = require('expo-image-picker') as typeof import('expo-image-picker');
  if (Platform.OS !== 'web') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return { denied: true };
  }
  let photo: Awaited<ReturnType<typeof ImagePicker.launchCameraAsync>>;
  try {
    photo = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1, allowsEditing: false, exif: false });
  } catch (error) {
    if (!isMissingCameraError(error)) throw error;
    markCameraMissing();
    return { noCamera: true };
  }
  const asset = photo.canceled ? null : photo.assets?.[0];
  if (!asset?.uri) return { cancelled: true };
  const Manipulator = require('expo-image-manipulator') as typeof import('expo-image-manipulator');
  const landscape = (asset.width || 0) > (asset.height || 0);
  const resize = landscape ? { width: Math.min(LONGEST_SIDE, asset.width || LONGEST_SIDE) }
    : { height: Math.min(LONGEST_SIDE, asset.height || LONGEST_SIDE) };
  const small = await Manipulator.manipulateAsync(asset.uri, [{ resize }],
    { base64: true, compress: JPEG_QUALITY, format: Manipulator.SaveFormat.JPEG });
  return small.base64 ? { base64: small.base64 } : { cancelled: true };
}

export function guidedCameraAvailable() {
  return Platform.OS !== 'web' && guidedInstalled && manipulatorInstalled;
}

/** Loaded only once a build is known to carry it; call it behind guidedCameraAvailable(). */
export function guidedCamera() {
  return require('expo-camera') as typeof import('expo-camera');
}

export async function allowGuidedCamera() {
  return (await guidedCamera().Camera.requestCameraPermissionsAsync()).granted;
}

export type DictationFrame = { width: number; height: number };
export type FramedPhoto = { base64: string; uri: string };

/** The part of the preview the learner fills, taller the more lines they wrote. Always centred. */
export function dictationFrame(lineCount: number, landscape: boolean): DictationFrame {
  return landscape ? { width: .9, height: Math.min(.88, .3 + .12 * lineCount) }
    : { width: .92, height: Math.min(.8, .22 + .115 * lineCount) };
}

// Letters that touch the frame are kept.
const FRAME_MARGIN = .03;

/**
 * Where the on-screen frame falls in the photo. `shape` is the preview's width divided by
 * its height. A phone held flat over paper may save the photo a quarter turn from the
 * screen; the frame is centred, so swapping its sides still cuts the same paper.
 */
export function frameCrop(photo: { width: number; height: number }, shape: number, frame: DictationFrame) {
  const turned = (photo.width > photo.height) !== (shape > 1);
  const boxShape = turned ? 1 / shape : shape;
  const wide = Math.min(1, (turned ? frame.height : frame.width) + FRAME_MARGIN * 2);
  const tall = Math.min(1, (turned ? frame.width : frame.height) + FRAME_MARGIN * 2);
  // The preview shows the middle of the photo when their shapes differ.
  const seenWidth = Math.min(photo.width, photo.height * boxShape);
  const seenHeight = Math.min(photo.height, photo.width / boxShape);
  const width = Math.floor(seenWidth * wide);
  const height = Math.floor(seenHeight * tall);
  return { originX: Math.floor((photo.width - width) / 2), originY: Math.floor((photo.height - height) / 2), width, height };
}

/** Keeps only what was inside the frame, as a small JPEG. */
export async function cropToFrame(photo: { uri: string; width: number; height: number }, shape: number,
  frame: DictationFrame): Promise<FramedPhoto> {
  const Manipulator = require('expo-image-manipulator') as typeof import('expo-image-manipulator');
  const crop = frameCrop(photo, shape, frame);
  const resize = crop.width > crop.height ? { width: Math.min(LONGEST_SIDE, crop.width) } : { height: Math.min(LONGEST_SIDE, crop.height) };
  const small = await Manipulator.manipulateAsync(photo.uri, [{ crop }, { resize }],
    { base64: true, compress: JPEG_QUALITY, format: Manipulator.SaveFormat.JPEG });
  if (!small.base64) throw new Error('No photo');
  return { base64: small.base64, uri: small.uri };
}
