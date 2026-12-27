import { useEffect, useMemo, useRef, useState } from 'react';
// The one script that makes a page editable where it stands. A site built
// elsewhere loads it from the dashboard's address; a page TuxCMS renders has
// it put in here. Either way the page is edited by the same code.
import bridge from '../../../../public/tuxcms-preview.js?raw';

const normalise = (value = '') => value.replace(/\s+/g, ' ').trim();

// The width a desktop page on its own site is laid out at before it is scaled
// to the space there is, so the editor shows the desktop page, not a squeezed one.
const DESKTOP_WIDTH = 1280;

// How a section is named between the editor and the page: its saved id, or
// until it has one, the id the editor gave it.
const keyOf = (section) => String(section.id ?? section._uid);

// The value at a dotted path inside a section.
const valueAt = (section, path) => path.split('.')
  .reduce((value, key) => (value == null ? undefined : value[key]), section);

// The address a page is reached at, written one way so two can be compared.
const routeOf = (path) => {
  const trimmed = String(path || '').replace(/^\/+|\/+$/g, '');
  return trimmed ? `/${trimmed}/` : '/';
};

/**
 * The real page, edited where it stands, so the editor cannot drift from the
 * site. It is shown one of two ways:
 *
 *   - `html`: the page as TuxCMS renders it from the theme, written into the
 *     frame. It does not draw itself again, so the script keeps it in step.
 *   - `url`: the page on the customer's own site (TuxCMS Cloud), framed from
 *     its address. The site draws it again from what the editor sends.
 *
 * Both are edited by public/tuxcms-preview.js, and both talk to the editor in
 * the same messages: text typed on the page, a photo picked from it, a link
 * followed on it, a section or field clicked.
 */
