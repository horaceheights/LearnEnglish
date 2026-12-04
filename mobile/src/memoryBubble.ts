import type { MemoryBubble } from './types';

/**
 * Sentences about long ago (or, once the future is taught, far ahead) show a
 * person today remembering the scene (user design 2026-12-03). Time reads left
 * to right as on the photo timeline: a flashback's bubble is on the left with
 * the person at the lower right; a future scene's bubble is on the right with
 * the person at the lower left.
 */
export type Box = { left: number; top: number; width: number; height: number };
export type Circle = { left: number; top: number; size: number };

export const MEMORY_BUBBLE_INSET = 6;

/** The bubble, the person's circle and the trail of thought dots between them, inside the card frame. */
export function memoryBubbleLayout(frameWidth: number, frameHeight: number, direction: MemoryBubble['direction']) {
  const width = Math.max(0, frameWidth - 2 * MEMORY_BUBBLE_INSET);
  const height = Math.max(0, frameHeight - 2 * MEMORY_BUBBLE_INSET);
  // The bubble stays the biggest thing on the card but leaves a gap for a visible trail of
  // dots to the person's head (user, 2026-12-04).
  const person = Math.floor(Math.min(height * 0.38, width * 0.26));
  const bubbleWidth = Math.floor(width * 0.68);
  const bubbleHeight = Math.floor(height * 0.74);
  // Round enough to read as a thought bubble.
  const radius = Math.round(Math.min(bubbleWidth, bubbleHeight) * 0.3);
  const past = direction === 'past';
  const bubble: Box = {
    left: MEMORY_BUBBLE_INSET + (past ? 0 : width - bubbleWidth),
    top: MEMORY_BUBBLE_INSET,
    width: bubbleWidth,
    height: bubbleHeight,
  };
  const personCircle: Circle = {
    left: MEMORY_BUBBLE_INSET + (past ? width - person : 0),
    top: MEMORY_BUBBLE_INSET + height - person,
    size: person,
  };
  // A trail of thought dots, getting smaller, from the bubble's rounded lower corner (the
  // point at 45°) all the way to the person's head (user, 2026-12-04): the first dot touches
  // the bubble and the last one touches the circle, whose middle shows the face.
  const cornerInset = radius * (1 - Math.SQRT1_2);
  const start = {
    x: past ? bubble.left + bubble.width - cornerInset : bubble.left + cornerInset,
    y: bubble.top + bubble.height - cornerInset,
  };
  const center = { x: personCircle.left + person / 2, y: personCircle.top + person / 2 };
  const distance = Math.hypot(center.x - start.x, center.y - start.y);
  const unit = distance > 0 ? { x: (center.x - start.x) / distance, y: (center.y - start.y) / distance } : { x: 0, y: 0 };
  let firstSize = Math.max(8, Math.round(person * 0.2));
  let lastSize = Math.max(5, Math.round(person * 0.1));
  const span = Math.max(0, distance - person / 2 - 2);                 // bubble edge to the person's circle
  // One dot per (biggest dot + 2 px) of the gap, three to six; a short gap shrinks the dots instead.
  const count = Math.min(6, Math.max(3, Math.floor(span / (firstSize + 2))));
  const fit = Math.min(1, span / count / (firstSize + 2));
  firstSize = Math.max(3, Math.round(firstSize * fit));
  lastSize = Math.max(3, Math.min(firstSize, Math.round(lastSize * fit)));
  const firstAt = firstSize / 2 + 2;                                   // touching the bubble's edge
  const lastAt = Math.max(firstAt, distance - person / 2 - lastSize / 2); // touching the person's circle
  const dots: Circle[] = Array.from({ length: count }, (_, index) => {
    const fraction = count > 1 ? index / (count - 1) : 0;
    const along = firstAt + (lastAt - firstAt) * fraction;
    const size = Math.round(firstSize + (lastSize - firstSize) * fraction);
    return {
      left: Math.round(start.x + unit.x * along - size / 2),
      top: Math.round(start.y + unit.y * along - size / 2),
      size,
    };
  });
  return { bubble, person: personCircle, dots, radius };
}

/**
 * The person photo inside its circle: zoomed in and moved so the authored face
 * point sits in the middle, never leaving an empty edge.
 */
export function personCrop(size: number, aspect: number, focus: [number, number] = [0.5, 0.4], zoom = 2) {
  const height = size * zoom;
  const width = height * aspect;
  const clamp = (value: number, low: number) => Math.min(0, Math.max(low, value));
  return {
    width,
    height,
    left: clamp(size / 2 - focus[0] * width, size - width),
    top: clamp(size / 2 - focus[1] * height, size - height),
  };
}

/**
 * The "when" words in the learner's help language, falling back to Spanish, then to any authored
 * one. Screen readers only: nothing is written on the pictures.
 */
export function memoryLabel(bubble: MemoryBubble, language: string) {
  const labels = bubble.labels as Record<string, string | undefined>;
  return labels[language] ?? labels.es ?? Object.values(labels).find(Boolean) ?? '';
}
