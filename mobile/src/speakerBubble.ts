import photoSpeakers from './photoSpeakers.json';
import photoTalkers from './photoTalkers.json';
import type { CourseAudioTurn, LessonCard } from './types';

/**
 * The speaker bubble marks the pictured person who is talking, so a line said by someone in
 * the photo is told apart from narration and a first-person line (*This is my older brother.*)
 * points at its speaker (user decisions, 2026-11-12 and 2026-11-28). It also marks a person who is
 * alone in the photo, and it never covers a head: it sits beside the talker's head, over the
 * emptier side of the photo (user decision, 2026-12-21). The photo must still read on its own; the
 * bubble is an app layer, never part of the picture. Web and mobile share these rules.
 */
/** Left, top, right, bottom. The registry is JSON, so a box is typed as the numbers it holds. */
export type HeadBox = number[];
/**
 * `x`, `y` is the crown the bubble points at; `head` is the measured box around the whole head and
 * hair (left, top, right, bottom), which the bubble stays out of, as it stays out of the `avoid`
 * boxes around the other heads in the photo. `side` is the reviewed empty side of the head (above it
 * only when both sides hold something the card is about) and `cy` the height of the bubble's centre
 * beside it. All are 0..1 of the 3:2 photo.
 */
export type SpeakerAnchor = { x: number; y: number; head?: HeadBox; avoid?: HeadBox[]; side?: 'left' | 'right' | 'above'; cy?: number };
export type PhotoSpeakerRecord = {
  sha256: string;
  people: number;
  owner: string | null;
  anchors: Record<string, SpeakerAnchor>;
  observed: string;
};
export type PhotoSpeakerRegistry = { version: number; description: string; photos: Record<string, PhotoSpeakerRecord> };
/**
 * `side` is where the bubble sits relative to the head; its tail faces the head. `size` is the
 * width of the bubble's body, `height` its height, and `pointer` how far the tail reaches out of it.
 */
export type BubbleLayout = { left: number; top: number; size: number; height: number; pointer: number; side: 'above' | 'left' | 'right' | 'below'; tailX: number };

/** The named cast. */
export const CAST_SPEAKERS = ['ana', 'luis', 'sofia', 'diego'] as const;
/**
 * Every role a person in a photo can talk in: the named cast, and the unnamed man, woman or child who
 * says a line (user decision, 2026-12-21). A line in one of these roles gets a bubble only when the
 * registry holds that person's anchor in the photo, so *The grandfather is happy.* over the
 * grandfather marks nobody. A narrator voice (`teacher`, `co-teacher`) gets one only for a line that
 * photoTalkers.json lists as said by someone in that photo.
 */
export const PICTURED_SPEAKERS = [...CAST_SPEAKERS, 'male-character', 'female-character'] as const;
/** The complete runtime photo is 3:2, and every lesson frame shows it with a centred cover crop. */
export const PHOTO_ASPECT = 3 / 2;

/** A four-picture card shows each photo in a centred 4:5 cell: the middle 53% of its width. */
const GRID_CROP = [0.2333, 0.7667];

const REGISTRY = photoSpeakers as PhotoSpeakerRegistry;
/** Photo, then the person talking in it, then their exact lines in every course. */
const TALKERS = (photoTalkers as { photos: Record<string, Record<string, string[]>> }).photos;

type SpeakerCard = Pick<LessonCard, 'stage' | 'interaction_type' | 'audio_speaker' | 'answer_audio_speaker'
  | 'audio_turns' | 'answer_audio_turns' | 'mission_game'>
  & Partial<Pick<LessonCard, 'prompt_image_url' | 'audio_text' | 'answer_audio_text' | 'correct_option_id'>>
  & { options?: Array<{ id?: string; image_url?: string | null }> | null };
type SpokenTurn = Pick<CourseAudioTurn, 'speaker_role'> & Partial<Pick<CourseAudioTurn, 'text' | 'image_url'>>;

export function isPicturedSpeaker(role: string | null | undefined): boolean {
  return Boolean(role && (PICTURED_SPEAKERS as readonly string[]).includes(role));
}

function isMission(card: SpeakerCard) {
  return Boolean(card.mission_game) || (card.interaction_type ?? '').startsWith('mission-');
}

const WOMEN: readonly string[] = ['ana', 'sofia', 'female-character'];

/**
 * A teacher records as a woman and a co-teacher as a man, in every course (`de-teacher`,
 * `fr-co-teacher`). A line with no authored speaker plays the teacher's voice too.
 */
