import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';

import { excludeStoreFromBackup } from './courseContent';
import { addDiagnosticBreadcrumb } from './diagnostics';
import { WORD_AUDIO_PACKS } from './wordAudioPacks';

// The recorded words, and every short sound the app plays from assets/sfx. bundled-sounds.test.cjs fails when one is missing.
const BUNDLED_SOUNDS: number[] = [
  require('../assets/sfx/chapter-arrival-v2.mp3'),
  require('../assets/sfx/mission-finale-v2.mp3'),
  require('../assets/sfx/mission-start-v2.mp3'),
  require('../assets/sfx/person-found-v2.mp3'),
  require('../assets/sfx/rule-buzz-v1.mp3'),
  require('../assets/sfx/speaking-turn-v3.mp3'),
  require('../assets/sfx/try-again-v3.mp3'),
  require('../assets/sfx/voice-confirm-v2.mp3'),
  ...Object.values(WORD_AUDIO_PACKS),
];
const SOUND_STORE = new Directory(Paths.document, 'spanglish-content-v1', 'bundled-sounds');
let preparation: Promise<void> | null = null;

async function keepSound(module: number): Promise<string | null> {
  const asset = Asset.fromModule(module);
  if (!asset.hash) return null;
  const name = `${asset.hash}.${asset.type}`;
  const kept = new File(SOUND_STORE, name);
  if (!asset.downloaded && kept.exists && kept.md5 === asset.hash) {
    asset.localUri = kept.uri;
    asset.downloaded = true;
    return name;
  }
  await asset.downloadAsync();
  // Sounds installed by an update are already permanent; only cache copies move.
  if (!asset.localUri?.includes('/ExponentAsset-')) return null;
  const cached = new File(asset.localUri);
  if (cached.md5 !== asset.hash) throw new Error('failed verification');
  SOUND_STORE.create({ idempotent: true, intermediates: true });
  excludeStoreFromBackup();
  cached.moveSync(kept, { overwrite: true });
  // expo-audio reads this shared Asset, so every player now opens the permanent file.
  asset.localUri = new File(SOUND_STORE, name).uri;
  return name;
}

/**
 * Moves the right/wrong and other short sounds out of the Android cache, which a
 * device short of space empties while the app is open: Expo still believed the
 * files were there and the sounds went silent (2026-12-24).
 */
export function keepBundledSounds(): Promise<void> {
  preparation ??= (async () => {
    const current = new Set<string>();
    let failed = false;
    for (const module of BUNDLED_SOUNDS) {
      for (let attempt = 1; attempt <= 3; attempt += 1) {
        try {
          const name = await keepSound(module);
          if (name) current.add(name);
          break;
        } catch (error) {
          // Android may delete the copy before it is moved. Expo remembers a finished
          // copy even after its file is gone, so let the next try, or the lesson, copy again.
          const asset = Asset.fromModule(module);
          if (asset.localUri?.includes('/ExponentAsset-') && !new File(asset.localUri).exists) asset.downloaded = false;
          if (attempt < 3) continue;
          failed = true;
          addDiagnosticBreadcrumb('bundled_sound_keep_failed', { reason: error instanceof Error ? error.message : 'unknown' });
        }
      }
    }
    if (failed) { preparation = null; return; }
    try {
      if (!SOUND_STORE.exists) return;
      // Sounds of older versions.
      for (const entry of SOUND_STORE.list()) if (!current.has(entry.name)) entry.delete();
    } catch (error) {
      addDiagnosticBreadcrumb('bundled_sound_prune_failed', { reason: error instanceof Error ? error.message : 'unknown' });
    }
  })();
  return preparation;
}
