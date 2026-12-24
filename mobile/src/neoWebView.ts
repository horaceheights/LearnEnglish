import { PermissionsAndroid, Platform, TurboModuleRegistry } from 'react-native';

// react-native-webview is a native module added for the in-app Neo screen
// (user decision 2026-12-04). Builds made before it do not carry it, and an OTA
// update must never crash those builds: the module is looked up optionally and
// Neo opens in the browser tab without it.
export function neoWebViewInstalled() {
  try { return Boolean(TurboModuleRegistry.get('RNCWebViewModule')); } catch { return false; }
}
/** Android asks for the microphone before the page does; iOS asks from the page itself. */
export async function neoMicrophoneAllowed() {
  if (Platform.OS !== 'android') return true;
  try {
    const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
    return result === PermissionsAndroid.RESULTS.GRANTED;
  } catch { return false; }
}
/** The page may only stay on the server that issued its ticket. */
export const neoSameOrigin = (url: string, base: string) => url === 'about:blank' || url === base || url.startsWith(base.replace(/\/+$/, '') + '/');
