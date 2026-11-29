import { useEffect, useRef, useState } from 'react';
import { PANEL_MIN, clampPanel, panelMax } from '../../lib/usePanelWidth';

// The editor's side panel is dragged wider or narrower from its left edge.

const STEP = 16;

/**
 * Sits on the panel's left edge. Drag it, or focus it and use the arrow
 * keys; a double click, or Home, goes back to the width that follows the
 * screen.
 */
export default function ResizeHandle({ width, onResize }) {
  const start = useRef(null);
  const [dragging, setDragging] = useState(false);
  const handle = useRef(null);
  // The panel's width as it is drawn, kept current for assistive technology.
  const [measured, setMeasured] = useState(PANEL_MIN);

  const panelOf = (target) => target.closest('aside');

  useEffect(() => {
    const panel = handle.current && panelOf(handle.current);
    if (!panel || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(([entry]) => setMeasured(Math.round(entry.borderBoxSize?.[0]?.inlineSize ?? entry.contentRect.width)));
    observer.observe(panel);
    return () => observer.disconnect();
  }, []);

  const onPointerDown = (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const panel = panelOf(event.currentTarget).getBoundingClientRect().width;
    start.current = { x: event.clientX, panel };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  };

  const onPointerMove = (event) => {
    if (!start.current) return;
    // Dragging left widens the panel.
    onResize(clampPanel(start.current.panel + (start.current.x - event.clientX)));
  };

  const onPointerUp = (event) => {
    if (!start.current) return;
    event.currentTarget.releasePointerCapture(event.pointerId);
    start.current = null;
    setDragging(false);
  };

  const onKeyDown = (event) => {
    const now = width ?? panelOf(event.currentTarget).getBoundingClientRect().width;
    if (event.key === 'ArrowLeft') onResize(clampPanel(now + STEP));
    else if (event.key === 'ArrowRight') onResize(clampPanel(now - STEP));
    else if (event.key === 'Home') onResize(null);
    else return;
    event.preventDefault();
  };

  return (
    <div
      ref={handle}
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize the side panel"
      aria-valuemin={PANEL_MIN}
      aria-valuemax={panelMax()}
      aria-valuenow={measured}
      tabIndex={0}
      title="Drag to resize. Double-click to reset."
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={() => onResize(null)}
      onKeyDown={onKeyDown}
      className="group/resize absolute inset-y-0 -left-1.5 z-20 flex w-3 cursor-col-resize touch-none justify-center outline-none max-[767px]:hidden"
    >
      {/* The grip: a soft rounded bar that appears on hover, focus or drag. */}
      <span
        aria-hidden="true"
        className={`my-auto h-12 w-1 rounded-full transition-colors duration-150 motion-reduce:transition-none ${
          dragging
            ? 'bg-[var(--color-ink-2)]'
            : 'bg-transparent group-hover/resize:bg-[var(--color-rule)] group-focus-visible/resize:bg-[var(--color-focus)]'
        }`}
      />
    </div>
  );
}
