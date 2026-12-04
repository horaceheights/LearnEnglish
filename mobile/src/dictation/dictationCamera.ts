import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

// expo-image-picker and expo-image-manipulator are native modules added for the
// dictation (2026-12-03). Builds made before them do not carry them and an OTA
// update must never crash those builds, so both are looked up optionally and the
// dictation is simply not offered without them.
const pickerInstalled = Boolean(requireOptionalNativeModule('ExponentImagePicker'));
const manipulatorInstalled = Boolean(requireOptionalNativeModule('ExpoImageManipulator'));

// The photo only has to show a line of handwriting: small enough for a quick upload.
const LONGEST_SIDE = 1280;
const JPEG_QUALITY = 0.6;

export function dictationCameraAvailable() {
  return Platform.OS === 'web' || (pickerInstalled && manipulatorInstalled);
}

export type DictationPhoto = { base64: string } | { cancelled: true } | { denied: true };

/** Asks for the camera the first time, takes one photo and returns it as a small JPEG. */
export async function takeDictationPhoto(): Promise<DictationPhoto> {
  if (!dictationCameraAvailable()) return { denied: true };
  const ImagePicker = require('expo-image-picker') as typeof import('expo-image-picker');
  if (Platform.OS !== 'web') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return { denied: true };
  }
  const photo = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1, allowsEditing: false, exif: false });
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
