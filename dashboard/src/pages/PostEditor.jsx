import { useEffect, useMemo, useRef, useState } from 'react';
import { Input } from '@/components/shadcn/input';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from '@/components/shadcn/toast';
import { ArrowLeft, ArrowUpRight, ClockCounterClockwise, DeviceMobile, Eye, EyeSlash, FloppyDisk, GlobeHemisphereWest, Image as ImageIcon, Monitor, PencilSimpleLine, Trash } from '../lib/icons';
import { postAPI, postAuthorAPI, postTagAPI, siteAPI, apiErrorMessage } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Button } from '@/components/shadcn/button';
import { ActionLabel, DoneNote } from '../components/ui/Done';
import { useDone } from '../lib/useDone';
import { Badge } from '@/components/shadcn/badge';
import { FormSkeleton } from '../components/ui/Skeleton';
import RichTextEditor from '../components/editor/RichTextEditor';
import MediaPicker from '../components/editor/MediaPicker';
import TagInput from '../components/editor/TagInput';
import AuthorPicker from '../components/editor/AuthorPicker';
import RevisionHistory from '../components/editor/RevisionHistory';
import ViewSwitch from '../components/ui/ViewSwitch';
import PreviewOnSite from '../components/editor/PreviewOnSite';
import DatePicker from '../components/ui/DatePicker';
import { dayOf } from '../lib/days';
import { useConfirm } from '../lib/confirm';
import { Textarea } from '@/components/shadcn/textarea';

const emptyPost = {
  title: '', slug: '', author_id: '', excerpt: '', body: '', cover_image: '', cover_image_alt: '',
  tags: [], status: 'draft', published_at: '', meta_title: '', meta_description: '',
};

const slugify = (value) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

const fromServer = (post) => ({
  ...emptyPost,
  ...Object.fromEntries(Object.keys(emptyPost).map((key) => [key, post[key] ?? ''])),
  tags: (post.tags || []).map((tag) => tag.name),
  published_at: dayOf(post.published_at),
});

const fieldLabel = 'text-sm font-medium text-[var(--color-ink-2)]';
const help = 'mt-1.5 text-[0.8125rem] leading-5 text-[var(--color-muted)]';

