import { motion as Motion } from 'motion/react';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import PreviewOnSite from '../components/editor/PreviewOnSite';
import { ArrowLeft, ClockCounterClockwise, DeviceMobile, FloppyDisk, GlobeHemisphereWest, Monitor } from '../lib/icons';
import { ActionLabel, DoneNote } from '../components/ui/Done';
import { useDone } from '../lib/useDone';
import { useSiteStatus } from '../lib/useSiteStatus';
import { toast } from '@/components/shadcn/toast';
import { apiErrorMessage, pageAPI, sectionTypeAPI, siteAPI } from '../lib/api';
import { useAuth } from '../lib/auth';
import { makeUid, createSection, setPath } from '../lib/editorSchema';
import { Button } from '@/components/shadcn/button';
import { Spinner } from '@/components/shadcn/spinner';
import { Badge } from '@/components/shadcn/badge';
import Inspector from '../components/editor/Inspector';
import SitePreview from '../components/editor/SitePreview';
import RemotePreview from '../components/editor/RemotePreview';
import MediaPicker from '../components/editor/MediaPicker';
import RevisionHistory from '../components/editor/RevisionHistory';
import { useConfirm } from '../lib/confirm';

// Give every section a stable client-side id for React keys + selection,
// independent of the database id (new sections don't have one yet).
const withUids = (sections = []) =>
  [...sections]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((s) => ({ ...s, _uid: makeUid(), data: s.data || {} }));

// After a save the server hands the sections back. Each keeps the client id
// it had, matched by position (they come back in the order they were sent),
// so anything still pointing at a section, such as an element in the preview,
// keeps pointing at the same one. Giving them new ids lost the next edit made
// on the page.
const keepUids = (previous = [], fresh = []) => withUids(fresh).map((section, index) => {
  const before = previous[index];
  const same = before && (before.id == null || String(before.id) === String(section.id));
  return same ? { ...section, _uid: before._uid } : section;
});

// What the preview has to be rendered again for: which sections there are,
// in what order, of what type, and whether each is shown. Edits to their
// words are made on the preview itself and need no new render.
const shapeOf = (sections = []) => sections
  .map((section) => `${section.id ?? 'new'}:${section.type}:${section.is_visible !== false}`)
  .join('|');

