import { openOnRowClick } from '../lib/rowOpen';
import { useCallback, useEffect, useState } from 'react';
import SelectField from '@/components/ui/SelectField';
import { Input } from '@/components/shadcn/input';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from '@/components/shadcn/toast';
import { DoneNote } from '../components/ui/Done';
import { useDone } from '../lib/useDone';
import { IconBlog, PencilSimple, Plus, Trash } from '../lib/icons';
import { postAPI, postTagAPI, apiErrorMessage } from '../lib/api';
import { Button } from '@/components/shadcn/button';
import FilterPills from '../components/ui/FilterPills';
import { Badge } from '@/components/shadcn/badge';
import { ListSkeleton } from '../components/ui/Skeleton';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/shadcn/alert-dialog';
import { Card } from '@/components/shadcn/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/shadcn/table';
import ViewSwitch from '../components/ui/ViewSwitch';
import TagManager from '../components/editor/TagManager';
import AuthorManager from '../components/editor/AuthorManager';
import { useSavedView } from '../lib/useSavedView';
import { showDate } from '../lib/dates';

const FILTERS = [
  { value: '', label: 'All' },
  { value: 'published', label: 'Published' },
  { value: 'draft', label: 'Drafts' },
];

const day = (iso) => showDate(iso);

const statusOf = (post) => {
  if (post.status === 'published') return { variant: 'published', label: 'Published', when: day(post.published_at) };
  return { variant: 'draft', label: 'Draft', when: `Edited ${day(post.updated_at)}` };
};

