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

/** The bubble, the person's circle and the two thought dots between them, inside the card frame. */
export function memoryBubbleLayout(frameWidth: number, frameHeight: number, direction: MemoryBubble['direction']) {
  const width = Math.max(0, frameWidth - 2 * MEMORY_BUBBLE_INSET);
  const height = Math.max(0, frameHeight - 2 * MEMORY_BUBBLE_INSET);
  const person = Math.floor(Math.min(height * 0.38, width * 0.26));
  const bubbleWidth = Math.floor(width * 0.72);
  const bubbleHeight = Math.floor(height * 0.8);
  // Round enough to read as a thought bubble, with a straight stretch along the
  // bottom edge for the centred "when" label.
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
  // Two thought dots, getting smaller, on the line from the bubble's rounded lower
  // corner (the point at 45°) to the person, in the gap between the two shapes.
  const cornerInset = radius * (1 - Math.SQRT1_2);
  const start = {
    x: past ? bubble.left + bubble.width - cornerInset : bubble.left + cornerInset,
    y: bubble.top + bubble.height - cornerInset,
  };
  const center = { x: personCircle.left + person / 2, y: personCircle.top + person / 2 };
  const distance = Math.hypot(center.x - start.x, center.y - start.y);
  const edge = distance > 0 ? Math.max(0, 1 - person / 2 / distance) : 0;
  const at = (fraction: number, size: number): Circle => ({
    left: Math.round(start.x + (center.x - start.x) * edge * fraction - size / 2),
    top: Math.round(start.y + (center.y - start.y) * edge * fraction - size / 2),
    size,
  });
  const dots = [at(0.35, Math.max(5, Math.round(person * 0.13))), at(0.75, Math.max(4, Math.round(person * 0.08)))];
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

/** The "when" label in the learner's help language, falling back to Spanish, then to any authored one. */
export function memoryLabel(bubble: MemoryBubble, language: string) {
  const labels = bubble.labels as Record<string, string | undefined>;
  return labels[language] ?? labels.es ?? Object.values(labels).find(Boolean) ?? '';
}
