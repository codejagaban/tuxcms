import { useCallback, useEffect, useRef, useState } from 'react';
import { DownloadSimple, EnvelopeSimple, FileText } from '../lib/icons';
import { toast } from '@/components/shadcn/toast';
import { DoneNote } from '../components/ui/Done';
import { useDone } from '../lib/useDone';
import { apiErrorMessage, jobApplicationAPI } from '../lib/api';
import { useConfirm } from '../lib/confirm';
import { Button } from '@/components/shadcn/button';
import { Spinner } from '@/components/shadcn/spinner';
import FilterPills from '../components/ui/FilterPills';
import InboxList from '../components/inbox/InboxList';
import { useInboxReads } from '../components/inbox/useInboxReads';
import InboxReader from '../components/inbox/InboxReader';
import MessageText from '../components/inbox/MessageText';
import { Card } from '@/components/shadcn/card';
import { ListSkeleton } from '../components/ui/Skeleton';

const dateTime = (value) => value
  ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : 'Not available';

export default function Applications() {
  const [applications, setApplications] = useState([]);
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [releasing, setReleasing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const confirm = useConfirm();
  const [done, flash] = useDone();
  // The messages ticked for deleting together, on this page.
  const [selected, setSelected] = useState([]);
  // The application open in the reading pane; the first one until another is picked.
  const [openId, setOpenId] = useState(null);
  const reader = useRef(null);
  const [downloading, setDownloading] = useState(null);
  const [held, setHeld] = useState(() => new URLSearchParams(window.location.search).has('held'));

  const load = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const response = await jobApplicationAPI.list({ page, per_page: 15, ...(held ? { held: 1 } : {}) });
      setApplications(response.data.data || []);
      setSelected([]);
      setMeta(response.data.meta || { current_page: 1, last_page: 1, total: 0 });
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not load applications') });
    } finally {
      setLoading(false);
    }
  }, [held]);

  useEffect(() => { load(); }, [load]);

  // The spam filter held this one by mistake: email it to the inbox after all.
  const release = async (application) => {
    setReleasing(application.id);
    try {
      const response = await jobApplicationAPI.release(application.id);
      const status = response.data.delivery_status;
      setApplications((items) => items.map((item) => (
        item.id === application.id ? { ...item, delivery_status: status, spam_reason: null } : item
      )));
      setMeta((current) => ({ ...current, held: Math.max((current.held || 1) - 1, 0) }));
      if (status === 'sent') flash(response.data.message, 4000);
      else toast.add({ type: 'error', title: response.data.message });
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not send this on') });
    } finally {
      setReleasing(null);
    }
  };

  const download = async (application) => {
    setDownloading(application.id);
    try {
      const response = await jobApplicationAPI.downloadCV(application.id);
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = application.cv_name || `application-${application.id}-cv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not download this CV') });
    } finally {
      setDownloading(null);
    }
  };

  // Gone for good, now: spam that was held, or one the filter let through.
  const remove = async (application) => {
    if (!(await confirm({
      title: 'Delete this application?',
      message: `From ${application.name}. It cannot be brought back.`,
      confirmLabel: 'Delete',
      danger: true,
    }))) return;
    setDeleting(application.id);
    try {
      await jobApplicationAPI.remove(application.id);
      setApplications((items) => items.filter((item) => item.id !== application.id));
      setMeta((current) => ({
        ...current,
        total: Math.max((current.total || 1) - 1, 0),
        held: application.delivery_status === 'spam' ? Math.max((current.held || 1) - 1, 0) : current.held,
      }));
      flash('Deleted.');
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not delete this application') });
    } finally {
      setDeleting(null);
    }
  };

  // Everything the spam filter is holding, without waiting the 30 days.
  const removeHeld = async () => {
    const count = meta.held || 0;
    if (!(await confirm({
      title: `Delete ${count} held ${count === 1 ? 'application' : 'applications'}?`,
      message: 'Everything the spam filter is holding goes now. It cannot be brought back.',
      confirmLabel: 'Delete all',
      danger: true,
    }))) return;
    setDeleting('held');
    try {
      const response = await jobApplicationAPI.removeHeld();
      flash(response.data.message, 4000);
      await load();
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not delete the held applications') });
    } finally {
      setDeleting(null);
    }
  };

  const toggle = (id) => setSelected((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]));

  // Delete every ticked message in one go.
  const removeSelected = async () => {
    const count = selected.length;
    if (!(await confirm({
      title: `Delete ${count} ${count === 1 ? 'application' : 'applications'}?`,
      message: 'They cannot be brought back.',
      confirmLabel: 'Delete',
      danger: true,
    }))) return;
    setDeleting('selected');
    try {
      const response = await jobApplicationAPI.removeMany(selected);
      flash(response.data.message, 4000);
      // Step back a page when this one is now empty.
      const emptied = count >= applications.length && meta.current_page > 1;
      await load(emptied ? meta.current_page - 1 : meta.current_page);
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not delete those applications') });
    } finally {
      setDeleting(null);
    }
  };

  // On a narrow screen the pane sits under the list, so bring it into view.
  const { markRead, markUnread, markAllRead, marking } = useInboxReads('applications', applications, setApplications);
  const open = (id) => {
    setOpenId(id);
    markRead(id);
    if (window.innerWidth < 1024) requestAnimationFrame(() => reader.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  const current = applications.find((item) => item.id === openId) || applications[0];
  const unreadHere = applications.filter((item) => item.unread).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-heading">Applications</h1>
        <p className="page-deck">Every careers submission is stored here, including applications whose notification email could not be delivered.</p>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <FilterPills
          id="application-filter"
          label="Filter applications"
          options={[{ value: false, label: 'All' }, { value: true, label: `Held as spam${meta.held > 0 ? ` (${meta.held})` : ''}` }]}
          value={held}
          onChange={setHeld}
        />
        <DoneNote>{done}</DoneNote>
      </div>

      {loading ? (
        <ListSkeleton rows={5} />
      ) : applications.length === 0 ? (
        <Card className="p-12 text-center">
          <EnvelopeSimple className="mx-auto h-9 w-9 text-[var(--color-muted)]" />
          <h2 className="mt-3 text-base font-semibold">No applications yet</h2>
          <p className="mt-2 text-sm text-[var(--color-muted)]">New submissions from the Careers page will appear here.</p>
        </Card>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)]">
          <InboxList
            items={applications}
            activeId={current?.id}
            onOpen={open}
            selected={selected}
            onToggle={toggle}
            onToggleAll={setSelected}
            noun="application"
            describe={(application) => ({
              title: application.name,
              preview: application.job?.title || 'Deleted role',
              flag: application.delivery_status === 'spam' ? 'Held as spam' : application.delivery_status === 'failed' ? 'Needs attention' : null,
            })}
            summary={`${meta.total} ${meta.total === 1 ? 'application' : 'applications'}${held ? ' held' : ''}`}
            actions={selected.length > 0 ? (
              <>
                <Button variant="destructive-outline" size="sm" onClick={removeSelected} disabled={deleting === 'selected'}>{(deleting === 'selected') && <Spinner data-icon="inline-start" />}Delete selected</Button>
                <Button variant="ghost" size="sm" onClick={() => setSelected([])}>Clear</Button>
              </>
            ) : held ? (meta.held > 0 && (
              <Button variant="destructive-outline" size="sm" onClick={removeHeld} disabled={deleting === 'held'}>{(deleting === 'held') && <Spinner data-icon="inline-start" />}Delete all held</Button>
            )) : unreadHere > 0 && (
              <Button variant="ghost" size="sm" onClick={markAllRead} disabled={marking}>{marking && <Spinner data-icon="inline-start" />}Mark all read</Button>
            )}
            meta={meta}
            onPage={load}
          />
          {current && (
            <InboxReader
              ref={reader}
              title={current.name}
              lines={[
                <>
                  <a className="hover:text-[var(--color-ink)]" href={`mailto:${current.email}`}>{current.email}</a>
                  {current.phone && <span> · {current.phone}</span>}
                </>,
                `${current.job?.title || 'Deleted role'} · ${dateTime(current.created_at)}${current.delivery_status === 'failed' ? ' · Needs attention' : ''}`,
              ]}
              note={current.spam_reason && (current.delivery_status === 'spam'
                ? `Held as spam: ${current.spam_reason}. Deleted on its own after 30 days.`
                : `Worth a check: ${current.spam_reason}.`)}
              actions={(
                <>
                  {current.delivery_status === 'spam' ? (
                    <Button variant="outline" size="sm" onClick={() => release(current)} disabled={releasing === current.id}>{(releasing === current.id) && <Spinner data-icon="inline-start" />}
                      Not spam, send it
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" onClick={() => { window.location.href = `mailto:${current.email}`; }}>
                      Reply by email
                    </Button>
                  )}
                  <Button variant="outline" size="sm" onClick={() => (current.unread ? markRead(current.id) : markUnread(current.id))}>
                    {current.unread ? 'Mark read' : 'Mark unread'}
                  </Button>
                  <Button
                    variant="destructive-outline"
                    size="sm"
                    aria-label={`Delete the application from ${current.name}`}
                    onClick={() => remove(current)} disabled={deleting === current.id}
                  >{(deleting === current.id) && <Spinner data-icon="inline-start" />}
                    Delete
                  </Button>
                </>
              )}
            >
              <MessageText text={current.cover_letter} empty="No cover letter." />
              <div className="mt-5">
                <Button variant="outline" size="sm" onClick={() => download(current)} disabled={downloading === current.id}>{(downloading === current.id) && <Spinner data-icon="inline-start" />}
                  {downloading !== current.id && <DownloadSimple className="h-4 w-4" weight="bold" />}
                  {current.cv_name || 'Download CV'}
                </Button>
              </div>
            </InboxReader>
          )}
        </div>
      )}

      <div className="flex items-start gap-3 text-sm text-[var(--color-muted)]">
        <FileText className="mt-0.5 h-4 w-4 shrink-0" />
        <p>CV files are private and can only be downloaded by a signed-in CMS user.</p>
      </div>
    </div>
  );
}
