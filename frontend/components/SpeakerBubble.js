import { useEffect, useRef, useState } from 'react';
import { bubbleLayout, speakerAnchor } from '../../mobile/src/speakerBubble';

const PHOTO_ASPECT = 3 / 2;
const INK = '#176f73';
const PAPER = '#fffef9';
const WAVE = '#e8613c';
// Material Design Icons "head-outline" (Apache 2.0), traced from the icon font mobile draws it with.
const HEAD_OUTLINE = 'M12.98 0.98Q10.73 0.98 8.79 2.02Q6.84 3.05 5.60 4.85Q4.36 6.66 4.08 8.91L2.48 11.02Q2.11 11.63 2.06 12.30Q2.02 12.98 2.30 13.59Q2.95 14.77 3.98 14.91L3.98 15.98Q3.98 17.34 4.85 18.42Q5.72 19.50 6.98 19.92L6.98 23.02L18 23.02L18 17.48Q19.88 16.22 20.93 14.25Q21.98 12.28 21.98 9.98Q21.98 7.55 20.79 5.48Q19.59 3.42 17.53 2.20Q15.47 0.98 12.98 0.98M15.98 16.31L15.98 21L9 21L9 18L8.02 18Q7.17 18 6.59 17.41Q6 16.83 6 15.98L6 12.98L4.50 12.98Q4.17 12.98 4.03 12.70Q3.89 12.42 4.08 12.19L6 9.70Q6.09 7.88 7.05 6.33Q8.02 4.78 9.59 3.89Q11.16 3 13.03 3Q14.91 3 16.52 3.94Q18.14 4.88 19.08 6.47Q20.02 8.06 20.02 9.98Q20.02 12.09 18.91 13.78Q17.81 15.47 15.98 16.31';

/**
 * The speaker bubble over the lesson photo rendered just before it: a round badge with an outlined
 * talking head and sound waves, next to the pictured person who is talking (user decisions,
 * 2026-11-12 and 2026-11-28). Mobile and web share the rules in mobile/src/speakerBubble.ts, which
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
  return <span ref={ref} style={{ position: 'absolute', left: 0, top: 0, width: 0, height: 0, pointerEvents: 'none', zIndex: 4 }}>
    {layout ? <svg role="img" aria-label="Persona que habla" data-speaker-bubble data-side={layout.side}
      viewBox={`0 0 ${size} ${size}`} width={size} height={size}
      style={{ position: 'absolute', left: box.left + layout.left, top: box.top + layout.top, overflow: 'visible',
        filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.3))' }}>
      <polygon points={pointerPoints(layout)} fill={PAPER} stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx={size / 2} cy={size / 2} r={size / 2 - 0.75} fill={PAPER} stroke={INK} strokeWidth="1.5" />
      <g transform={`scale(${size / 24})`}>
        {/* The glyph looks left; it is mirrored so the sound waves leave its mouth. */}
        <path transform="translate(16.4,5.2) scale(-0.58,0.58)" d={HEAD_OUTLINE} fill={INK} />
        <g fill="none" stroke={WAVE} strokeWidth="1.7" strokeLinecap="round">
          <path d="M17.3 11.4a2.6 2.6 0 0 1 0 3.7" />
          <path d="M19.2 9.6a5.1 5.1 0 0 1 0 7.3" />
        </g>
      </g>
    </svg> : null}
  </span>;
}

/** The small triangle that points from the badge toward the head. */
function pointerPoints({ size, pointer, side, tailX }) {
  const half = pointer * 0.75;
  if (side === 'above') return `${tailX - half},${size - 2} ${tailX + half},${size - 2} ${tailX},${size + pointer}`;
  if (side === 'below') return `${tailX - half},2 ${tailX + half},2 ${tailX},${-pointer}`;
  if (side === 'left') return `${size - 2},${size / 2 - half} ${size - 2},${size / 2 + half} ${size + pointer},${size / 2}`;
  return `2,${size / 2 - half} 2,${size / 2 + half} ${-pointer},${size / 2}`;
}
