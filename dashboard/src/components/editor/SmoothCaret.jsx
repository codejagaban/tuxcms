import { useEffect, useRef } from 'react';

/**
 * A text cursor for the rich text editor that glides to each new spot
 * instead of jumping. The browser cannot animate its own cursor, so this one
 * is drawn on top and the real one is made see-through while it shows.
 *
 * It steps aside, and the browser's own cursor returns, whenever it could be
 * wrong: with text selected, while an input method is composing (Chinese,
 * Japanese and the like), and when the editor is not focused.
 */
export default function SmoothCaret({ editor, children }) {
  const box = useRef(null);
  const caret = useRef(null);

  useEffect(() => {
    const host = box.current;
    if (!editor || !host) return undefined;
    let composing = false;
    let shown = false;
    let frame = 0;

    const hide = () => {
      shown = false;
      caret.current?.classList.remove('is-on');
      host.classList.remove('has-smooth-caret');
    };

    const place = () => {
      frame = 0;
      const el = caret.current;
      if (!el || editor.isDestroyed) return;
      const { selection } = editor.state;
      if (!selection.empty || composing) return hide();

      let at;
      try {
        // The view mounts a moment after the editor; until then, wait.
        if (!editor.view.hasFocus()) return hide();
        at = editor.view.coordsAtPos(selection.head);
      } catch {
        return hide();
      }
      const origin = host.getBoundingClientRect();
      const x = at.left - origin.left;
      const y = at.top - origin.top;
      const height = Math.max(at.bottom - at.top, 14);

      // Arriving from hidden it appears in place; only moves glide.
      if (!shown) el.classList.add('no-glide');
      el.style.height = `${height}px`;
      el.style.transform = `translate(${x}px, ${y}px)`;
      // Restart the blink so the cursor stays solid while typing.
      el.style.animation = 'none';
      void el.offsetWidth;
      el.style.animation = '';
      el.classList.add('is-on');
      host.classList.add('has-smooth-caret');
      if (!shown) {
        void el.offsetWidth;
        el.classList.remove('no-glide');
      }
      shown = true;
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(place);
    };
    const start = () => { composing = true; hide(); };
    const end = () => { composing = false; schedule(); };

    editor.on('selectionUpdate', schedule);
    editor.on('transaction', schedule);
    editor.on('focus', schedule);
    editor.on('blur', hide);
    // Composition events bubble up from the editable area to this box.
    host.addEventListener('compositionstart', start);
    host.addEventListener('compositionend', end);
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    schedule();

    return () => {
      cancelAnimationFrame(frame);
      editor.off('selectionUpdate', schedule);
      editor.off('transaction', schedule);
      editor.off('focus', schedule);
      editor.off('blur', hide);
      host.removeEventListener('compositionstart', start);
      host.removeEventListener('compositionend', end);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
    };
  }, [editor]);

  return (
    <div ref={box} className="smooth-caret-box">
      {children}
      <span ref={caret} className="smooth-caret" aria-hidden="true" />
    </div>
  );
}
