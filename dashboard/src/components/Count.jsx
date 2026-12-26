import { useLayoutEffect, useRef } from 'react';
import { animate } from 'motion';

/**
 * A figure that counts up to its value when it first appears.
 *
 * The real value is in the markup from the start, so it reads correctly with
 * motion switched off or before the script has run. The count starts before
 * the first paint, so the real value never shows for a moment and then drops
 * to nought.
 */
export default function Count({ value }) {
  const node = useRef(null);

  useLayoutEffect(() => {
    const element = node.current;
    if (!element || !Number.isFinite(value) || value <= 0) return undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;

    element.textContent = '0';
    const controls = animate(0, value, {
      duration: 0.9,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => { element.textContent = String(Math.round(latest)); },
      onComplete: () => { element.textContent = String(value); },
    });
    return () => { controls.stop(); element.textContent = String(value); };
  }, [value]);

  return <span ref={node}>{value}</span>;
}
