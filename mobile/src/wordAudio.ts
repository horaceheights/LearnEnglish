import { Asset } from 'expo-asset';
import type { AudioSource } from 'expo-audio';
import { Directory, File, FileMode, Paths } from 'expo-file-system';

import { keepBundledSounds } from './bundledSounds';
import index from './generated/word-audio-packs.json';
import { WORD_AUDIO_PACKS } from './wordAudioPacks';

type Clip = { file: string; pack: string; offset: number; size: number; md5: string };
/** One recording per English word, always the same voice (user decision 2026-12-29). */
const clips: Readonly<Record<string, Clip>> = index.words;
const cacheDirectory = new Directory(Paths.cache, 'spanglish-word-audio-v1');

export const hasWordAudio = (word: string) => Object.prototype.hasOwnProperty.call(clips, word);

/** Copies one word out of its installed pack. Works offline, and again after Android empties the cache. */
export async function wordAudioSource(word: string): Promise<AudioSource> {
  if (!hasWordAudio(word)) throw new Error('This word has no recording.');
  const clip = clips[word];
  const ready = new File(cacheDirectory, `${clip.md5}.mp3`);
  if (ready.exists && ready.size === clip.size && ready.md5 === clip.md5) return { uri: ready.uri };
  await keepBundledSounds();
  const pack = Asset.fromModule(WORD_AUDIO_PACKS[clip.pack]);
  // Expo remembers a finished copy even after Android deletes its file.
  if (pack.localUri && !new File(pack.localUri).exists) pack.downloaded = false;
  await pack.downloadAsync();
  if (!pack.localUri) throw new Error('The word recordings are not on this device.');
  cacheDirectory.create({ idempotent: true, intermediates: true });
  const partial = new File(cacheDirectory, `${clip.md5}.partial`);
  const handle = new File(pack.localUri).open(FileMode.ReadOnly);
  try {
    handle.offset = clip.offset;
    partial.write(handle.readBytes(clip.size));
    if (partial.md5 !== clip.md5) throw new Error('The word recording could not be verified.');
    partial.moveSync(ready, { overwrite: true });
  } finally {
    handle.close();
    const leftover = new File(cacheDirectory, `${clip.md5}.partial`);
    if (leftover.exists) leftover.delete();
  }
  return { uri: new File(cacheDirectory, `${clip.md5}.mp3`).uri };
}
