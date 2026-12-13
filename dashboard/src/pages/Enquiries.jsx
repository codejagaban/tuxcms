import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { ChatText } from '../lib/icons';
import { toast } from '@/components/shadcn/toast';
import { DoneNote } from '../components/ui/Done';
import { useDone } from '../lib/useDone';
import { apiErrorMessage, enquiryAPI } from '../lib/api';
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

const label = (key) => key.replace(/_/g, ' ').replace(/^./, (letter) => letter.toUpperCase());

// One line to tell messages apart in the list: the message, else
// the first details the form sent.
const preview = (enquiry) => enquiry.message?.trim()
  || Object.values(enquiry.details || {}).map((value) => (Array.isArray(value) ? value.join(', ') : String(value))).join(' · ')
  || 'No message';

// The tabs: everything, one per kind of form this site has (its theme says
// which), and whatever the spam filter is holding.
const filtersFor = (kinds) => [
  { value: '', label: 'All' },
  ...kinds.map((kind) => ({ value: kind.value, label: kind.plural })),
  { value: 'held', label: 'Held as spam' },
];

export default function Enquiries() {
  const [enquiries, setEnquiries] = useState([]);
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [releasing, setReleasing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const confirm = useConfirm();
  const [done, flash] = useDone();
  // The messages ticked for deleting together, on this page.
  const [selected, setSelected] = useState([]);
  // The message open in the reading pane; the first one until another is picked.
  const [openId, setOpenId] = useState(null);
  const reader = useRef(null);
  const [type, setType] = useState(() => (new URLSearchParams(window.location.search).has('held') ? 'held' : ''));

  const load = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const response = await enquiryAPI.list({ page, per_page: 15, ...(type === 'held' ? { held: 1 } : type ? { type } : {}) });
      setEnquiries(response.data.data || []);
      setSelected([]);
      setMeta(response.data.meta || { current_page: 1, last_page: 1, total: 0 });
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not load enquiries') });
    } finally {
      setLoading(false);
    }
  }, [type]);

  useEffect(() => { load(); }, [load]);

  // The spam filter held this one by mistake: email it to the inbox after all.
  const release = async (enquiry) => {
    setReleasing(enquiry.id);
    try {
      const response = await enquiryAPI.release(enquiry.id);
      const status = response.data.delivery_status;
      setEnquiries((items) => items.map((item) => (
        item.id === enquiry.id ? { ...item, delivery_status: status, spam_reason: null } : item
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

  // Gone for good, now: spam that was held, or one the filter let through.
  const remove = async (enquiry) => {
    if (!(await confirm({
      title: 'Delete this enquiry?',
      message: `From ${enquiry.name}. It cannot be brought back.`,
      confirmLabel: 'Delete',
      danger: true,
    }))) return;
    setDeleting(enquiry.id);
    try {
      await enquiryAPI.remove(enquiry.id);
      setEnquiries((items) => items.filter((item) => item.id !== enquiry.id));
      setMeta((current) => ({
        ...current,
        total: Math.max((current.total || 1) - 1, 0),
        held: enquiry.delivery_status === 'spam' ? Math.max((current.held || 1) - 1, 0) : current.held,
      }));
      flash('Deleted.');
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not delete this enquiry') });
    } finally {
      setDeleting(null);
    }
  };

  // Everything the spam filter is holding, without waiting the 30 days.
  const removeHeld = async () => {
    const count = meta.held || 0;
    if (!(await confirm({
      title: `Delete ${count} held ${count === 1 ? 'enquiry' : 'enquiries'}?`,
      message: 'Everything the spam filter is holding goes now. It cannot be brought back.',
      confirmLabel: 'Delete all',
      danger: true,
    }))) return;
    setDeleting('held');
    try {
      const response = await enquiryAPI.removeHeld();
      flash(response.data.message, 4000);
      await load();
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not delete the held enquiries') });
    } finally {
      setDeleting(null);
    }
  };

  const toggle = (id) => setSelected((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]));

  // Delete every ticked message in one go.
  const removeSelected = async () => {
    const count = selected.length;
    if (!(await confirm({
      title: `Delete ${count} ${count === 1 ? 'enquiry' : 'enquiries'}?`,
      message: 'They cannot be brought back.',
      confirmLabel: 'Delete',
      danger: true,
    }))) return;
    setDeleting('selected');
    try {
      const response = await enquiryAPI.removeMany(selected);
      flash(response.data.message, 4000);
      // Step back a page when this one is now empty.
      const emptied = count >= enquiries.length && meta.current_page > 1;
      await load(emptied ? meta.current_page - 1 : meta.current_page);
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not delete those enquiries') });
    } finally {
      setDeleting(null);
    }
  };

  // On a narrow screen the pane sits under the list, so bring it into view.
  const { markRead, markUnread, markAllRead, marking } = useInboxReads('enquiries', enquiries, setEnquiries);
  const open = (id) => {
    setOpenId(id);
    markRead(id);
    if (window.innerWidth < 1024) requestAnimationFrame(() => reader.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  const current = enquiries.find((item) => item.id === openId) || enquiries[0];
  const unreadHere = enquiries.filter((item) => item.unread).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-heading">Enquiries</h1>
        <p className="page-deck">Messages sent through the website's forms. Everything is kept here, including enquiries whose notification email could not be delivered.</p>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <FilterPills
          id="enquiry-filter"
          label="Filter enquiries"
          options={filtersFor(meta.kinds || []).map((filter) => ({
            value: filter.value,
            label: `${filter.label}${filter.value === 'held' && meta.held > 0 ? ` (${meta.held})` : ''}`,
          }))}
          value={type}
          onChange={setType}
        />
        <DoneNote>{done}</DoneNote>
      </div>

      {loading ? (
        <ListSkeleton rows={5} />
      ) : enquiries.length === 0 ? (
        <Card className="p-12 text-center">
          <ChatText className="mx-auto h-9 w-9 text-[var(--color-muted)]" />
          <h2 className="mt-3 text-base font-semibold">Nothing here yet</h2>
          <p className="mt-2 text-sm text-[var(--color-muted)]">New submissions from the website forms will appear here.</p>
        </Card>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)]">
          <InboxList
            items={enquiries}
            activeId={current?.id}
            onOpen={open}
            selected={selected}
            onToggle={toggle}
            onToggleAll={setSelected}
            noun="enquiry"
            describe={(enquiry) => ({
              title: enquiry.name,
              preview: preview(enquiry),
              flag: enquiry.delivery_status === 'spam' ? 'Held as spam' : enquiry.delivery_status === 'failed' ? 'Not emailed' : null,
            })}
            summary={`${meta.total} ${meta.total === 1 ? 'enquiry' : 'enquiries'}${type === 'held' ? ' held' : ''}`}
            actions={selected.length > 0 ? (
              <>
                <Button variant="destructive-outline" size="sm" onClick={removeSelected} disabled={deleting === 'selected'}>{(deleting === 'selected') && <Spinner data-icon="inline-start" />}Delete selected</Button>
                <Button variant="ghost" size="sm" onClick={() => setSelected([])}>Clear</Button>
              </>
            ) : type === 'held' ? (meta.held > 0 && (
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
                  {[current.organisation, current.phone].filter(Boolean).map((part) => <span key={part}> · {part}</span>)}
                </>,
                `${current.type_label} · ${dateTime(current.created_at)}${current.delivery_status === 'failed' ? ' · Not emailed' : ''}`,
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
                    aria-label={`Delete the enquiry from ${current.name}`}
                    onClick={() => remove(current)} disabled={deleting === current.id}
                  >{(deleting === current.id) && <Spinner data-icon="inline-start" />}
                    Delete
                  </Button>
                </>
              )}
            >
              <MessageText text={current.message} />
              {Object.keys(current.details || {}).length > 0 && (
                <dl className="mt-5 grid gap-x-6 gap-y-1.5 text-[13px] sm:grid-cols-[auto_1fr]">
                  {Object.entries(current.details).map(([key, value]) => (
                    <Fragment key={key}>
                      <dt className="font-medium text-[var(--color-ink-2)]">{label(key)}</dt>
                      <dd className="text-[var(--color-muted)]">{Array.isArray(value) ? value.join(', ') : String(value)}</dd>
                    </Fragment>
                  ))}
                </dl>
              )}
            </InboxReader>
          )}
        </div>
      )}
    </div>
  );
}