export default function SitePreview({ html = null, url = null, site = null, title = '', revision = 0, mobile = false, sections = [], pages = [], scrollTarget = null, onEdit, onSelect, onFocusField, onImageEdit, onPageNavigate }) {
  const remote = !!url;
  const boxRef = useRef(null);
  const frameRef = useRef(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  // When the page last said it is listening; it says so again each time it loads.
  const [ready, setReady] = useState(0);
  const origin = useMemo(() => {
    if (!remote) return window.location.origin;
    try {
      return new URL(site).origin;
    } catch {
      return null;
    }
  }, [remote, site]);

  useEffect(() => {
    const node = boxRef.current;
    if (!node) return undefined;
    const fit = () => setBox({ width: node.clientWidth, height: node.clientHeight });
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    fit();
    return () => observer.disconnect();
  }, []);

  // The latest sections and handlers, for code that answers a message.
  const latest = useRef({});
  useEffect(() => {
    latest.current = { sections, pages, scrollTarget, onSelect, onFocusField, onEdit, onImageEdit, onPageNavigate };
  });

  const send = (message) => {
    if (origin) frameRef.current?.contentWindow?.postMessage({ tuxcms: 'editor', ...message }, origin);
  };

  useEffect(() => {
    const hear = (event) => {
      const data = event.data;
      if (event.origin !== origin || event.source !== frameRef.current?.contentWindow || data?.tuxcms !== 'preview') return;
      const now = latest.current;

      if (data.type === 'ready') {
        setReady(Date.now());
        return;
      }

      // A link to a page that is edited here opens that page in the editor.
      if (data.type === 'navigate') {
        const route = routeOf(data.path);
        const destination = now.pages.find((page) => (page.is_homepage ? '/' : routeOf(page.path || page.slug)) === route);
        if (destination) now.onPageNavigate?.(destination.id);
        return;
      }

      const section = now.sections.find((item) => keyOf(item) === String(data.section));
      if (!section) return;
      const path = String(data.path || '');
      if (data.type === 'select') now.onSelect?.(section._uid);
      if (data.type === 'focus') now.onFocusField?.(section._uid, path);
      // Text typed on the page.
      if (data.type === 'edit' && path && typeof data.value === 'string') now.onEdit?.(section._uid, path, data.value);
      // A photo clicked on the page. Its description sits beside it, image
      // and image_alt. A theme's section takes one even if it has none yet; a
      // site built elsewhere is only given the fields it already keeps.
      if (data.type === 'image' && path) {
        const parts = path.split('.');
        const key = parts.pop();
        const parentPath = parts.join('.');
        const parent = parentPath ? valueAt(section, parentPath) : null;
        const altKey = key === 'image' ? 'image_alt' : `${key}_alt`;
        const kept = parentPath && (!remote || (parent && typeof parent === 'object' && altKey in parent));
        now.onImageEdit?.({
          sectionUid: section._uid,
          field: path,
          altField: kept ? `${parentPath}.${altKey}` : null,
          url: valueAt(section, path) || String(data.url || ''),
          alt: (parent && parent[altKey]) || String(data.alt || ''),
          // The site says it can play a video here.
          video: data.video === true,
        });
      }
    };
    window.addEventListener('message', hear);
    return () => window.removeEventListener('message', hear);
  }, [origin, remote]);

  // The page as it stands, a moment after the last keystroke.
  useEffect(() => {
    if (!ready) return undefined;
    const timer = window.setTimeout(() => send({
      type: 'page',
      page: {
        title,
        // A page TuxCMS rendered does not draw itself again.
        fixed: !remote,
        sections: sections.map((section, order) => ({
          key: keyOf(section),
          id: section.id ?? null,
          type: section.type,
          title: section.title ?? null,
          content: section.content ?? null,
          data: section.data ?? {},
          is_visible: section.is_visible !== false,
          order,
        })),
      },
    }), remote ? 120 : 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, sections, title]);

  // A save: a site that draws itself can drop what it kept of the old page.
  const firstRevision = useRef(revision);
  useEffect(() => {
    if (remote && ready && revision !== firstRevision.current) send({ type: 'saved' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision]);

  // A section picked in the panel is brought to the top of the page.
  useEffect(() => {
    if (!ready || !scrollTarget) return;
    const section = latest.current.sections?.find((item) => item._uid === scrollTarget.uid);
    if (section) send({ type: 'scroll', section: keyOf(section) });
    // Only a new pick moves the page; edits to the sections do not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollTarget]);

  // A page loaded again (a section added or moved) opens where the last
  // section picked in the panel is, not back at the top.
  useEffect(() => {
    const target = latest.current.scrollTarget;
    if (!ready || !target) return;
    const section = latest.current.sections?.find((item) => item._uid === target.uid);
    if (section) send({ type: 'scroll', section: keyOf(section), instant: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // A page TuxCMS rendered is given the script as it loads. The load event
  // carries the frame that fired it, so the page is prepared from that element.
  const prepare = (event) => {
    if (remote) return;
    const doc = event.currentTarget.contentDocument;
    const view = event.currentTarget.contentWindow;
    if (!doc?.body || !view || view.__tuxcmsPreview) return;

    // The editor shows the page still: a theme's entrance animations would
    // leave parts of it hidden until they are scrolled to.
    const style = doc.createElement('style');
    style.dataset.tuxcmsTheme = 'true';
    style.textContent = `
      .wow { visibility: visible !important; animation: none !important; }
      .has-motion [data-reveal] { opacity: 1 !important; transform: none !important; }
    `;
    doc.head.appendChild(style);

    // Some themes animate a heading a character at a time: a script splits
    // its words into one element per letter, with a hidden copy of the words
    // beside it for screen readers. Put each such heading back to one plain
    // line of text, which is what an editor expects to click into and type in.
    doc.querySelectorAll('[data-splitting="chars"]').forEach((element) => {
      const accessibilityClone = element.previousElementSibling;
      if (accessibilityClone?.classList.contains('visually-hidden')) accessibilityClone.remove();
      element.removeAttribute('aria-hidden');
      element.removeAttribute('data-splitting');
      element.textContent = normalise(element.textContent);
    });

    view.TUXCMS_EDITOR_ORIGIN = window.location.origin;
    const script = doc.createElement('script');
    script.textContent = bridge;
    doc.body.appendChild(script);
  };

  if (!remote) {
    return (
      <iframe
        ref={frameRef}
        key={`${revision}:${pages.length}:${sections.length}`}
        title="Website preview"
        // The page as the CMS renders it for the editor, with its field markers.
        srcDoc={html}
        onLoad={prepare}
        className="block w-full border-0 bg-white"
        // On a phone the frame is the screen's own width, never wider than it.
        style={{ height: '100%', minWidth: mobile ? 'min(390px, 100%)' : 960 }}
      />
    );
  }

  const scale = !mobile && box.width > 0 && box.width < DESKTOP_WIDTH ? box.width / DESKTOP_WIDTH : 1;

  return (
    <div ref={boxRef} className="relative h-full w-full overflow-hidden bg-white">
      {box.width > 0 && (
        <iframe
          ref={frameRef}
          title={`${title || 'This page'} on ${site.replace(/^https?:\/\//, '')}`}
          src={url}
          className="absolute left-0 top-0 origin-top-left border-0 bg-white"
          style={scale === 1
            ? { width: '100%', height: '100%' }
            : { width: DESKTOP_WIDTH, height: box.height / scale, transform: `scale(${scale})` }}
        />
      )}
    </div>
  );
}
