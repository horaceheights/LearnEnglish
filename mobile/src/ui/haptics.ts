import { requireOptionalNativeModule } from 'expo';

// expo-haptics is a native module. Builds made before it was added do not carry
// it, and an update must never crash them, so it is looked up optionally and a
// missing module simply means no tap is felt.
const hapticsInstalled = Boolean(requireOptionalNativeModule('ExpoHaptics'));

export function tapHaptic() {
  if (!hapticsInstalled) return;
  const Haptics = require('expo-haptics') as typeof import('expo-haptics');
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
}
