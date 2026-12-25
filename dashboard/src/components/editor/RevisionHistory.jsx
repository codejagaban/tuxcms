import { useEffect, useState } from 'react';
import { ArrowCounterClockwise, ClockCounterClockwise } from '../../lib/icons';
import { toast } from '@/components/shadcn/toast';
import { pageAPI, postAPI } from '../../lib/api';
import { Button } from '@/components/shadcn/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/shadcn/dialog';
import { Spinner } from '@/components/shadcn/spinner';
import { showDateTime } from '../../lib/dates';

const KINDS = {
  page: { load: (id) => pageAPI.revisions(id), title: 'Page history', untitled: 'Untitled page' },
  post: { load: (id) => postAPI.revisions(id), title: 'Post history', untitled: 'Untitled post' },
};

/** The earlier saved states of a page or a post (`kind`), to restore one. */
export default function RevisionHistory({ isOpen, kind = 'page', pageId, onClose, onRestore }) {
  const subject = KINDS[kind];
  const [revisions, setRevisions] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || !pageId) return;
    let active = true;
    subject.load(pageId)
      .then((response) => { if (active) setRevisions(response.data.data || []); })
      .catch(() => toast.add({ type: 'error', title: `Could not load the ${kind} history` }))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
    // subject follows kind.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, kind, pageId]);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent className="max-w-2xl">
      <DialogHeader>
        <div>
          <DialogTitle>{subject.title}</DialogTitle>
          <DialogDescription>Restore a previous saved state, then publish when it looks right.</DialogDescription>
        </div>
      </DialogHeader>
      <DialogBody>
        {loading ? (
          <div className="flex min-h-48 items-center justify-center"><Spinner className="size-6 text-[var(--color-muted)]" /></div>
        ) : revisions.length ? (
          <ol className="divide-y divide-[var(--color-rule-2)]">
            {revisions.map((revision) => (
              <li key={revision.id} className="flex items-center gap-4 py-4">
                <ClockCounterClockwise className="h-5 w-5 shrink-0 text-[var(--color-muted)]" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[var(--color-ink)]">{revision.snapshot?.title || subject.untitled}</p>
                  <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                    {showDateTime(revision.created_at)} {revision.author ? `by ${revision.author}` : ''}
                  </p>
                </div>
                <Button type="button" size="sm" variant="outline" onClick={() => onRestore(revision.snapshot)}>
                  <ArrowCounterClockwise className="h-4 w-4" /> Restore
                </Button>
              </li>
            ))}
          </ol>
        ) : (
          <div className="py-14 text-center">
            <ClockCounterClockwise className="mx-auto h-7 w-7 text-[var(--color-muted)]" />
            <p className="mt-3 font-medium text-[var(--color-ink)]">No earlier versions yet</p>
            <DialogDescription>{`History appears after this ${kind} has been changed and saved.`}</DialogDescription>
          </div>
        )}
      </DialogBody>
      <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Close</Button></DialogFooter>
    </DialogContent></Dialog>
  );
}