export default function Blog() {
  const navigate = useNavigate();
  const [posts, setPosts] = useState([]);
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [deleting, setDeleting] = useState(null);
  const [done, flash] = useDone();
  const [tag, setTag] = useState('');
  const [tags, setTags] = useState([]);
  const [view, chooseView] = useSavedView('tux_blog_view');
  const [managingTags, setManagingTags] = useState(false);
  const [managingAuthors, setManagingAuthors] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const response = await postAPI.list({ status: status || undefined, tag: tag || undefined, search: search.trim() || undefined, page, per_page: 12 });
      setPosts(response.data.data || []);
      setMeta(response.data.meta || { current_page: 1, last_page: 1, total: 0 });
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not load posts') });
    } finally {
      setLoading(false);
    }
  }, [status, tag, search, page]);

  const loadTags = useCallback(() => {
    postTagAPI.list().then((response) => setTags(response.data.data || [])).catch(() => { /* filtering by tag is optional */ });
  }, []);

  useEffect(() => { loadTags(); }, [loadTags]);

  // Typing in the search box waits a moment before asking the server.
  useEffect(() => {
    const timer = setTimeout(load, search ? 250 : 0);
    return () => clearTimeout(timer);
  }, [load, search]);

  const remove = async () => {
    try {
      await postAPI.delete(deleting.id);
      flash('Post deleted');
      setDeleting(null);
      await load();
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not delete post') });
    }
  };

  const filtered = Boolean(status || tag || search.trim());

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-heading">Blog</h1>
          <p className="page-deck">Write posts, keep them as drafts, then publish them to the blog on your website.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DoneNote className="mr-1">{done}</DoneNote>
          <Button variant="outline" onClick={() => setManagingAuthors(true)}>Authors</Button>
          <Button variant="outline" onClick={() => setManagingTags(true)}>Tags</Button>
          <Button onClick={() => navigate('/dashboard/blog/create')}><Plus className="h-4 w-4" weight="bold" />New post</Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <FilterPills
          id="post-filter"
          label="Filter posts"
          options={FILTERS}
          value={status}
          onChange={(value) => { setStatus(value); setPage(1); }}
        />
        {tags.length > 0 && (
          <SelectField
            className="min-h-9 w-full pointer-coarse:min-h-11 sm:ml-auto sm:w-48"
            value={tag}
            onValueChange={(chosen) => { setTag(chosen); setPage(1); }}
            aria-label="Filter by tag"
            options={[
              { value: '', label: 'All tags' },
              ...tags.map((option) => ({ value: option.slug, label: `${option.name} (${option.posts_count})` })),
            ]}
          />
        )}
        <Input
          type="search"
          className={`min-h-9 w-full pointer-coarse:min-h-11 sm:w-72 ${tags.length > 0 ? '' : 'sm:ml-auto'}`}
          value={search}
          onChange={(event) => { setSearch(event.target.value); setPage(1); }}
          placeholder="Search posts"
          aria-label="Search posts"
        />
        <ViewSwitch view={view} onChange={chooseView} id="blog-view" />
      </div>

      {loading ? <ListSkeleton rows={5} /> : posts.length === 0 ? (
        <Card className="p-12 text-center">
          <IconBlog className="mx-auto h-9 w-9 text-[var(--color-muted)]" />
          <h2 className="mt-3 text-base font-semibold">{filtered ? 'No posts match' : 'No posts yet'}</h2>
          <p className="mt-2 text-sm text-[var(--color-muted)]">
            {filtered ? 'Try another filter or search.' : 'Write your first post. The blog appears on your website once one is published.'}
          </p>
        </Card>
      ) : view === 'gallery' ? (
        <ul className="grid gap-5 [grid-template-columns:repeat(auto-fill,minmax(max(17rem,calc((100%-3.75rem)/4)),1fr))]">
          {posts.map((post) => {
            const state = statusOf(post);
            const edit = `/dashboard/blog/${post.id}/edit`;
            return (
              <li key={post.id} className="work-surface flex flex-col overflow-hidden">
                <Link to={edit} aria-label={`Edit ${post.title}`} tabIndex={-1} className="block">
                  <PostThumb post={post} />
                </Link>
                <div className="flex flex-1 items-start justify-between gap-3 px-4 py-3">
                  <div className="flex min-h-full min-w-0 flex-col">
                    <Link to={edit} className="block truncate font-medium text-[var(--color-ink)] hover:underline">{post.title}</Link>
                    <div className="font-data mt-0.5 truncate text-xs text-[var(--color-muted)]">{post.path}</div>
                    <div className="mt-1.5 truncate text-xs text-[var(--color-ink-2)]">
                      {post.tags?.length ? post.tags.map((item) => item.name).join(', ') : <span className="text-[var(--color-muted)]">No tags</span>}
                    </div>
                    <div className="mt-auto flex items-center gap-2.5 pt-2.5">
                      <Badge variant={state.variant}>{state.label}</Badge>
                      <span className="truncate text-xs text-[var(--color-muted)]">{state.when}</span>
                    </div>
                  </div>
                  <Button variant="destructive-ghost" size="icon" aria-label={`Delete ${post.title}`} title="Delete" onClick={() => setDeleting(post)}>
                    <Trash className="h-4 w-4" />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Post</TableHead>
                <TableHead className="hidden md:table-cell">Tags</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden md:table-cell">Date</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {posts.map((post) => {
                const state = statusOf(post);
                return (
                  <TableRow key={post.id} {...openOnRowClick(() => navigate(`/dashboard/blog/${post.id}/edit`))}>
                    {/* On a phone this cell takes the room that is left and
                        cuts long text, so status and delete stay in view. */}
                    <TableCell className="w-full max-w-0 md:w-auto md:max-w-none">
                      <button className="block max-w-full truncate text-left font-semibold hover:underline pointer-coarse:-my-3 pointer-coarse:py-3" onClick={() => navigate(`/dashboard/blog/${post.id}/edit`)}>{post.title}</button>
                      <div className="font-data mt-1 truncate text-[var(--color-muted)]">{post.path}</div>
                    </TableCell>
                    <TableCell className="hidden text-[var(--color-ink-2)] md:table-cell">{post.tags?.length ? post.tags.map((item) => item.name).join(', ') : <span className="text-[var(--color-muted)]">None</span>}</TableCell>
                    <TableCell><Badge variant={state.variant}>{state.label}</Badge></TableCell>
                    <TableCell className="hidden whitespace-nowrap text-[var(--color-ink-2)] md:table-cell">{state.when}</TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button className="hidden md:inline-flex" variant="ghost" size="icon" aria-label={`Edit ${post.title}`} title="Edit" onClick={() => navigate(`/dashboard/blog/${post.id}/edit`)}><PencilSimple className="h-4 w-4" /></Button>
                        <Button variant="destructive-ghost" size="icon" aria-label={`Delete ${post.title}`} title="Delete" onClick={() => setDeleting(post)}><Trash className="h-4 w-4" /></Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}

      {meta.last_page > 1 && (
        <div className="flex items-center justify-between gap-4 text-sm text-[var(--color-muted)]">
          <span>Page {meta.current_page} of {meta.last_page}</span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={meta.current_page <= 1} onClick={() => setPage((n) => n - 1)}>Newer</Button>
            <Button variant="outline" size="sm" disabled={meta.current_page >= meta.last_page} onClick={() => setPage((n) => n + 1)}>Older</Button>
          </div>
        </div>
      )}

      <AlertDialog open={!!deleting} onOpenChange={(open) => { if (!open) setDeleting(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this post?</AlertDialogTitle>
            <AlertDialogDescription>
              “{deleting?.title}” will be removed. If it is on your website, it comes off the next time the site is published.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={remove}>Delete post</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AuthorManager isOpen={managingAuthors} onClose={() => setManagingAuthors(false)} onChanged={load} />

      <TagManager
        isOpen={managingTags}
        onClose={() => setManagingTags(false)}
        onChanged={() => {
          loadTags();
          // A tag being filtered on may have gone or changed its address.
          setTag('');
          load();
        }}
      />
    </div>
  );
}

/**
 * A post's picture for the gallery: its cover, or, without one, its title set
 * large in the same place, so every card in a row keeps the same shape.
 */
function PostThumb({ post }) {
  return (
    <div className="relative aspect-[16/10] overflow-hidden bg-[var(--color-paper-3)]">
      {post.cover_image ? (
        <img src={post.cover_image} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div className="absolute inset-0 grid place-items-center p-5 text-center">
          <div className="line-clamp-3 text-xl font-semibold tracking-[-0.03em] text-[var(--color-ink-2)]">{post.title}</div>
        </div>
      )}
    </div>
  );
}
