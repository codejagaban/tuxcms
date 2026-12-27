import { useEffect, useMemo, useRef, useState } from 'react';

// The width a desktop page is laid out at before it is scaled to the space
// there is, so the editor shows the desktop page and not a squeezed one.
const DESKTOP_WIDTH = 1280;

// How a section is named between the editor and the page: its saved id, or
// until it has one, the id the editor gave it.
const keyOf = (section) => String(section.id ?? section._uid);

/**
 * The page on the customer's own site, for a site that TuxCMS does not draw
 * (TuxCMS Cloud). The site is at another address, so the editor cannot reach
 * into it; they talk in messages instead, through the script the site loads
 * (public/tuxcms-preview.js):
 *
 *   - every change here is sent across, so the page follows before a save
 *   - picking a section scrolls the page to it
 *   - text typed on the page, a photo picked from it and a link followed on
 *     it come back as messages, and are handled as SitePreview handles them
 *     for a page TuxCMS draws itself
 */
// The value at a dotted path inside a section.
const valueAt = (section, path) => path.split('.')
  .reduce((value, key) => (value == null ? undefined : value[key]), section);

// The address a page is reached at, written one way so two can be compared.
const routeOf = (path) => {
  const trimmed = String(path || '').replace(/^\/+|\/+$/g, '');
  return trimmed ? `/${trimmed}/` : '/';
};

export default function RemotePreview({ url, site, title, sections = [], pages = [], mobile = false, revision = 0, scrollTarget = null, onSelect, onFocusField, onEdit, onImageEdit, onPageNavigate }) {
  const boxRef = useRef(null);
  const frameRef = useRef(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [ready, setReady] = useState(false);
  const origin = useMemo(() => {
    try {
      return new URL(site).origin;
    } catch {
      return null;
    }
  }, [site]);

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
  const latest = useRef({ sections, pages, onSelect, onFocusField, onEdit, onImageEdit, onPageNavigate });
  useEffect(() => {
    latest.current = { sections, pages, onSelect, onFocusField, onEdit, onImageEdit, onPageNavigate };
  });

  const send = (message) => {
    if (origin) frameRef.current?.contentWindow?.postMessage({ tuxcms: 'editor', ...message }, origin);
  };

  useEffect(() => {
    const hear = (event) => {
      const data = event.data;
      if (event.origin !== origin || event.source !== frameRef.current?.contentWindow || data?.tuxcms !== 'preview') return;

      if (data.type === 'ready') {
        setReady(Date.now());
        return;
      }
      // A link to a page that is edited here opens that page in the editor.
      if (data.type === 'navigate') {
        const route = routeOf(data.path);
        const destination = latest.current.pages.find((page) => (page.is_homepage ? '/' : routeOf(page.path || page.slug)) === route);
        if (destination) latest.current.onPageNavigate?.(destination.id);
        return;
      }

      const section = latest.current.sections.find((item) => keyOf(item) === String(data.section));
      if (!section) return;
      const path = String(data.path || '');
      if (data.type === 'select') latest.current.onSelect?.(section._uid);
      if (data.type === 'focus') latest.current.onFocusField?.(section._uid, path);
      // Text typed on the page.
      if (data.type === 'edit' && path && typeof data.value === 'string') latest.current.onEdit?.(section._uid, path, data.value);
      // A photo clicked on the page. Its description sits beside it, image
      // and image_alt, where the section keeps one.
      if (data.type === 'image' && path) {
        const parts = path.split('.');
        const key = parts.pop();
        const parentPath = parts.join('.');
        const parent = parentPath ? valueAt(section, parentPath) : null;
        const altKey = key === 'image' ? 'image_alt' : `${key}_alt`;
        const kept = parent && typeof parent === 'object' && altKey in parent;
        latest.current.onImageEdit?.({
          sectionUid: section._uid,
          field: path,
          altField: kept ? `${parentPath}.${altKey}` : null,
          url: valueAt(section, path) || String(data.url || ''),
          alt: (kept && parent[altKey]) || String(data.alt || ''),
        }, null);
      }
    };
    window.addEventListener('message', hear);
    return () => window.removeEventListener('message', hear);
  }, [origin]);

  // The page as it stands, a moment after the last keystroke.
  useEffect(() => {
    if (!ready) return undefined;
    const timer = window.setTimeout(() => send({
      type: 'page',
      page: {
        title,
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
    }), 120);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, sections, title]);

  // A save: the site can drop what it kept of the old page.
  const firstRevision = useRef(revision);
  useEffect(() => {
    if (ready && revision !== firstRevision.current) send({ type: 'saved' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision]);

  useEffect(() => {
    if (!ready || !scrollTarget) return;
    const section = latest.current.sections.find((item) => item._uid === scrollTarget.uid);
    if (section) send({ type: 'scroll', section: keyOf(section) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollTarget, ready]);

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