export default function PageEditor() {
  const confirm = useConfirm();
  // Only a role that may publish makes a page live; anyone else saves it for
  // an editor or admin to publish.
  const { user, can } = useAuth();
  const publisher = can('publish site');
  const { id } = useParams();
  const navigate = useNavigate();
  const isNew = !id;

  const [page, setPage] = useState(null);
  // Whether the server holds this page as the homepage, as last loaded or saved.
  const [savedHomepage, setSavedHomepage] = useState(false);
  const [selectedUid, setSelectedUid] = useState(null);
  // A section picked in the panel, for the preview to scroll to. Kept apart
  // from the selection, which also changes on its own (a page opening, a
  // section removed) without the preview having to move.
  const [scrollTarget, setScrollTarget] = useState(null);
  // The field the page asked for with a click, for the panel to open.
  const [fieldFocus, setFieldFocus] = useState(null);
  const [previewRetry, setPreviewRetry] = useState(0);
  const pickSection = (uid) => {
    setSelectedUid(uid);
    setScrollTarget({ uid, at: Date.now() });
  };
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [device, setDevice] = useState(() => window.innerWidth < 768 ? 'mobile' : 'desktop');
  const [publishing, setPublishing] = useState(false);
  // What the save button just did ('Saved' or 'Published'), shown in it.
  const [done, flashDone] = useDone();
  // A note beside that button for what needs a next step, like a restore.
  const [note, flashNote] = useDone();
  // Publish rests when there is nothing new: no edits here, nothing waiting.
  const { nothingToPublish } = useSiteStatus();
  const [previewRevision, setPreviewRevision] = useState(() => Date.now());
  // Which page the render below is for, and its markup, or that it could not
  // be fetched.
  const [preview, setPreview] = useState({ id: null, html: null, failed: false });
  const [imageEdit, setImageEdit] = useState(null);
  const [editablePages, setEditablePages] = useState([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState(null);
  // The section types this page may hold, and their fields, as the server
  // describes them for the page's template.
  const [sectionTypes, setSectionTypes] = useState(null);

  // Every page is edited on the page itself, as the CMS renders it for the
  // editor. That render carries the field markers that say exactly which
  // element shows which field, and it exists for drafts, which have no
  // built page.
  //
  // In the cloud the site is built by the customer's own front end, so the
  // page is shown there instead: the saved page, framed from the site's
  // address (API & webhooks), through an hour-long preview link.
  const previewId = page?.id;
  const ownSite = user?.cloud ? (user.preview_sites?.[0] || null) : null;
  // The customer's page follows every change by message, so a save does not
  // load it again; the built-in render is fetched afresh each time.
  const previewAgain = ownSite ? previewRetry : previewRevision;
  // The section shape the preview was last rendered from.
  const renderedShape = useRef('');
  useEffect(() => {
    if (!previewId || (user?.cloud && !ownSite)) return undefined;
    let current = true;
    const asked = ownSite
      ? pageAPI.previewLink(previewId, ownSite).then((res) => ({ url: res.data.data.url }))
      : pageAPI.preview(previewId).then((res) => ({ html: res.data }));
    asked
      .catch(() => ({}))
      .then(({ html, url }) => {
        if (!current) return;
        const ok = ownSite ? typeof url === 'string' : typeof html === 'string' && html !== '';
        setPreview({ id: previewId, html: ok ? html : null, url: ok ? url : null, failed: !ok });
      });
    return () => { current = false; };
  }, [previewId, previewAgain, ownSite, user?.cloud]);

  // Which types a page may hold depends on the theme that draws it, so the
  // list is fetched again when the template changes. The template is typed
  // by hand, so wait until it settles; a name that is not a template yet
  // keeps the list that was last good.
  const template = page ? (page.template || 'default') : null;
  useEffect(() => {
    if (!template) return undefined;
    let current = true;
    const timer = window.setTimeout(() => {
      sectionTypeAPI.list(template)
        .then((res) => { if (current) setSectionTypes(res.data.data.types); })
        .catch((error) => {
          if (error.response?.status !== 422) console.error('Could not load the section types:', error);
        });
    }, 300);
    return () => { current = false; window.clearTimeout(timer); };
  }, [template]);

  // ── Load ────────────────────────────────────────────────
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        setLoading(true);

        if (isNew) {
          // A new page starts with a hero, made from the types it may hold.
          const types = (await sectionTypeAPI.list('default')).data.data.types;
          const hero = createSection('hero', types);
          if (active) {
            setSectionTypes(types);
            setPage({ title: 'Untitled page', slug: '', status: 'draft', template: 'default', is_homepage: false, excerpt: '', content: '', seo: {}, sections: [hero] });
            setSelectedUid(hero._uid);
          }
        } else {
          const res = await pageAPI.get(id);
          const data = res.data.data;
          if (active) {
            const sections = withUids(data.sections);
            renderedShape.current = shapeOf(sections);
            setSavedHomepage(!!data.is_homepage);
            setPage({ ...data, seo: data.seo || {}, sections });
            setSelectedUid(sections[0]?._uid || null);
          }
        }
      } catch (e) {
        console.error(e);
        toast.add({ type: 'error', title: 'Could not load this page' });
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [id, isNew]);

  useEffect(() => {
    let active = true;
    pageAPI.list({ per_page: 100 })
      .then((response) => {
        if (active) setEditablePages(response.data.data || []);
      })
      .catch((error) => console.error('Could not load editable navigation targets:', error));
    return () => { active = false; };
  }, []);

  // ── Mutators (all mark the page dirty) ──────────────────
  const mutate = useCallback((fn) => {
    setPage((prev) => (prev ? fn(prev) : prev));
    setDirty(true);
  }, []);

  const updatePage = (patch) => mutate((p) => ({ ...p, ...patch }));
  const updateSeo = (patch) => mutate((p) => ({ ...p, seo: { ...(p.seo || {}), ...patch } }));

  const updateSection = (uid, patch) =>
    mutate((p) => ({ ...p, sections: p.sections.map((s) => (s._uid === uid ? { ...s, ...patch } : s)) }));

  const updateData = (uid, data) =>
    mutate((p) => ({ ...p, sections: p.sections.map((s) => (s._uid === uid ? { ...s, data } : s)) }));

  const updatePreviewField = (uid, field, value) => {
    if (field === 'title' || field === 'content') {
      updateSection(uid, { [field]: value });
      return;
    }
    if (!field.startsWith('data.')) return;
    mutate((p) => ({
      ...p,
      sections: p.sections.map((section) => section._uid === uid
        ? { ...section, data: setPath(section.data, field.slice(5), value) }
        : section),
    }));
  };

  // A link on the page to another page opens that page here.
  const openPage = async (pageId) => {
    if (String(pageId) === String(id)) return;
    if (dirty && !(await confirm({ title: 'Discard your changes?', message: 'Some changes are not saved yet. Leaving now loses them.', confirmLabel: 'Discard', cancelLabel: 'Keep editing', danger: true }))) return;
    navigate(`/dashboard/pages/${pageId}/edit`);
  };

  const addSection = (type) => {
    const s = createSection(type, sectionTypes);
    mutate((p) => ({ ...p, sections: [...p.sections, s] }));
    setSelectedUid(s._uid);
  };

  const removeSection = (uid) =>
    mutate((p) => {
      const sections = p.sections.filter((s) => s._uid !== uid);
      if (uid === selectedUid) setSelectedUid(sections[0]?._uid || null);
      return { ...p, sections };
    });

  const moveSection = (uid, dir) =>
    mutate((p) => {
      const idx = p.sections.findIndex((s) => s._uid === uid);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= p.sections.length) return p;
      const sections = [...p.sections];
      [sections[idx], sections[target]] = [sections[target], sections[idx]];
      return { ...p, sections };
    });

  /** Regenerate the static site so the saved changes go live. */
  const runPublish = useCallback(async () => {
    setPublishing(true);
    try {
      await siteAPI.build();
      setPreviewRevision(Date.now());
      // Let the Publish button refresh its "pending changes" state.
      window.dispatchEvent(new Event('tuxcms:published'));
      flashDone('Published');
    } catch (e) {
      toast.add({ type: 'error', title: apiErrorMessage(e, 'Saved, but publishing failed') });
    } finally {
      setPublishing(false);
    }
  }, [flashDone]);

  // ── Save ────────────────────────────────────────────────
  /**
   * @param {{publish?: boolean}} options When publishing, a draft is promoted
   *   to published first — otherwise Publish would appear to do nothing,
   *   since the builder only writes published pages.
   */
  const save = useCallback(async ({ publish = false, silent = false } = {}) => {
    if (!page || saving) return;
    setSaving(true);

    const status = publish ? 'published' : (page.status || 'draft');

    try {
      const payload = {
        title: page.title,
        slug: page.slug || undefined,
        content: page.content ?? '',
        excerpt: page.excerpt ?? '',
        template: page.template || 'default',
        status,
        is_homepage: !!page.is_homepage,
        show_in_nav: page.show_in_nav !== false,
        nav_label: page.nav_label || null,
        sections: page.sections.map((s, i) => ({
          // Sending the id lets the server update rows in place, so section
          // ids stay stable and attached media isn't orphaned on every save.
          id: s.id ?? null,
          key: s.key || s.type,
          type: s.type,
          title: s.title ?? '',
          content: s.content ?? '',
          data: s.data || {},
          order: i,
          is_visible: s.is_visible !== false,
        })),
        seo: page.seo && Object.keys(page.seo).length ? page.seo : undefined,
      };

      if (isNew) {
        const res = await pageAPI.create(payload);
        if (!silent && !publish) flashDone('Saved');
        setDirty(false);
        setLastSavedAt(new Date());
        navigate(`/dashboard/pages/${res.data.data.id}/edit`, { replace: true });
      } else {
        const res = await pageAPI.update(id, payload);
        const data = res.data.data;
        const sections = keepUids(page.sections, data.sections);
        // A section added, removed, moved, hidden or shown only appears once
        // the preview is rendered again from what was just saved.
        if (shapeOf(sections) !== renderedShape.current) {
          renderedShape.current = shapeOf(sections);
          setPreviewRevision(Date.now());
        }
        // Preserve which section was selected across the reload by position.
        const prevIdx = page.sections.findIndex((s) => s._uid === selectedUid);
        setSavedHomepage(!!data.is_homepage);
        setPage({ ...data, seo: data.seo || {}, sections });
        setSelectedUid(sections[prevIdx]?._uid || sections[0]?._uid || null);
        setDirty(false);
        setLastSavedAt(new Date());
        if (!silent && !publish) flashDone('Saved');
      }

      // Only publish once the save actually succeeded.
      if (publish) {
        await runPublish();
        // The published page has just been rebuilt; show the fresh copy.
        setPreviewRevision(Date.now());
      }
    } catch (e) {
      console.error(e);
      toast.add({ type: 'error', title: apiErrorMessage(e, silent ? 'Autosave failed' : 'Save failed') });
    } finally {
      setSaving(false);
    }
  }, [page, saving, isNew, id, selectedUid, navigate, runPublish, flashDone]);

  // Cmd/Ctrl+S to save
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveRef.current();  // plain save; publishing is deliberate
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Debounced background save. Every successful update first captures the
  // previous server state as a revision, so autosave never removes recovery.
  useEffect(() => {
    if (!dirty || isNew || saving || publishing) return undefined;
    const timer = window.setTimeout(() => saveRef.current({ silent: true }), 3000);
    return () => window.clearTimeout(timer);
  }, [page, dirty, isNew, saving, publishing]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    const onBeforeUnload = (e) => {
      if (dirty) { e.preventDefault(); e.returnValue = ''; }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  if (loading) {
    return (
      <div className="flex h-dvh items-center justify-center bg-[var(--color-paper)]">
        <Spinner className="size-8 text-[var(--color-muted)]" />
      </div>
    );
  }
  if (!page) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-4 bg-[var(--color-paper)]">
        <p className="text-[var(--color-muted)]">Page not found.</p>
        <Button variant="outline" onClick={() => navigate('/dashboard/pages')}>Back to pages</Button>
      </div>
    );
  }

  const selected = page.sections.find((s) => s._uid === selectedUid) || null;
  const canvasWidth = device === 'mobile' ? 'max-w-[420px]' : 'max-w-[1100px]';
  // Resting: this page is live and nothing is waiting, so Publish steps back
  // to a quiet grey. It is not dimmed, which would read as broken.
  const resting = publisher && !dirty && nothingToPublish && page.status === 'published' && !done && !saving && !publishing;

  return (
    <div className="flex h-dvh flex-col bg-[var(--color-paper)]">
      {/* Top bar */}
      <header className="flex min-h-16 shrink-0 items-center gap-3 border-b border-[var(--color-rule-2)] bg-[var(--color-paper)] px-3 sm:px-4">
        <button
          onClick={async () => {
            if (dirty && !(await confirm({ title: 'Discard your changes?', message: 'Some changes are not saved yet. Leaving now loses them.', confirmLabel: 'Discard', cancelLabel: 'Keep editing', danger: true }))) return;
            navigate('/dashboard/pages');
          }}
          className="icon-button"
          aria-label="Back to pages"
          title="Back to pages"
        >
          <ArrowLeft className="h-5 w-5" weight="bold" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="min-w-0 truncate font-semibold text-[var(--color-ink)]">{page.title || 'Untitled'}</span>
            {/* On a phone the badge would leave the title one letter of room,
                so the status moves to the line below. */}
            <Badge className="hidden sm:inline-flex" variant={page.status === 'published' ? 'published' : 'draft'}>{page.status || 'draft'}</Badge>
            {dirty && <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--color-warn)]" title="Unsaved changes" />}
          </div>
          <div className="text-xs text-[var(--color-muted)] truncate">
            {publishing
              ? 'Publishing to the live site…'
              : saving
                ? 'Saving changes…'
                : lastSavedAt
                  ? `Saved ${lastSavedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                  : <><span className="capitalize sm:hidden">{page.status || 'draft'} · </span>{page.is_homepage ? '/' : `/${page.slug || '…'}`}</>}
          </div>
        </div>

        <div className="ml-auto flex items-center gap-2">
          {!isNew && (
            <button className="icon-button" type="button" onClick={() => setHistoryOpen(true)} title="Page history" aria-label="Page history">
              <ClockCounterClockwise className="h-5 w-5" />
            </button>
          )}
          <div className="hidden items-center rounded-md border border-[var(--color-rule-2)] p-0.5 sm:flex">
            <button
              onClick={() => setDevice('desktop')}
              className={`icon-button relative min-h-9 min-w-9 pointer-coarse:min-h-11 pointer-coarse:min-w-11 ${device === 'desktop' ? 'text-[var(--color-ink)]' : 'text-[var(--color-muted)]'}`}
              title="Desktop"
              aria-label="Preview on desktop"
              aria-pressed={device === 'desktop'}
            >
              {device === 'desktop' && (
                <Motion.span
                  layoutId="preview-device"
                  className="absolute inset-0 rounded-[inherit] bg-[var(--color-paper-3)]"
                  transition={{ type: 'spring', stiffness: 420, damping: 38 }}
                />
              )}
              <Monitor className="relative h-4 w-4" />
            </button>
            <button
              onClick={() => setDevice('mobile')}
              className={`icon-button relative min-h-9 min-w-9 pointer-coarse:min-h-11 pointer-coarse:min-w-11 ${device === 'mobile' ? 'text-[var(--color-ink)]' : 'text-[var(--color-muted)]'}`}
              title="Mobile"
              aria-label="Preview on mobile"
              aria-pressed={device === 'mobile'}
            >
              {device === 'mobile' && (
                <Motion.span
                  layoutId="preview-device"
                  className="absolute inset-0 rounded-[inherit] bg-[var(--color-paper-3)]"
                  transition={{ type: 'spring', stiffness: 420, damping: 38 }}
                />
              )}
              <DeviceMobile className="relative h-4 w-4" />
            </button>
          </div>
          {/* One action: save, then regenerate the static site. A draft is
              promoted to published, since "publish" should mean the page
              actually appears on the site. ⌘S still saves without publishing,
              for work you're not ready to make live. */}
          {!isNew && <PreviewOnSite kind="page" id={id} />}
          <DoneNote className="max-w-[22rem]">{note}</DoneNote>
          <Button
            size="sm"
            variant={resting ? 'secondary' : 'default'}
            className={resting ? 'cursor-default text-[var(--color-ink-2)] disabled:opacity-100' : 'disabled:cursor-progress disabled:opacity-100'}
            onClick={() => save({ publish: publisher })}
            title={
              !publisher
                ? 'Save your changes for an editor or admin to publish'
                : page.status === 'published'
                  ? 'Save and update the live site'
                  : 'Save, publish this page, and update the live site'
            }
            disabled={saving || publishing || resting}
          >
            <ActionLabel
              icon={publisher ? GlobeHemisphereWest : FloppyDisk}
              label={publisher ? 'Publish' : 'Save'}
              busy={saving || publishing}
              busyLabel={publisher ? 'Publish' : 'Saving…'}
              done={done}
              doneWords={publisher ? ['Published', 'Saved'] : ['Saved']}
              onAccent={!resting}
            />
          </Button>
        </div>
      </header>

      {/* Body: preview + inspector */}
      <div className="flex min-h-0 flex-1">
        <main className="flex-1 overflow-hidden p-3 sm:p-4">
          <div className={`mx-auto h-full ${canvasWidth} transition-[max-width] duration-200`}>
            <div className="h-full overflow-hidden rounded-lg border border-[var(--color-rule-2)] bg-[var(--color-paper)] text-[var(--color-ink)] shadow-[0_4px_12px_oklch(14.5%_0_0_/_0.06)]">
              {page.sections.length === 0 && (
                <div className="py-24 text-center text-[var(--color-muted)]">
                  <p className="mb-3">This page has no sections yet.</p>
                  <p className="text-sm">Use <span className="font-medium text-[var(--color-muted)]">Add</span> in the Page panel to start building.</p>
                </div>
              )}
              {isNew ? (
                // A page is rendered from what is saved, so a new one has
                // nothing to show until its first save.
                <div className="flex h-full min-h-64 flex-col items-center justify-center gap-3 p-8 text-center">
                  <p className="font-medium text-[var(--color-ink)]">The page appears here once it is saved.</p>
                  <p className="max-w-sm text-sm text-[var(--color-muted)]">Give it a title in the panel, then save it to start editing it on the site.</p>
                  <Button onClick={() => saveRef.current()} disabled={saving}>{saving && <Spinner data-icon="inline-start" />}Save page</Button>
                </div>
              ) : user?.cloud && !ownSite ? (
                // Nothing here can draw the customer's own site without its address.
                <div className="flex h-full min-h-64 flex-col items-center justify-center gap-3 p-8 text-center">
                  <p className="font-medium text-[var(--color-ink)]">Add your site's address to see this page here.</p>
                  <p className="max-w-sm text-sm text-[var(--color-muted)]">TuxCMS shows the page on your own site. Save its address under API &amp; webhooks, and give the site its preview key.</p>
                  <Button variant="outline" onClick={() => navigate('/dashboard/api')}>Open API &amp; webhooks</Button>
                </div>
              ) : preview.id !== page.id
                // Still fetching this page's render.
                ? <div className="flex h-full min-h-64 items-center justify-center"><Spinner className="size-6 text-[var(--color-muted)]" /></div>
                : preview.failed ? (
                  <div role="alert" className="flex h-full min-h-64 flex-col items-center justify-center gap-3 p-8 text-center">
                    <p className="font-medium text-[var(--color-ink)]">The page could not be shown.</p>
                    <p className="max-w-sm text-sm text-[var(--color-muted)]">Your changes are safe. The panel still edits everything on the page.</p>
                    <Button variant="outline" onClick={() => { setPreviewRevision(Date.now()); setPreviewRetry(Date.now()); }}>Try again</Button>
                  </div>
                ) : ownSite ? (
                  <RemotePreview
                    url={preview.url}
                    site={ownSite}
                    title={page.title}
                    sections={page.sections}
                    mobile={device === 'mobile'}
                    revision={previewRevision}
                    scrollTarget={scrollTarget}
                    onSelect={setSelectedUid}
                    onFocusField={(uid, path) => {
                      setSelectedUid(uid);
                      setFieldFocus({ path, at: Date.now() });
                    }}
                    pages={editablePages}
                    onEdit={updatePreviewField}
                    onImageEdit={(target) => setImageEdit({ target, element: null })}
                    onPageNavigate={openPage}
                  />
                ) : <SitePreview
                    revision={previewRevision}
                    html={preview.html}
                    mobile={device === 'mobile'}
                    sections={page.sections}
                    pages={editablePages}
                    onEdit={updatePreviewField}
                    scrollTarget={scrollTarget}
                    onSelect={setSelectedUid}
                    onImageEdit={(target, element) => setImageEdit({ target, element })}
                    onPageNavigate={openPage}
                  />}
            </div>
          </div>
        </main>

        <Inspector
          page={page}
          selected={selected}
          sectionTypes={sectionTypes}
          savedHomepage={savedHomepage}
          updatePage={updatePage}
          updateSeo={updateSeo}
          updateSection={updateSection}
          updateData={updateData}
          addSection={addSection}
          removeSection={removeSection}
          moveSection={moveSection}
          selectSection={pickSection}
          fieldFocus={fieldFocus}
          site={ownSite}
        />
      </div>

      <MediaPicker
        isOpen={!!imageEdit}
        currentUrl={imageEdit?.target.url}
        currentAlt={imageEdit?.target.alt}
        site={ownSite}
        onClose={() => setImageEdit(null)}
        onSelect={(url, alt) => {
          const target = imageEdit?.target;
          if (!target) return;
          updatePreviewField(target.sectionUid, target.field, url);
          if (target.altField) updatePreviewField(target.sectionUid, target.altField, alt);
          if (imageEdit.element) {
            imageEdit.element.removeAttribute('srcset');
            imageEdit.element.src = url;
            imageEdit.element.alt = alt;
          }
          setImageEdit(null);
        }}
      />
      <RevisionHistory
        isOpen={historyOpen}
        pageId={id}
        onClose={() => setHistoryOpen(false)}
        onRestore={(snapshot) => {
          const sections = withUids(snapshot.sections || []);
          setPage((current) => ({ ...current, ...snapshot, sections, seo: snapshot.seo || {} }));
          setSelectedUid(sections[0]?._uid || null);
          setDirty(true);
          setHistoryOpen(false);
          flashNote('Earlier version restored. Review it, then publish.', 6000);
        }}
      />
    </div>
  );
}