function voiceFits(voice: string, person: string) {
  if (/(^|-)co-teacher$/.test(voice)) return !WOMEN.includes(person);
  return /(^|-)teacher$|^(question|answer)$/.test(voice) ? WOMEN.includes(person) : true;
}

/**
 * The person in the photo who says a line, or the recorded voice itself when nobody pictured says it.
 * Most courses record every line with their two teachers, so the voice alone cannot tell Ana's *Ich
 * trinke Tee.* from narration: photoTalkers.json lists the lines people say in each photo. The bubble
 * still needs a voice that can be theirs; Luis's line read by a woman is narration (2026-12-21).
 */
export function picturedVoice(voice: string | null | undefined, text: string | null | undefined, imageUrls: Array<string | null | undefined>) {
  if (!text || isPicturedSpeaker(voice)) return voice || null;
  for (const url of imageUrls) {
    const person = Object.entries((url && TALKERS[url]) || {})
      .find(([role, lines]) => lines.includes(text) && voiceFits(voice || 'teacher', role));
    if (person) return person[0];
  }
  return voice || null;
}

function cardPhotos(card: SpeakerCard) {
  return [card.prompt_image_url, ...(card.options ?? []).map(option => option.image_url)];
}

/** Who says one turn of an exchange, over the turn's own photo or the card's. */
export function turnSpeaker(turn: SpokenTurn | null | undefined, photos: Array<string | null | undefined> = []) {
  return turn ? picturedVoice(turn.speaker_role, turn.text, turn.image_url ? [turn.image_url] : photos) : null;
}

/** Who says a clip that plays on the card, so the bubble moves only while its own person talks. */
export function clipSpeaker(card: SpeakerCard, voice: string | null | undefined, text: string) {
  return picturedVoice(voice, text, cardPhotos(card));
}

/** Everyone who says a line on the card: a person in its photos, or the voice that narrates it. */
function cardSpeakers(card: SpeakerCard) {
  const photos = cardPhotos(card);
  return [
    picturedVoice(card.audio_speaker, card.audio_text || card.answer_audio_text, photos),
    picturedVoice(card.answer_audio_speaker || card.audio_speaker, card.answer_audio_text, photos),
    ...[...(card.audio_turns ?? []), ...(card.answer_audio_turns ?? [])].map(turn => turnSpeaker(turn, photos)),
  ];
}

/** Whether any line on the card is said by a person in its photos. */
export function cardHasPicturedLine(card: SpeakerCard | null | undefined): boolean {
  if (!card || isMission(card)) return false;
  return cardSpeakers(card).some(isPicturedSpeaker);
}

/**
 * Who says the line a card's own photo shows right now: the turn that is playing, otherwise the
 * card's single line. A card that asks a question passes the bubble to whoever answers it once the
 * answer is chosen (`answered`), and a card with no spoken question belongs to its answer's speaker
 * from the start (2027-01-01). Missions keep their own markers.
 */
export function lineSpeaker(card: SpeakerCard | null | undefined, activeTurn?: SpokenTurn | null, answered = false) {
  if (!card || isMission(card)) return null;
  const photos = cardPhotos(card);
  if (activeTurn) return turnSpeaker(activeTurn, photos);
  // An answer with its own turns plays over their photos, and each turn names its speaker.
  if (card.answer_audio_text && !card.answer_audio_turns?.length && (answered || !card.audio_text)) {
    return picturedVoice(card.answer_audio_speaker || card.audio_speaker, card.answer_audio_text, photos);
  }
  return card.audio_text || card.audio_speaker
    ? picturedVoice(card.audio_speaker, card.audio_text || card.answer_audio_text, photos)
    : picturedVoice(card.answer_audio_speaker, card.answer_audio_text, photos);
}

/**
 * On a picture choice each photo marks its own speaker, the person whose line it was made for.
 * Marking only the voice that plays would single out the answer (only Diego's photo would carry a
 * bubble for *I have one brother.*). For the same reason a choice marks every photo or none: when
 * one of them has no speaker (a dog on its own, beside a photo of Ana cooking), or a cell of a
 * four-picture card crops a speaker's head away (Luis at the edge of his sofa), the photos that
 * could be marked would stand out. Photos of one person are marked only when someone who talks on
 * the card is pictured in one of the photos: when Ana asks *Where does Luis go?* over photos of
 * Luis alone, nobody in them is talking. Nor is anyone when the photo that answers the card does not
 * show a speaker (Sofia says *This is my friend Diego.* over a photo of Diego without her).
 */
