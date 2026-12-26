import { useEffect, useState } from 'react';
import { Input } from '@/components/shadcn/input';
import { toast } from '@/components/shadcn/toast';
import { PencilSimple, Trash } from '../../lib/icons';
import { postTagAPI, apiErrorMessage } from '../../lib/api';
import { Button } from '@/components/shadcn/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/shadcn/dialog';
import { ListSkeleton } from '../ui/Skeleton';
import { useConfirm } from '../../lib/confirm';
import { DoneNote } from '../ui/Done';
import { useDone } from '../../lib/useDone';

/**
 * The blog's tags, to rename or delete. Renaming one to the name of another
 * merges the two; deleting one takes it off its posts, which stay.
 * `onChanged` is told after every change, so the list behind can refresh.
 */
export default function TagManager({ isOpen, onClose, onChanged }) {
  const confirm = useConfirm();
  const [tags, setTags] = useState([]);
  const [loading, setLoading] = useState(true);
  const [renaming, setRenaming] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, flash] = useDone();

  useEffect(() => {
    if (!isOpen) return undefined;
    let active = true;
    postTagAPI.list()
      .then((response) => { if (active) setTags(response.data.data || []); })
      .catch((error) => toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not load the tags') }))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isOpen]);

  const attempt = async (work, failure) => {
    setBusy(true);
    try {
      await work();
      setTags((await postTagAPI.list()).data.data || []);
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
    const tag = tags.find((item) => item.slug === renaming.slug);
    if (!name || name === tag?.name) { setRenaming(null); return; }

    const other = tags.find((item) => item.slug !== renaming.slug && item.name.toLowerCase() === name.toLowerCase());
    if (other && !(await confirm({
      title: `Merge into “${other.name}”?`,
      message: `“${other.name}” already exists. The posts tagged “${tag.name}” move to it.`,
      confirmLabel: 'Merge',
    }))) return;

    if (await attempt(() => postTagAPI.rename(renaming.slug, name), 'Could not rename the tag')) {
      setRenaming(null);
      flash(other ? `Merged into “${other.name}”` : 'Tag renamed');
    }
  };

  const remove = async (tag) => {
    const posts = tag.posts_count === 1 ? 'Its post stays' : `Its ${tag.posts_count} posts stay`;
    if (!(await confirm({ title: `Delete the tag “${tag.name}”?`, message: `${posts}, without it.`, confirmLabel: 'Delete', danger: true }))) return;
    if (await attempt(() => postTagAPI.delete(tag.slug), 'Could not delete the tag')) flash('Tag deleted');
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent className="max-w-lg">
      <DialogHeader>
        <div>
          <DialogTitle>Tags</DialogTitle>
          <DialogDescription>Rename a tag to fix it everywhere. Give it the name of another tag to merge the two.</DialogDescription>
        </div>
      </DialogHeader>
      <DialogBody>
        {loading ? <ListSkeleton rows={4} /> : tags.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--color-muted)]">No tags yet. Add them to a post as you write it.</p>
        ) : (
          <ul className="divide-y divide-[var(--color-rule-2)]" aria-label="Tags in use">
            {tags.map((tag) => (
              <li key={tag.slug} className="flex min-h-14 items-center gap-2 py-2">
                {renaming?.slug === tag.slug ? (
                  <form onSubmit={rename} className="flex flex-1 items-center gap-2">
                    <Input
                      autoFocus
                      value={renaming.name}
                      maxLength={50}
                      onChange={(event) => setRenaming({ ...renaming, name: event.target.value })}
                      onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); setRenaming(null); } }}
                      aria-label={`New name for ${tag.name}`}
                      className="min-h-9 flex-1 pointer-coarse:min-h-11"
                    />
                    <Button type="submit" size="sm" disabled={busy}>Save</Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => setRenaming(null)}>Cancel</Button>
                  </form>
                ) : (
                  <>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--color-ink)]">{tag.name}</span>
                    <span className="shrink-0 text-[0.8125rem] text-[var(--color-muted)]">{tag.posts_count} {tag.posts_count === 1 ? 'post' : 'posts'}</span>
                    <Button variant="ghost" size="icon" aria-label={`Rename ${tag.name}`} title="Rename" disabled={busy} onClick={() => setRenaming({ slug: tag.slug, name: tag.name })}>
                      <PencilSimple className="h-4 w-4" />
                    </Button>
                    <Button variant="destructive-ghost" size="icon" aria-label={`Delete ${tag.name}`} title="Delete" disabled={busy} onClick={() => remove(tag)}>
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
