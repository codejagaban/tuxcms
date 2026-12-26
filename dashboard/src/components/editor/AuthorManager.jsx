import { useEffect, useState } from 'react';
import { Input } from '@/components/shadcn/input';
import { toast } from '@/components/shadcn/toast';
import { PencilSimple, Trash } from '../../lib/icons';
import { postAuthorAPI, apiErrorMessage } from '../../lib/api';
import { Button } from '@/components/shadcn/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/shadcn/dialog';
import { ListSkeleton } from '../ui/Skeleton';
import { useConfirm } from '../../lib/confirm';
import { DoneNote } from '../ui/Done';
import { useDone } from '../../lib/useDone';

/**
 * The names blog posts are written under, to rename or remove. Renaming
 * changes the name on every post; removing one leaves its posts without an
 * author. `onChanged` is told after every change.
 */
export default function AuthorManager({ isOpen, onClose, onChanged }) {
  const confirm = useConfirm();
  const [authors, setAuthors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [renaming, setRenaming] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, flash] = useDone();

  useEffect(() => {
    if (!isOpen) return undefined;
    let active = true;
    postAuthorAPI.list()
      .then((response) => { if (active) setAuthors(response.data.data || []); })
      .catch((error) => toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not load the authors') }))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isOpen]);

  const attempt = async (work, failure) => {
    setBusy(true);
    try {
      await work();
      setAuthors((await postAuthorAPI.list()).data.data || []);
      onChanged?.();
      return true;
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, failure) });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const rename = async (event) => {
    event.preventDefault();
    const name = renaming.name.trim().replace(/\s+/g, ' ');
    const author = authors.find((item) => item.id === renaming.id);
    if (!name || name === author?.name) { setRenaming(null); return; }

    if (await attempt(() => postAuthorAPI.rename(renaming.id, name), 'Could not rename the author')) {
      setRenaming(null);
      flash('Author renamed');
    }
  };

  const remove = async (author) => {
    const posts = author.posts_count === 0 ? 'No posts carry their name.'
      : author.posts_count === 1 ? 'Their post stays, with no author.'
        : `Their ${author.posts_count} posts stay, with no author.`;
    if (!(await confirm({ title: `Remove “${author.name}” from the authors?`, message: posts, confirmLabel: 'Remove', danger: true }))) return;
    if (await attempt(() => postAuthorAPI.delete(author.id), 'Could not remove the author')) flash('Author removed');
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent className="max-w-lg">
      <DialogHeader>
        <div>
          <DialogTitle>Authors</DialogTitle>
          <DialogDescription>Rename an author to change the name on all their posts.</DialogDescription>
        </div>
      </DialogHeader>
      <DialogBody>
        {loading ? <ListSkeleton rows={4} /> : authors.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--color-muted)]">No authors yet. Add one from a post as you write it.</p>
        ) : (
          <ul className="divide-y divide-[var(--color-rule-2)]" aria-label="Authors">
            {authors.map((author) => (
              <li key={author.id} className="flex min-h-14 items-center gap-2 py-2">
                {renaming?.id === author.id ? (
                  <form onSubmit={rename} className="flex flex-1 items-center gap-2">
                    <Input
                      autoFocus
                      value={renaming.name}
                      maxLength={100}
                      onChange={(event) => setRenaming({ ...renaming, name: event.target.value })}
                      onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); setRenaming(null); } }}
                      aria-label={`New name for ${author.name}`}
                      className="min-h-9 flex-1 pointer-coarse:min-h-11"
                    />
                    <Button type="submit" size="sm" disabled={busy}>Save</Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => setRenaming(null)}>Cancel</Button>
                  </form>
                ) : (
                  <>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--color-ink)]">{author.name}</span>
                    <span className="shrink-0 text-[0.8125rem] text-[var(--color-muted)]">{author.posts_count} {author.posts_count === 1 ? 'post' : 'posts'}</span>
                    <Button variant="ghost" size="icon" aria-label={`Rename ${author.name}`} title="Rename" disabled={busy} onClick={() => setRenaming({ id: author.id, name: author.name })}>
                      <PencilSimple className="h-4 w-4" />
                    </Button>
                    <Button variant="destructive-ghost" size="icon" aria-label={`Remove ${author.name}`} title="Remove" disabled={busy} onClick={() => remove(author)}>
                      <Trash className="h-4 w-4" />
                    </Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </DialogBody>
      <DialogFooter>
        <DoneNote className="mr-auto">{done}</DoneNote>
        <Button type="button" variant="outline" onClick={onClose}>Done</Button>
      </DialogFooter>
    </DialogContent></Dialog>
  );
}
