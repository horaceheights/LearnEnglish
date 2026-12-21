import { useEffect, useRef, useState } from 'react';
import { BUBBLE_BARS, bubbleLayout, bubbleTail, speakerAnchor } from '../../mobile/src/speakerBubble';

const PHOTO_ASPECT = 3 / 2;
const VOICE = '#e4572e';
const EDGE = '#ffffff';

/**
 * The speaker bubble over the lesson photo rendered just before it: an orange speech
 * bubble with white sound bars, over the empty side of the pictured person who is talking (user
 * decisions, 2026-11-12, 2026-11-28 and 2026-12-21). Mobile and web share the rules in mobile/src/speakerBubble.ts, which
 * keep it off every head; the bubble is drawn only where the photo fills its box with a centred
 * cover crop, as the shared geometry assumes.
 */
export default function SpeakerBubble({ imageUrl, speakerRole }) {
  const anchor = speakerAnchor(imageUrl, speakerRole);
  const ref = useRef(null);
  const [box, setBox] = useState(null);
  const anchorKey = anchor ? `${anchor.x},${anchor.y}` : '';

  useEffect(() => {
    const image = ref.current?.previousElementSibling;
    if (!anchorKey || !image || image.tagName !== 'IMG') { setBox(null); return undefined; }
    const measure = () => {
      const width = image.offsetWidth;
      const height = image.offsetHeight;
      const style = window.getComputedStyle(image);
      const centred = style.objectPosition === '50% 50%';
      const covers = style.objectFit === 'cover' || Math.abs(width / Math.max(1, height) - PHOTO_ASPECT) < 0.02;
      setBox(centred && covers ? { left: image.offsetLeft, top: image.offsetTop, width, height } : null);
    };
    measure();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    observer?.observe(image);
    return () => observer?.disconnect();
  }, [anchorKey]);

  if (!anchor) return null;
  const layout = box ? bubbleLayout(anchor, box.width, box.height) : null;
  const size = layout ? layout.size : 0;
  const height = layout ? layout.height : 0;
  const edge = Math.max(1.5, size * 0.055);
  return <span ref={ref} style={{ position: 'absolute', left: 0, top: 0, width: 0, height: 0, pointerEvents: 'none', zIndex: 4 }}>
    {layout ? <svg role="img" aria-label="Persona que habla" data-speaker-bubble data-side={layout.side}
      viewBox={`0 0 ${size} ${height}`} width={size} height={height}
      style={{ position: 'absolute', left: box.left + layout.left, top: box.top + layout.top, overflow: 'visible',
        filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.3))' }}>
      <g fill={EDGE} stroke={EDGE} strokeWidth={edge * 2} strokeLinejoin="round">
        <polygon points={tailPoints(layout)} />
        <rect x={edge} y={edge} width={size - 2 * edge} height={height - 2 * edge} rx={height * 0.36} />
      </g>
      <g fill={VOICE}>
        <polygon points={tailPoints(layout)} />
        <rect x={edge} y={edge} width={size - 2 * edge} height={height - 2 * edge} rx={height * 0.36} />
      </g>
      {BUBBLE_BARS.map(bar => <rect key={bar.x} fill={EDGE} x={size * (bar.x - bar.width / 2)} y={height / 2 - size * bar.height / 2}
        width={size * bar.width} height={size * bar.height} rx={size * bar.width / 2} />)}
    </svg> : null}
  </span>;
}

/** The tail: a triangle from its base inside the body to its tip near the talker's head. */
function tailPoints(layout) {
  const { base, tip, length, width } = bubbleTail(layout);
  const across = { x: (tip.y - base.y) / length * width / 2, y: (base.x - tip.x) / length * width / 2 };
  return `${base.x - across.x},${base.y - across.y} ${base.x + across.x},${base.y + across.y} ${tip.x},${tip.y}`;
}
