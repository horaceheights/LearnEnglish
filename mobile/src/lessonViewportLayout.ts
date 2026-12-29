import { promptChoiceLineCount } from './promptChoiceLayout';

// The safe-area parent owns the viewport. Children size from its measured slot,
// never from the natural height of overflowing lesson content.
export const isPhoneLandscape = (width: number, height: number) => width > height && height < 600;

// Picture choices keep the shared dark 4dp frame border but a thinner 4dp inset
// than other lesson media (8dp), so the pictures themselves are slightly larger
// without changing their aspect ratio (user direction, 2026-09-25).
export const IMAGE_CHOICE_INSET = 4;

// Two photo windows of 48% and 77% of a 3:2 photo, side by side, and the thin gap between them.
export const PHOTO_PAIR_ASPECT = 1.9;

export function imageChoiceLayout(width: number, height: number, count: number, portrait: boolean, photoPairs = false) {
  // A photo pair (photoPair.ts) is wider than one photo: upright, pairs stack or sit two to a row, whichever is bigger.
  const aspect = photoPairs ? PHOTO_PAIR_ASPECT : portrait && count === 4 ? 4 / 5 : 3 / 2;
  const gap = 10;
  const chrome = 2 * (4 + IMAGE_CHOICE_INSET); // shared 4dp border + the choice inset on each side
  const candidates = photoPairs && portrait && count > 1 ? [1, 2] : portrait ? [count === 2 ? 1 : Math.min(2, count)]
    : count === 4 ? [2, 4] : [Math.max(1, count)];
  const layouts = candidates.map(columns => {
    const rows = Math.ceil(count / columns);
    const optionWidth = Math.max(0, Math.min(
      (width - (columns - 1) * gap) / columns,
      ((height - (rows - 1) * gap) / rows - chrome) * aspect + chrome,
    ));
    const optionHeight = (optionWidth - chrome) / aspect + chrome;
    return { columns, rows, aspect, gap, optionWidth, optionHeight,
      width: columns * optionWidth + (columns - 1) * gap,
      height: rows * optionHeight + (rows - 1) * gap };
  });
  return layouts.reduce((best, next) => next.optionWidth > best.optionWidth ? next : best);
}

export function landscapePromptIsWide(text: string, availableWidth: number) {
  const railWidth = Math.min(260, Math.max(180, availableWidth * .28));
  // Account for both rail padding and the nested phrase box. Reserving only
  // the outer padding can place a five-line model in the four-line header.
  return promptChoiceLineCount(text, railWidth - 40, 16) > 4;
}
