import { Asset } from 'expo-asset';
import type { AudioSource } from 'expo-audio';
import { Directory, File, FileMode, Paths } from 'expo-file-system';

import { keepBundledSounds } from './bundledSounds';
import { storedItemUri } from './courseContent';
import index from './generated/word-audio-packs.json';
import type { TargetLanguage } from './uiText';
import { WORD_AUDIO_PACKS } from './wordAudioPacks';
import { wordItem, type WordPackIndex } from './contentPlan';

type Clip = { file: string; pack: string; offset: number; size: number; md5: string };
/** One recording per word and language, always the same voice (user decisions 2026-12-29 and 2026-12-31). */
const clips: Readonly<Record<string, Readonly<Record<string, Clip>>>> = index.words;
const packs: WordPackIndex = index.packs;
const cacheDirectory = new Directory(Paths.cache, 'spanglish-word-audio-v1');

export const hasWordAudio = (language: TargetLanguage, word: string) => Object.prototype.hasOwnProperty.call(clips[language] ?? {}, word);

/** False while the language is still waiting for its download; Unit 1 and English ship inside the app. */
export function wordAudioReady(language: TargetLanguage, word: string): boolean {
  if (!hasWordAudio(language, word)) return false;
  const { pack } = clips[language][word];
  return packs[pack].bundled || Boolean(storedItemUri(wordItem(packs, pack)));
}

async function packUri(key: string): Promise<string> {
  if (!packs[key].bundled) {
    const uri = storedItemUri(wordItem(packs, key));
    if (!uri) throw new Error('The word recordings are not downloaded yet.');
    return uri;
  }
  await keepBundledSounds();
  const pack = Asset.fromModule(WORD_AUDIO_PACKS[key]);
  // Expo remembers a finished copy even after Android deletes its file.
  if (pack.localUri && !new File(pack.localUri).exists) pack.downloaded = false;
  await pack.downloadAsync();
  if (!pack.localUri) throw new Error('The word recordings are not on this device.');
  return pack.localUri;
}

/** Copies one word out of its installed pack. Works offline, and again after Android empties the cache. */
export async function wordAudioSource(language: TargetLanguage, word: string): Promise<AudioSource> {
  if (!hasWordAudio(language, word)) throw new Error('This word has no recording.');
  const clip = clips[language][word];
  const ready = new File(cacheDirectory, `${clip.md5}.mp3`);
  if (ready.exists && ready.size === clip.size && ready.md5 === clip.md5) return { uri: ready.uri };
  const pack = await packUri(clip.pack);
  cacheDirectory.create({ idempotent: true, intermediates: true });
  const partial = new File(cacheDirectory, `${clip.md5}.partial`);
  const handle = new File(pack).open(FileMode.ReadOnly);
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
