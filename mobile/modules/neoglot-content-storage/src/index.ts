import { requireOptionalNativeModule } from 'expo-modules-core';

type NativeContentStorage = { excludeFromBackup: (uri: string) => boolean };

// iOS only. Android keeps app files out of Auto Backup through the backup rules
// that expo-secure-store installs (they back up shared preferences only).
// Builds without this module (before multilingual phase 4 step 5) skip it.
const nativeModule = requireOptionalNativeModule<NativeContentStorage>('NeoglotContentStorage');

export const contentBackupExclusionAvailable = Boolean(nativeModule);

/** Marks a folder (created if missing) as excluded from iCloud/device backup. */
export function excludeFromBackup(uri: string): boolean {
  if (!nativeModule) return false;
  return nativeModule.excludeFromBackup(uri);
}
