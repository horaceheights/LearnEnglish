type PromptChoiceLayoutInput = {
  availableHeight: number;
  feedbackHeight: number;
  labels: Array<string | null | undefined>;
  textWidth: number;
  fontSize: number;
  fontScale: number;
  minimumFontSize: number;
  preferredRowHeight: number;
  /** Space kept for the photo above the answers; 0 when the card has none. */
  photoHeight?: number;
};

/** The smallest photo frame above written answers. */
export const PROMPT_PHOTO_MIN_HEIGHT = 140;
/** Title, instruction and test bar above a portrait lesson card. */
export const PORTRAIT_LESSON_CHROME = 366;

// Conservative word wrapping for reserving space, not a replacement for native
// Text auto-fit. Short sentences can occupy one line despite allowing two.
export function promptChoiceLineCount(text: string, width: number, fontSize: number) {
  let lines = 1;
  let used = 0;
  for (const word of text.trim().split(/\s+/)) {
    const wordWidth = [...word].reduce((sum, letter) =>
      sum + (/[MW@]/.test(letter) ? 1 : /[ilI.,!':;]/.test(letter) ? 0.35 : 0.65), 0) * fontSize;
    const nextWidth = wordWidth + (used ? fontSize * 0.35 : 0);
    if (used && used + nextWidth > width) { lines += 1; used = wordWidth; }
    else used += nextWidth;
  }
  return lines;
}

export function promptChoiceRowHeight(input: PromptChoiceLayoutInput) {
  const { availableHeight, feedbackHeight, labels, textWidth, fontSize,
    fontScale, minimumFontSize, preferredRowHeight, photoHeight = PROMPT_PHOTO_MIN_HEIGHT } = input;
  const count = labels.length;
  if (!count) return preferredRowHeight;
  const heightAt = (size: number) => Math.max(48, ...labels.map(label =>
    Math.ceil(promptChoiceLineCount(label || '', textWidth, size * fontScale)
      * size * fontScale * 1.25 + 18)));
  const preferred = Math.min(preferredRowHeight, heightAt(fontSize));
  // Reserve twice the former 70dp thumbnail before allocating equal rows.
  // The 30dp allowance covers card padding and prompt/bank margins; reserve
  // gaps conservatively at 10dp although portrait phrase rows use 7dp.
  const budget = (availableHeight - feedbackHeight - 30 - photoHeight - (count - 1) * 10) / count;
  return Math.max(heightAt(minimumFontSize), Math.min(preferred, budget));
}

/** True when translated answers and a readable photo are taller than a portrait card, so the page must scroll. */
export function translatedAnswersNeedScroll({ viewportHeight, labels, textWidth, fontScale, minimumFontSize, bandHeight, hasPhoto }: {
  viewportHeight: number; labels: Array<string | null | undefined>; textWidth: number; fontScale: number;
  minimumFontSize: number; bandHeight: number; hasPhoto: boolean;
}) {
  const count = labels.length;
  if (!bandHeight || !count) return false;
  const photoHeight = hasPhoto ? PROMPT_PHOTO_MIN_HEIGHT : 0;
  const row = promptChoiceRowHeight({ availableHeight: 0, feedbackHeight: 0, labels, textWidth, fontScale,
    fontSize: minimumFontSize, minimumFontSize, preferredRowHeight: Infinity, photoHeight });
  return photoHeight + 30 + 58 + (count - 1) * 10 + count * (row + bandHeight + 2) > viewportHeight - PORTRAIT_LESSON_CHROME;
}
