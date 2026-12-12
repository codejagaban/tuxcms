import { useEffect, useRef } from 'react';

/*
 * The gliding text cursor for every ordinary text field and text area, to
 * match the editors (see editor/SmoothCaret.jsx). Mounted once for the whole
 * dashboard. Browsers cannot animate their own cursor, so this draws one on
 * top of the focused field and makes the field's own see-through.
 *
 * It finds the cursor's spot by laying the field's text, up to the cursor,
 * in a hidden copy styled exactly like the field. It steps aside, and the
 * browser's own cursor returns, when text is selected, while an input method
 * is composing, for fields whose cursor cannot be read (email, number, date),
 * and for any field marked data-native-caret.
 */
const TYPES = new Set(['text', 'search', 'url', 'tel', 'password', '']);

// What the hidden copy takes from the field so the text lays out the same.
const COPIED = [
  'boxSizing', 'width', 'height', 'overflowX', 'overflowY',
  'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderStyle',
  'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
  'fontStyle', 'fontVariant', 'fontWeight', 'fontStretch', 'fontSize', 'fontSizeAdjust', 'lineHeight', 'fontFamily',
  'fontFeatureSettings', 'fontVariationSettings', 'textAlign', 'textTransform', 'textIndent',
  'letterSpacing', 'wordSpacing', 'tabSize',
];

const usable = (el) => {
  if (!el || el.disabled || el.readOnly || el.hasAttribute('data-native-caret')) return false;
  if (el instanceof HTMLTextAreaElement) return true;
  return el instanceof HTMLInputElement && TYPES.has(el.type);
};

function caretSpot(el, mirror) {
  const style = getComputedStyle(el);
  const area = el instanceof HTMLTextAreaElement;
  for (const name of COPIED) mirror.style[name] = style[name];
  mirror.style.whiteSpace = area ? 'pre-wrap' : 'pre';
  mirror.style.overflowWrap = area ? 'break-word' : 'normal';

  const at = el.selectionEnd ?? 0;
  let text = el.value.slice(0, at);
  if (el.type === 'password') text = '•'.repeat(text.length);
  mirror.textContent = text;
  const mark = document.createElement('span');
  // A character so the marker has a line box; its left edge is the cursor.
  mark.textContent = el.value.slice(at, at + 1) || '.';
  mirror.appendChild(mark);

  // Fractional positions, so the cursor lands on the exact sub-pixel spot.
  const origin = mirror.getBoundingClientRect();
  const spot = mark.getBoundingClientRect();
  const markLeft = spot.left - origin.left;
  const markTop = spot.top - origin.top;
  const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.25;
  const fontHeight = parseFloat(style.fontSize) * 1.3;
  const height = Math.min(lineHeight, fontHeight);
  let top = markTop + (lineHeight - height) / 2 - el.scrollTop;
  if (!area) {
    // An input centres its one line in its height.
    const inner = el.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    top = parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop) + (inner - height) / 2;
  }
  return { left: markLeft - el.scrollLeft, top, height, color: style.color };
}

export default function FieldCaret() {
  const caret = useRef(null);

  useEffect(() => {
    const mirror = document.createElement('div');
    mirror.setAttribute('aria-hidden', 'true');
    Object.assign(mirror.style, { position: 'absolute', visibility: 'hidden', top: '0', left: '-9999px', overflow: 'hidden' });
    document.body.appendChild(mirror);

    let field = null;
    let composing = false;
    let shown = false;
    let frame = 0;

    const hide = () => {
      shown = false;
      caret.current?.classList.remove('is-on');
      field?.classList.remove('has-field-caret');
    };

    const place = () => {
      frame = 0;
      const el = caret.current;
      // Whatever is focused now decides, so no missed focus event can strand it.
      const now = usable(document.activeElement) ? document.activeElement : null;
      if (now !== field) { hide(); field = now; }
      if (!el || !field || composing) return hide();
      if (field.selectionStart === null || field.selectionStart !== field.selectionEnd) return hide();

      const box = field.getBoundingClientRect();
      const spot = caretSpot(field, mirror);
      const x = box.left + spot.left;
      const y = box.top + spot.top;
      // Scrolled out of the field's own box: let it go rather than float outside.
      if (x < box.left - 1 || x > box.right || y < box.top - 1 || y + spot.height > box.bottom + 1) return hide();

      if (!shown) el.classList.add('no-glide');
      el.style.height = `${spot.height}px`;
      el.style.background = spot.color;
      el.style.transform = `translate(${x}px, ${y}px)`;
      el.style.animation = 'none';
      void el.offsetWidth;
      el.style.animation = '';
      el.classList.add('is-on');
      field.classList.add('has-field-caret');
      if (!shown) {
        void el.offsetWidth;
        el.classList.remove('no-glide');
      }
      shown = true;
    };

    // Placed once the current event is done, however many asked for it.
    const schedule = () => {
      if (frame) return;
      frame = 1;
      queueMicrotask(place);
    };

    const focusIn = () => schedule();
    const focusOut = () => { hide(); field = null; schedule(); };
    const start = () => { composing = true; hide(); };
    const end = () => { composing = false; schedule(); };
    const onScroll = () => { if (field) schedule(); };

    document.addEventListener('focusin', focusIn);
    document.addEventListener('focusout', focusOut);
    // A field's own selectionchange does not bubble, so listen on the way down.
    document.addEventListener('selectionchange', schedule, true);
    document.addEventListener('pointerup', schedule, true);
    document.addEventListener('input', schedule, true);
    document.addEventListener('keyup', schedule, true);
    document.addEventListener('compositionstart', start, true);
    document.addEventListener('compositionend', end, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    schedule();

    return () => {
      field = null;
      hide();
      mirror.remove();
      document.removeEventListener('focusin', focusIn);
      document.removeEventListener('focusout', focusOut);
      document.removeEventListener('selectionchange', schedule, true);
      document.removeEventListener('pointerup', schedule, true);
      document.removeEventListener('input', schedule, true);
      document.removeEventListener('keyup', schedule, true);
      document.removeEventListener('compositionstart', start, true);
      document.removeEventListener('compositionend', end, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return <span ref={caret} className="field-caret" aria-hidden="true" />;
}
