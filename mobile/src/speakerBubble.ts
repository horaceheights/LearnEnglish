import photoSpeakers from './photoSpeakers.json';
import type { CourseAudioTurn, LessonCard } from './types';

/**
 * The speaker bubble marks the pictured cast member who is talking, so a line said by someone in
 * the photo is told apart from narration and a first-person line (*This is my older brother.*)
 * points at its speaker (user decisions, 2026-11-12 and 2026-11-28). It also marks a person who is
 * alone in the photo, and it never covers a head: it sits above the head when there is room,
 * otherwise beside it. The photo must still read on its own; the bubble is an app layer, never part
 * of the picture. Web and mobile share these rules.
 */
/** Left, top, right, bottom. The registry is JSON, so a box is typed as the numbers it holds. */
export type HeadBox = number[];
/**
 * `x`, `y` is the crown the bubble points at; `head` is the measured box around the whole head and
 * hair (left, top, right, bottom), which the bubble stays out of, as it stays out of the `avoid`
 * boxes around the other heads in the photo. All are 0..1 of the 3:2 photo.
 */
export type SpeakerAnchor = { x: number; y: number; head?: HeadBox; avoid?: HeadBox[] };
export type PhotoSpeakerRecord = {
  sha256: string;
  people: number;
  owner: string | null;
  anchors: Record<string, SpeakerAnchor>;
  observed: string;
};
export type PhotoSpeakerRegistry = { version: number; description: string; photos: Record<string, PhotoSpeakerRecord> };
/** `side` is where the bubble sits relative to the head; its pointer faces the head. */
export type BubbleLayout = { left: number; top: number; size: number; pointer: number; side: 'above' | 'left' | 'right' | 'below'; tailX: number };

/** Lines in these voices are said by a pictured cast member; narration never gets a bubble. */
export const CAST_SPEAKERS = ['ana', 'luis', 'sofia', 'diego'] as const;
/** The complete runtime photo is 3:2, and every lesson frame shows it with a centred cover crop. */
export const PHOTO_ASPECT = 3 / 2;

/** A four-picture card shows each photo in a centred 4:5 cell: the middle 53% of its width. */
const GRID_CROP = [0.2333, 0.7667];

const REGISTRY = photoSpeakers as PhotoSpeakerRegistry;

type SpeakerCard = Pick<LessonCard, 'stage' | 'interaction_type' | 'audio_speaker' | 'answer_audio_speaker'
  | 'audio_turns' | 'answer_audio_turns' | 'mission_game'> & { options?: Array<{ image_url?: string | null }> | null };

export function isCastSpeaker(role: string | null | undefined): boolean {
  return Boolean(role && (CAST_SPEAKERS as readonly string[]).includes(role));
}

function isMission(card: SpeakerCard) {
  return Boolean(card.mission_game) || (card.interaction_type ?? '').startsWith('mission-');
}

/** Whether any line on the card is said by a pictured cast member. */
export function cardHasCastLine(card: SpeakerCard | null | undefined): boolean {
  if (!card || isMission(card)) return false;
  return [card.audio_speaker, card.answer_audio_speaker,
    ...(card.audio_turns ?? []).map(turn => turn.speaker_role),
    ...(card.answer_audio_turns ?? []).map(turn => turn.speaker_role)].some(isCastSpeaker);
}

/**
 * Who says the line a card's own photo shows right now: the turn that is playing, otherwise the
 * card's single line. Missions keep their own markers.
 */
export function lineSpeaker(card: SpeakerCard | null | undefined, activeTurn?: Pick<CourseAudioTurn, 'speaker_role'> | null) {
  if (!card || isMission(card)) return null;
  if (activeTurn) return activeTurn.speaker_role || null;
  return card.audio_speaker || card.answer_audio_speaker || null;
}

function castSpeakers(card: SpeakerCard) {
  return [card.audio_speaker, card.answer_audio_speaker,
    ...(card.audio_turns ?? []).map(turn => turn.speaker_role),
    ...(card.answer_audio_turns ?? []).map(turn => turn.speaker_role)].filter(isCastSpeaker);
}

/**
 * On a picture choice each photo marks its own speaker, the cast member whose line it was made for.
 * Marking only the voice that plays would single out the answer (only Diego's photo would carry a
 * bubble for *I have one brother.*). A photo of one person marks that person only when someone who
 * talks on the card is pictured in one of its photos: when Ana asks *Where does Luis go?* over
 * photos of Luis alone, nobody in them is talking. On a four-picture card they mark nobody either
 * when a cell crops one of those people's heads away (Luis at the edge of his sofa), because one
 * photo without a bubble among three with one would stand out.
 */