export function optionSpeaker(card: SpeakerCard | null | undefined, imageUrl: string | null | undefined) {
  if (!imageUrl || !card || !cardHasPicturedLine(card)) return null;
  const photo = REGISTRY.photos[imageUrl];
  if (!photo?.owner) return null;
  const photos = (card.options ?? []).filter(option => option.image_url)
    .map(option => REGISTRY.photos[option.image_url as string] as PhotoSpeakerRecord | undefined);
  if (photos.some(option => !option?.owner)) return null;
  const speakers = cardSpeakers(card);
  const answer = (card.options ?? []).find(option => option.id && option.id === card.correct_option_id)?.image_url;
  const talking = answer ? speakers.filter(role => speakerAnchor(answer, role)) : [];
  if (answer && !talking.length) return null;
  // A couple's *We eat rice for lunch.* is read by either of them: the bubbles follow the voice.
  const voice = answer && !talking.includes(REGISTRY.photos[answer]?.owner ?? null) ? talking[0] : null;
  const talker = (option: PhotoSpeakerRecord) => (voice && option.anchors[voice] ? voice : option.owner as string);
  if ([photo, ...photos].some(option => option?.people === 1)
    && !photos.some(option => speakers.includes(option?.owner as string))) return null;
  const cropped = photos.length === 4 && photos.some(option => {
    const crown = option?.anchors[talker(option)];
    return !crown || !(crown.x > GRID_CROP[0] && crown.x < GRID_CROP[1]);
  });
  return cropped ? null : talker(photo);
}