export default function PostEditor() {
  const confirm = useConfirm();
  // Only a role that may publish makes a post live or takes it down; anyone
  // else saves it as it stands, for an editor or admin to publish.
  const publisher = useAuth().can('publish site');
  const { id } = useParams();
  const navigate = useNavigate();
  const isNew = !id;

  const [form, setForm] = useState(emptyPost);
  const [saved, setSaved] = useState(emptyPost);
  const [live, setLive] = useState(null);
  const [loading, setLoading] = useState(!isNew);
  const [busy, setBusy] = useState('');
  // What each save button just did, shown in it, and a note beside them for
  // what needs a next step, like a restore.
  const [draftDone, flashDraft] = useDone();
  const [primaryDone, flashPrimary] = useDone();
  const [note, flashNote] = useDone();
  const [errors, setErrors] = useState({});
  const [slugEdited, setSlugEdited] = useState(!isNew);
  const [knownTags, setKnownTags] = useState([]);
  const [authors, setAuthors] = useState([]);
  const [pickingCover, setPickingCover] = useState(false);
  const [mode, setMode] = useState('write');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [autosaved, setAutosaved] = useState({ state: 'idle', at: null });
  // The post's id as soon as it exists, before the address catches up, and
  // the autosave under way, which a save the editor asks for waits on.
  const postId = useRef(id || null);
  const pending = useRef(null);
  const [device, setDevice] = useState(() => (window.innerWidth < 768 ? 'phone' : 'desktop'));
  const [preview, setPreview] = useState({ html: '', loading: false, failed: false });

  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(saved), [form, saved]);

  useEffect(() => {
    postTagAPI.list()
      .then((response) => setKnownTags(response.data.data || []))
      .catch(() => { /* the post can still be tagged by hand */ });
    postAuthorAPI.list()
      .then((response) => setAuthors(response.data.data || []))
      .catch(() => { /* a new author can still be added */ });
  }, []);

  /** Add a name to the authors, for the picker to choose it. */
  const addAuthor = async (name) => {
    try {
      const author = (await postAuthorAPI.create(name)).data.data;
      setAuthors((current) => (current.some((item) => item.id === author.id)
        ? current
        : [...current, author].sort((a, b) => a.name.localeCompare(b.name))));
      return author;
    } catch (failure) {
      toast.add({ type: 'error', title: apiErrorMessage(failure, 'Could not add the author') });
      return null;
    }
  };

  useEffect(() => {
    // A post this editor has just created is already in the form; loading it
    // again would replace what was typed since.
    if (isNew || (String(postId.current) === String(id) && !loading)) return;
    let cancelled = false;
    (async () => {
      try {
        const post = (await postAPI.get(id)).data.data;
        if (cancelled) return;
        setForm(fromServer(post)); setSaved(fromServer(post)); setLive(post);
      } catch {
        toast.add({ type: 'error', title: 'Could not load this post' });
        navigate('/dashboard/blog');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [id, isNew, navigate, loading]);

  // Leaving the tab with unsaved writing asks first.
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const set = (name, value) => setForm((current) => ({ ...current, [name]: value }));
  const change = (event) => set(event.target.name, event.target.value);

  const changeTitle = (event) => {
    const title = event.target.value;
    setForm((current) => ({ ...current, title, ...(slugEdited ? {} : { slug: slugify(title) }) }));
  };

  /** Save with the given status. Going live, or changing a live post, rebuilds the site. */
  const save = async (status) => {
    if (!form.title.trim()) { setErrors({ title: ['Give the post a title first.'] }); return; }

    setBusy(status === 'draft' ? 'draft' : 'publish');
    setErrors({});
    await pending.current;
    const payload = {
      ...form,
      title: form.title.trim(),
      // An address the editor did not choose is left to the server, which
      // makes one from the title that no other post has.
      slug: slugEdited ? form.slug : '',
      status,
      published_at: form.published_at || null,
    };

    try {
      const response = postId.current ? await postAPI.update(postId.current, payload) : await postAPI.create(payload);
      const post = response.data.data;
      postId.current = post.id;
      const wasLive = live?.status === 'published';
      setForm(fromServer(post)); setSaved(fromServer(post)); setLive(post); setSlugEdited(true);

      if (publisher && (status === 'published' || wasLive)) {
        try {
          await siteAPI.build();
          window.dispatchEvent(new Event('tuxcms:published'));
          if (status === 'published') flashPrimary(wasLive ? 'Updated' : 'Published');
          else flashDraft('Unpublished');
        } catch (error) {
          toast.add({ type: 'error', title: apiErrorMessage(error, 'Saved, but publishing failed') });
        }
      } else if (publisher) {
        flashDraft('Saved');
      } else {
        flashPrimary('Saved');
      }

      if (isNew) navigate(`/dashboard/blog/${post.id}/edit`, { replace: true });
    } catch (error) {
      setErrors(error.response?.data?.errors || {});
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not save the post') });
    } finally {
      setBusy('');
    }
  };

  // A draft saves itself a few seconds after the writing stops, and a new
  // one does once it has a title, so nothing written is lost. A published
  // post does not: a saved change would go live with the next build, so it
  // waits for Update.
  useEffect(() => {
    if (!dirty || busy || loading || live?.status === 'published' || !form.title.trim()) return undefined;
    const timer = setTimeout(() => {
      const sent = form;
      const payload = { ...sent, title: sent.title.trim(), slug: slugEdited ? sent.slug : '', status: 'draft', published_at: sent.published_at || null };
      setAutosaved((current) => ({ ...current, state: 'saving' }));
      pending.current = (postId.current
        ? postAPI.update(postId.current, { ...payload, autosave: true })
        : postAPI.create(payload))
        .then((response) => {
          const post = response.data.data;
          const first = !postId.current;
          postId.current = post.id;
          // What was sent is now saved. The server's own copy is not taken
          // back into the form, so nothing typed meanwhile is lost; only the
          // address it chose is.
          const kept = { ...sent, slug: post.slug };
          setSaved(kept);
          setForm((current) => ({ ...current, slug: post.slug }));
          setSlugEdited(true);
          setLive(post);
          setErrors({});
          setAutosaved({ state: 'saved', at: new Date() });
          if (first) navigate(`/dashboard/blog/${post.id}/edit`, { replace: true });
        })
        .catch((error) => {
          setErrors(error.response?.data?.errors || {});
          setAutosaved((current) => ({ ...current, state: 'failed' }));
        })
        .finally(() => { pending.current = null; });
    }, 2500);
    return () => clearTimeout(timer);
  }, [form, dirty, busy, loading, live, slugEdited, navigate]);

  // Preview draws the post as the site would, from the form as it is now,
  // so it shows unsaved writing too. It is fetched again each time it opens.
  useEffect(() => {
    if (mode !== 'preview') return undefined;
    let cancelled = false;
    setPreview((current) => ({ ...current, loading: true, failed: false }));
    postAPI.preview({
      ...form,
      id: isNew ? undefined : Number(id),
      published_at: form.published_at || null,
    })
      .then((response) => { if (!cancelled) setPreview({ html: response.data, loading: false, failed: false }); })
      .catch(() => { if (!cancelled) setPreview({ html: '', loading: false, failed: true }); });
    return () => { cancelled = true; };
    // Only opening the preview asks for it; edits are made in Write.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const leave = async () => {
    if (dirty && !(await confirm({ title: 'Discard your changes?', message: 'Some changes are not saved yet. Leaving now loses them.', confirmLabel: 'Discard', cancelLabel: 'Keep editing', danger: true }))) return;
    navigate('/dashboard/blog');
  };

  const isLive = live?.status === 'published';
  const primaryLabel = live?.status === 'published' ? 'Update' : 'Publish';
  const error = (name) => errors[name]?.[0];
  // A problem with one tag comes back as tags.2; show it under the field.
  const tagError = Object.entries(errors).find(([key]) => key === 'tags' || key.startsWith('tags.'))?.[1]?.[0];

  return (
    <div className="post-editor flex min-h-dvh flex-col bg-[var(--color-canvas)]">
      {/* On a phone the actions drop to a row of their own, so the title keeps its room. */}
      <header className="post-editor__bar sticky top-0 z-20 flex shrink-0 flex-wrap items-center gap-x-3 border-b border-[var(--color-rule-2)] bg-[var(--color-paper)] px-3 sm:px-4">
        <button onClick={leave} className="icon-button" aria-label="Back to the blog" title="Back to the blog">
          <ArrowLeft className="h-5 w-5" weight="bold" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate font-semibold text-[var(--color-ink)]">{form.title || 'Untitled post'}</span>
            <Badge variant={live?.status === 'published' ? 'published' : 'draft'}>{live?.status === 'published' ? 'Published' : 'Draft'}</Badge>
            {dirty && <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--color-warn)]" title="Unsaved changes" />}
          </div>
          <div className="flex min-w-0 items-center gap-2 text-[var(--color-muted)]">
            <span className="font-data truncate">/blog/{form.slug || '…'}/</span>
            <span className="shrink-0 text-xs" role="status" aria-live="polite">
              {autosaved.state === 'saving' && 'Saving…'}
              {autosaved.state === 'saved' && !dirty && `Saved at ${autosaved.at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`}
              {autosaved.state === 'failed' && <span className="text-[var(--color-danger)]">Not saved</span>}
            </span>
          </div>
        </div>
        <ViewSwitch
          id="post-mode"
          label="Editor mode"
          suffix=""
          view={mode}
          onChange={setMode}
          options={[['write', 'Write', PencilSimpleLine], ['preview', 'Preview', Eye]]}
        />
        <div className="flex w-full items-center justify-end gap-2 pb-2.5 sm:w-auto sm:pb-0">
          {!isNew && (
            <button type="button" className="icon-button" onClick={() => setHistoryOpen(true)} title="Post history" aria-label="Post history">
              <ClockCounterClockwise className="h-5 w-5" />
            </button>
          )}
          {isLive && (
            <a href={live.path} target="_blank" rel="noreferrer" className="hidden items-center gap-1.5 px-2 text-sm font-medium text-[var(--color-ink-2)] hover:text-[var(--color-ink)] sm:inline-flex">
              View post <ArrowUpRight className="h-4 w-4" />
            </a>
          )}
          <PreviewOnSite kind="post" id={live?.id} />
          <DoneNote className="max-w-[22rem]">{note}</DoneNote>
          {publisher ? (
            <>
              <Button variant="outline" disabled={!!busy || loading} onClick={() => save('draft')}>
                <ActionLabel
                  icon={live?.status === 'published' ? EyeSlash : FloppyDisk}
                  label={live?.status === 'published' ? 'Unpublish' : 'Save draft'}
                  busy={busy === 'draft'}
                  busyLabel="Saving…"
                  done={draftDone}
                  doneWords={['Saved', 'Unpublished']}
                />
              </Button>
              <Button disabled={!!busy || loading} onClick={() => save('published')}>
                <ActionLabel
                  icon={GlobeHemisphereWest}
                  label={primaryLabel}
                  busy={busy === 'publish'}
                  done={primaryDone}
                  doneWords={['Published', 'Updated']}
                  onAccent
                />
              </Button>
            </>
          ) : (
            <Button disabled={!!busy || loading} title="Save your changes for an editor or admin to publish" onClick={() => save(live?.status || 'draft')}>
              <ActionLabel icon={FloppyDisk} label="Save" busy={!!busy} busyLabel="Saving…" done={primaryDone} doneWords={['Saved']} onAccent />
            </Button>
          )}
        </div>
      </header>

      {loading ? (
        <div className="mx-auto w-full max-w-3xl p-6"><FormSkeleton fields={4} /></div>
      ) : mode === 'preview' ? (
        <div className="flex flex-1 flex-col items-center gap-4 px-4 py-5 sm:px-6">
          <div className="flex w-full max-w-[84rem] items-center justify-between gap-3">
            <p className="text-sm text-[var(--color-muted)]">
              {live?.status === 'published' ? 'How the post will look once these changes are published.' : 'How the post will look on your website. Nothing here is public yet.'}
            </p>
            <ViewSwitch
              id="post-device"
              label="Preview width"
              suffix=" width"
              view={device}
              onChange={setDevice}
              options={[['desktop', 'Desktop', Monitor], ['phone', 'Phone', DeviceMobile]]}
            />
          </div>
          <div
            className={`post-preview relative min-h-[70vh] w-full flex-1 overflow-hidden rounded-[var(--radius-l)] border border-[var(--color-rule-2)] bg-[var(--color-paper)] ${device === 'phone' ? 'max-w-[400px]' : 'max-w-[84rem]'}`}
            aria-busy={preview.loading}
          >
            {preview.failed ? (
              <p className="p-8 text-center text-sm text-[var(--color-muted)]">The preview could not be drawn. Check your connection and open it again.</p>
            ) : (
              <iframe
                title="Post preview"
                srcDoc={preview.html}
                // A picture of the post: its links and the theme's scripts stay still.
                sandbox="allow-same-origin"
                className={`absolute inset-0 block h-full w-full border-0 bg-white transition-opacity duration-200 ${preview.loading ? 'opacity-40' : ''}`}
              />
            )}
          </div>
        </div>
      ) : (
        <div className="mx-auto grid w-full max-w-[84rem] flex-1 items-start gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-8 lg:py-8">
          <main className="min-w-0">
            <label htmlFor="post-title" className="sr-only">Post title</label>
            <textarea
              id="post-title"
              rows={1}
              value={form.title}
              onChange={changeTitle}
              onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }}
              placeholder="Post title"
              aria-invalid={error('title') ? 'true' : undefined}
              className="post-title w-full resize-none bg-transparent text-[2rem] font-semibold leading-[1.15] tracking-[-0.03em] text-[var(--color-ink)] outline-none placeholder:text-[var(--color-muted)] sm:text-[2.5rem]"
            />
            {error('title') && <p className="mt-1 text-sm font-medium text-[var(--color-danger)]">{error('title')}</p>}
            <div className="mt-5">
              <RichTextEditor value={form.body} onChange={(body) => set('body', body)} placeholder="Write your post…" />
            </div>
          </main>

          <aside className="space-y-4 lg:sticky lg:top-24" aria-label="Post details">
            <section className="work-surface space-y-4 p-5">
              <h2 className="text-base font-semibold">Publishing</h2>
              <div>
                <span className={fieldLabel}>Publish date</span>
                <div className="mt-1.5">
                  <DatePicker label="Publish date" value={form.published_at} onChange={(day) => set('published_at', day)} placeholder="When you publish" noFuture />
                </div>
                <p className={help}>
                  Leave empty to use the day you publish, or pick an earlier day to back-date it.
                </p>
              </div>
              <label className="block">
                <span className={fieldLabel}>Web address</span>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <span className="font-data shrink-0 text-[var(--color-muted)]">/blog/</span>
                  <Input
                    name="slug" value={form.slug} maxLength={255}
                    onChange={(event) => { setSlugEdited(true); set('slug', slugify(event.target.value.replace(/\s+/g, '-')) || event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '')); }}
                    aria-invalid={error('slug') ? 'true' : undefined}
                    className={`font-data min-w-0 ${error('slug') ? 'border-[var(--color-danger)]' : ''}`}
                  />
                </div>
                {error('slug')
                  ? <p className="mt-1.5 text-sm font-medium text-[var(--color-danger)]">{error('slug')}</p>
                  : !slugEdited && <p className={help}>Made from the title. If another post has it, a number is added.</p>}
              </label>
            </section>

            <section className="work-surface space-y-4 p-5">
              <h2 className="text-base font-semibold">Author</h2>
              <div>
                <AuthorPicker value={form.author_id} onChange={(authorId) => set('author_id', authorId)} authors={authors} onCreate={addAuthor} />
                <p className={help}>Shown on the post as the person who wrote it.</p>
                {error('author_id') && <p className="mt-1.5 text-sm font-medium text-[var(--color-danger)]">{error('author_id')}</p>}
              </div>
            </section>

            <section className="work-surface space-y-4 p-5">
              <h2 className="text-base font-semibold">Tags</h2>
              <div>
                <TagInput value={form.tags} onChange={(tags) => set('tags', tags)} suggestions={knownTags} />
                <p className={help}>Each tag gets its own page on the blog, listing the posts that carry it.</p>
                {tagError && <p className="mt-1.5 text-sm font-medium text-[var(--color-danger)]">{tagError}</p>}
              </div>
            </section>

            <section className="work-surface space-y-4 p-5">
              <h2 className="text-base font-semibold">Cover image</h2>
              {form.cover_image ? (
                <>
                  <img src={form.cover_image} alt="" className="aspect-[16/10] w-full rounded-[var(--radius-m)] object-cover" />
                  <label className="block">
                    <span className={fieldLabel}>Description</span>
                    <Input name="cover_image_alt" value={form.cover_image_alt} onChange={change} maxLength={255} className="mt-1.5" placeholder="What the picture shows" />
                    <p className={help}>Read aloud to people who cannot see the picture.</p>
                  </label>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setPickingCover(true)}>Change</Button>
                    <Button variant="destructive-outline" size="sm" onClick={() => setForm((current) => ({ ...current, cover_image: '', cover_image_alt: '' }))}><Trash className="h-4 w-4" />Remove</Button>
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setPickingCover(true)}
                  className="flex aspect-[16/10] w-full flex-col items-center justify-center gap-2 rounded-[var(--radius-m)] border border-dashed border-[var(--color-rule)] text-sm text-[var(--color-muted)] hover:bg-[var(--color-paper-2)] hover:text-[var(--color-ink)]"
                >
                  <ImageIcon className="h-6 w-6" />
                  Choose a cover image
                </button>
              )}
            </section>

            <section className="work-surface space-y-4 p-5">
              <h2 className="text-base font-semibold">Summary</h2>
              <label className="block">
                <span className={fieldLabel}>Excerpt</span>
                <Textarea name="excerpt" value={form.excerpt} onChange={change} maxLength={500} rows={3} className="mt-1.5" placeholder="One or two sentences about the post" />
                <p className={help}>Shown under the title in the blog listing. Left empty, one is written from the opening sentences when you publish.</p>
              </label>
            </section>

            <details className="work-surface p-5">
              <summary className="cursor-pointer text-base font-semibold">Search engines</summary>
              <div className="mt-4 space-y-4">
                <label className="block">
                  <span className={fieldLabel}>Search title</span>
                  <Input name="meta_title" value={form.meta_title} onChange={change} maxLength={255} className="mt-1.5" placeholder={form.title || 'Uses the post title'} />
                </label>
                <label className="block">
                  <span className={fieldLabel}>Search description</span>
                  <Textarea name="meta_description" value={form.meta_description} onChange={change} maxLength={500} rows={3} className="mt-1.5" placeholder="Uses the excerpt" />
                  <p className={help}>{form.meta_description.length} of about 160 characters.</p>
                </label>
              </div>
            </details>
          </aside>
        </div>
      )}

      <RevisionHistory
        kind="post"
        isOpen={historyOpen}
        pageId={isNew ? null : id}
        onClose={() => setHistoryOpen(false)}
        onRestore={(snapshot) => {
          // Back into the editor, unsaved: it is saved or published as usual.
          setForm((current) => ({
            ...fromServer({ ...snapshot, tags: (snapshot.tags || []).map((name) => ({ name })) }),
            status: current.status,
          }));
          setSlugEdited(true);
          setMode('write');
          setHistoryOpen(false);
          flashNote('Earlier version restored. Review it, then save.', 6000);
        }}
      />
      <MediaPicker
        isOpen={pickingCover}
        currentUrl={form.cover_image}
        currentAlt={form.cover_image_alt}
        onClose={() => setPickingCover(false)}
        onSelect={(url, alt) => {
          setForm((current) => ({ ...current, cover_image: url, cover_image_alt: alt || current.cover_image_alt }));
          setPickingCover(false);
        }}
      />
    </div>
  );
}