export function optionSpeaker(card: SpeakerCard | null | undefined, imageUrl: string | null | undefined) {
  if (!imageUrl || !card || !cardHasCastLine(card)) return null;
  const photo = REGISTRY.photos[imageUrl];
  if (!photo?.owner) return null;
  if (photo.people >= 2) return photo.owner;
  const speakers = castSpeakers(card);
  const photos = (card.options ?? []).map(option => (option.image_url ? REGISTRY.photos[option.image_url] : undefined))
    .filter((option): option is PhotoSpeakerRecord => Boolean(option?.owner));
  if (!photos.some(option => speakers.includes(option.owner as string))) return null;
  const grid = (card.options ?? []).filter(option => option.image_url).length === 4;
  const cropped = grid && photos.some(option => {
    const crown = option.people === 1 ? option.anchors[option.owner as string] : null;
    return Boolean(crown && !(crown.x > GRID_CROP[0] && crown.x < GRID_CROP[1]));
  });
  return cropped ? null : photo.owner;
}

/** The reviewed crown and head of `role` in the photo, or null when `role` is not pictured in it. */
export function speakerAnchor(imageUrl: string | null | undefined, role: string | null | undefined): SpeakerAnchor | null {
  if (!imageUrl || !isCastSpeaker(role)) return null;
  return REGISTRY.photos[imageUrl]?.anchors[role as string] ?? null;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const EDGE = 2;
const MIN_SIZE = 16;

/**
 * Places the bubble in a frame that shows the 3:2 photo with a centred cover crop. It never covers
 * a head: it sits above the crown with its pointer down when the frame has room there, otherwise
 * beside the head (on the side nearer the frame edge first) with its pointer toward the head, and
 * it shrinks before it would touch another person's head. When people stand too close for either
 * (Ana between her sisters), it sits under the speaker's chin with its pointer up. Returns null
 * when the crown is cropped away (the centred 4:5 grid cell keeps only the middle 53% of the
 * photo's width) or when no place is free.
 */
export function bubbleLayout(anchor: SpeakerAnchor | null | undefined, frameWidth: number, frameHeight: number): BubbleLayout | null {
  if (!anchor || !(frameWidth > 0) || !(frameHeight > 0)) return null;
  const photoHeight = Math.max(frameWidth / PHOTO_ASPECT, frameHeight);
  const photoWidth = photoHeight * PHOTO_ASPECT;
  const offsetX = (frameWidth - photoWidth) / 2;
  const offsetY = (frameHeight - photoHeight) / 2;
  const x = offsetX + anchor.x * photoWidth;
  const y = offsetY + anchor.y * photoHeight;
  // A crown at the very top of the photo may sit a rounding error outside the frame.
  if (x < 0 || x > frameWidth || y < -1 || y > frameHeight) return null;
  const inFrame = (box: HeadBox) => [offsetX + box[0] * photoWidth, offsetY + box[1] * photoHeight,
    offsetX + box[2] * photoWidth, offsetY + box[3] * photoHeight];
  // A photo registered before heads were measured gets a typical head under its crown.
  const [headLeft, measuredTop, headRight, headBottom] = inFrame(anchor.head ?? [anchor.x - 0.07, anchor.y, anchor.x + 0.07, anchor.y + 0.24]);
  const headTop = Math.min(y, measuredTop);
  const others = (anchor.avoid ?? []).map(inFrame);
  const gap = Math.max(2, photoHeight * 0.012);
  const beside: Array<BubbleLayout['side']> = x >= frameWidth / 2 ? ['above', 'right', 'left'] : ['above', 'left', 'right'];
  const fullSize = Math.round(clamp(frameWidth * 0.1, 20, 32));
  for (const sides of [beside, ['below'] as Array<BubbleLayout['side']>]) for (let size = fullSize; size >= MIN_SIZE; size -= 2) {
    const pointer = Math.round(size * 0.24);
    for (const side of sides) {
      const vertical = side === 'above' || side === 'below';
      const left = vertical ? clamp((side === 'above' ? x : (headLeft + headRight) / 2) - size / 2, EDGE, Math.max(EDGE, frameWidth - size - EDGE))
        : side === 'right' ? headRight + gap + pointer : headLeft - gap - pointer - size;
      const top = side === 'above' ? headTop - gap - pointer - size : side === 'below' ? headBottom + gap + pointer
        : clamp(headTop + Math.min(size * 0.5, (headBottom - headTop) * 0.25) - size / 2, EDGE, Math.max(EDGE, frameHeight - size - EDGE));
      if (left < EDGE || left + size > frameWidth - EDGE || top < EDGE || top + size > frameHeight - EDGE) continue;
      if (others.some(box => left < box[2] && left + size > box[0] && top < box[3] && top + size > box[1])) continue;
      return { left, top, size, pointer, side, tailX: side === 'above' ? clamp(x - left, size * 0.3, size * 0.7) : size / 2 };
    }
  }
  return null;
}