/** The reviewed crown and head of `role` in the photo, or null when `role` is not pictured in it. */
export function speakerAnchor(imageUrl: string | null | undefined, role: string | null | undefined): SpeakerAnchor | null {
  if (!imageUrl || !isPicturedSpeaker(role)) return null;
  return REGISTRY.photos[imageUrl]?.anchors[role as string] ?? null;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const EDGE = 2;
const MIN_SIZE = 16;
/** In a narrow photo pair the bubble shrinks further, because under the chin it hid the bag (2026-12-29). */
const PAIR_MIN_SIZE = 12;
/** Below this the sound bars get hard to read, so another place is tried before shrinking further. */
const CLEAR_SIZE = 24;
const BODY_ASPECT = 0.79;

/**
 * Places the bubble in a frame that shows the 3:2 photo with a centred cover crop. It never covers
 * a head: it sits beside the talker's head on the reviewed empty side, with its tail toward the
 * head, or on the other side when the frame has no room there. Only then does it go above the
 * crown, and it shrinks before it would touch another person's head. When people stand too close
 * for any of these (Ana between her sisters), it sits under the speaker's chin with its tail up.
 * Returns null when the crown is cropped away (the centred 4:5 grid cell keeps only the middle 53%
 * of the photo's width) or when no place is free. `visible` is the part of the frame's width that
 * shows when the frame itself is cropped (a photo pair); the bubble stays inside it and never
 * goes under the chin, where it would hide the thing the line is about.
 */
export function bubbleLayout(anchor: SpeakerAnchor | null | undefined, frameWidth: number, frameHeight: number,
  visible: readonly [number, number] = [0, 1]): BubbleLayout | null {
  if (!anchor || !(frameWidth > 0) || !(frameHeight > 0)) return null;
  const photoHeight = Math.max(frameWidth / PHOTO_ASPECT, frameHeight);
  const photoWidth = photoHeight * PHOTO_ASPECT;
  const offsetX = (frameWidth - photoWidth) / 2;
  const offsetY = (frameHeight - photoHeight) / 2;
  const x = offsetX + anchor.x * photoWidth;
  const y = offsetY + anchor.y * photoHeight;
  // A crown at the very top of the photo may sit a rounding error outside the frame.
  const cropped = visible[0] > 0 || visible[1] < 1;
  const minX = visible[0] * frameWidth;
  const maxX = visible[1] * frameWidth;
  if (x < minX || x > maxX || y < -1 || y > frameHeight) return null;
  const inFrame = (box: HeadBox) => [offsetX + box[0] * photoWidth, offsetY + box[1] * photoHeight,
    offsetX + box[2] * photoWidth, offsetY + box[3] * photoHeight];
  // A photo registered before heads were measured gets a typical head under its crown.
  const [headLeft, measuredTop, headRight, headBottom] = inFrame(anchor.head ?? [anchor.x - 0.07, anchor.y, anchor.x + 0.07, anchor.y + 0.24]);
  const headTop = Math.min(y, measuredTop);
  const others = (anchor.avoid ?? []).map(inFrame);
  const gap = Math.max(2, photoHeight * 0.012);
  const near = anchor.side && anchor.side !== 'above' ? anchor.side : x >= frameWidth / 2 ? 'right' : 'left';
  const beside: Array<BubbleLayout['side']> = [near, near === 'right' ? 'left' : 'right'];
  const reviewed: Array<BubbleLayout['side']> = anchor.side ? [anchor.side] : [];
  const centre = anchor.cy === undefined ? headTop + (headBottom - headTop) * 0.25 : offsetY + anchor.cy * photoHeight;
  const fullSize = Math.round(clamp(frameWidth * 0.145, 28, 44));

  const place = (side: BubbleLayout['side'], size: number): BubbleLayout | null => {
    const height = Math.round(size * BODY_ASPECT);
    const pointer = Math.round(size * 0.2);
    const vertical = side === 'above' || side === 'below';
    const left = vertical ? clamp((side === 'above' ? x : (headLeft + headRight) / 2) - size / 2, minX + EDGE, Math.max(minX + EDGE, maxX - size - EDGE))
      : side === 'right' ? headRight + gap + pointer : headLeft - gap - pointer - size;
    const top = side === 'above' ? headTop - gap - pointer - height : side === 'below' ? headBottom + gap + pointer
      : clamp(centre - height / 2, EDGE, Math.max(EDGE, frameHeight - height - pointer - EDGE));
    if (left < minX + EDGE || left + size > maxX - EDGE || top < EDGE || top + height > frameHeight - EDGE) return null;
    // The tail of a bubble beside the head hangs under its body, so it is kept off other heads too.
    const bottom = top + height + (vertical ? 0 : pointer);
    if (others.some(box => left < box[2] && left + size > box[0] && top < box[3] && bottom > box[1])) return null;
    return { left, top, size, height, pointer, side, tailX: side === 'above' ? clamp(x - left, size * 0.3, size * 0.7) : size / 2 };
  };

  for (const [sides, from, to] of [[[...reviewed, ...beside], fullSize, CLEAR_SIZE], [['above'], fullSize, CLEAR_SIZE],
    [[...beside, 'above'], CLEAR_SIZE, cropped ? PAIR_MIN_SIZE : MIN_SIZE], [cropped ? [] : ['below'], fullSize, MIN_SIZE]] as Array<[Array<BubbleLayout['side']>, number, number]>) {
    for (const side of sides) for (let size = from; size >= to; size -= 2) {
      const layout = place(side, size);
      if (layout) return layout;
    }
  }
  return null;
}

/** The sound bars, as fractions of the bubble's width; `phase` is where each starts in the cycle. */
export const BUBBLE_BARS = [
  { x: 0.24, width: 0.08, height: 0.21, phase: 0 },
  { x: 0.37, width: 0.08, height: 0.38, phase: 0.3 },
  { x: 0.5, width: 0.08, height: 0.52, phase: 0.6 },
  { x: 0.63, width: 0.08, height: 0.38, phase: 0.9 },
  { x: 0.76, width: 0.08, height: 0.21, phase: 0.2 },
];

/**
 * The tail, from the centre of its base inside the body to its tip, in the body's own coordinates.
 * Beside a head it leaves the lower corner nearest the talker; above or below it goes straight.
 */
export function bubbleTail({ size, height, pointer, side, tailX }: BubbleLayout) {
  const base = side === 'above' ? { x: tailX, y: height * 0.7 } : side === 'below' ? { x: tailX, y: height * 0.3 }
    : { x: size * (side === 'right' ? 0.24 : 0.76), y: height * 0.72 };
  const tip = side === 'above' ? { x: tailX, y: height + pointer } : side === 'below' ? { x: tailX, y: -pointer }
    : { x: side === 'right' ? -pointer * 0.6 : size + pointer * 0.6, y: height + pointer * 0.7 };
  const length = Math.hypot(tip.x - base.x, tip.y - base.y);
  // Degrees clockwise from a tail that hangs straight down.
  const turn = Math.atan2(base.x - tip.x, tip.y - base.y) * 180 / Math.PI;
  return { base, tip, length, turn, width: size * 0.34 };
}
