import { Fragment, useCallback, useEffect, useState } from 'react';
import { CaretDown, ChatText } from '../lib/icons';
import toast from 'react-hot-toast';
import { apiErrorMessage, enquiryAPI } from '../lib/api';
import { useConfirm } from '../lib/confirm';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ListSkeleton } from '../components/ui/Skeleton';
import { Pagination, Table, TableBody, TableCell, TableHeadCell, TableHeader, TableRow } from '../components/ui/Table';

const dateTime = (value) => value
  ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : 'Not available';

const label = (key) => key.replace(/_/g, ' ').replace(/^./, (letter) => letter.toUpperCase());

// One line to tell messages apart in the closed list: the message, else
// the first details the form sent.
const preview = (enquiry) => enquiry.message?.trim()
  || Object.values(enquiry.details || {}).map((value) => (Array.isArray(value) ? value.join(', ') : String(value))).join(' · ')
  || 'No message';

const Status = ({ enquiry }) => {
  if (enquiry.delivery_status === 'spam') return <Badge variant="draft">Held as spam</Badge>;
  return (
    <Badge variant={enquiry.delivery_status === 'sent' ? 'published' : 'danger'}>
      {enquiry.delivery_status === 'sent' ? 'Sent' : 'Not emailed'}
    </Badge>
  );
};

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
  // The messages ticked for deleting together, on this page.
  const [selected, setSelected] = useState([]);
  // The one message opened to read in full.
  const [openId, setOpenId] = useState(null);
  const [type, setType] = useState(() => (new URLSearchParams(window.location.search).has('held') ? 'held' : ''));

  const load = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const response = await enquiryAPI.list({ page, per_page: 15, ...(type === 'held' ? { held: 1 } : type ? { type } : {}) });
      setEnquiries(response.data.data || []);
      setSelected([]);
      setMeta(response.data.meta || { current_page: 1, last_page: 1, total: 0 });
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not load enquiries'));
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
      if (status === 'sent') toast.success(response.data.message);
      else toast.error(response.data.message);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not send this on'));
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
      toast.success('Deleted.');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not delete this enquiry'));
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
      toast.success(response.data.message);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not delete the held enquiries'));
    } finally {
      setDeleting(null);
    }
  };

  const toggle = (id) => setSelected((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]));
  const allTicked = enquiries.length > 0 && enquiries.every((item) => selected.includes(item.id));
  const toggleAll = () => setSelected(allTicked ? [] : enquiries.map((item) => item.id));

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
      toast.success(response.data.message);
      // Step back a page when this one is now empty.
      const emptied = count >= enquiries.length && meta.current_page > 1;
      await load(emptied ? meta.current_page - 1 : meta.current_page);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not delete those enquiries'));
    } finally {
      setDeleting(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-heading">Enquiries</h1>
        <p className="page-deck">Messages sent through the website's forms. Everything is kept here, including enquiries whose notification email could not be delivered.</p>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter enquiries">
        {filtersFor(meta.kinds || []).map((filter) => (
          <button
            key={filter.value}
            type="button"
            aria-pressed={type === filter.value}
            onClick={() => setType(filter.value)}
            className={`min-h-8 rounded-full border px-3.5 text-[13px] font-medium ${type === filter.value
              ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-accent-ink)]'
              : 'border-[var(--color-rule-2)] text-[var(--color-ink-2)] hover:bg-[var(--color-paper-2)]'}`}
          >
            {filter.label}{filter.value === 'held' && meta.held > 0 ? ` (${meta.held})` : ''}
          </button>
        ))}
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
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-rule-2)] px-6 py-4 text-sm text-[var(--color-muted)]">
            {selected.length > 0 ? (
              <span className="flex flex-wrap items-center gap-3">
                <span className="font-medium text-[var(--color-ink)]">{selected.length} selected</span>
                <Button variant="dangerGhost" size="sm" isLoading={deleting === 'selected'} onClick={removeSelected}>
                  Delete selected
                </Button>
                <Button variant="icon" size="sm" onClick={() => setSelected([])}>Clear</Button>
              </span>
            ) : (
              <span>{meta.total} {meta.total === 1 ? 'enquiry' : 'enquiries'} {type === 'held' ? 'held as spam' : 'received'}</span>
            )}
            {selected.length === 0 && type === 'held' && meta.held > 0 && (
              <Button variant="dangerGhost" size="sm" isLoading={deleting === 'held'} onClick={removeHeld}>
                Delete all held
              </Button>
            )}
          </div>
          <Table className="table-fixed">
            <TableHeader><TableRow>
              <TableHeadCell className="w-10 pr-0">
                <input
                  type="checkbox"
                  aria-label="Select every enquiry on this page"
                  className="h-4 w-4 accent-[var(--color-ink)]"
                  checked={allTicked}
                  ref={(box) => { if (box) box.indeterminate = selected.length > 0 && !allTicked; }}
                  onChange={toggleAll}
                />
              </TableHeadCell>
              <TableHeadCell className="w-52">From</TableHeadCell>
              <TableHeadCell className="w-32">Type</TableHeadCell>
              <TableHeadCell>Message</TableHeadCell>
              <TableHeadCell className="w-40">Received</TableHeadCell>
              <TableHeadCell className="w-32">Email</TableHeadCell>
              <TableHeadCell className="w-12"><span className="sr-only">Open</span></TableHeadCell>
            </TableRow></TableHeader>
            <TableBody>{enquiries.map((enquiry) => {
              const open = openId === enquiry.id;
              const ticked = selected.includes(enquiry.id);
              return (
                <Fragment key={enquiry.id}>
                  <TableRow
                    onClick={(event) => { if (!event.target.closest('a, button, input')) setOpenId(open ? null : enquiry.id); }}
                    className={`cursor-pointer ${open ? 'border-b-0' : ''} ${ticked ? 'bg-[var(--color-hover)]' : ''}`}
                  >
                    <TableCell className="w-10 pr-0">
                      <input
                        type="checkbox"
                        aria-label={`Select the enquiry from ${enquiry.name}`}
                        className="h-4 w-4 align-middle accent-[var(--color-ink)]"
                        checked={ticked}
                        onChange={() => toggle(enquiry.id)}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="truncate font-semibold text-[var(--color-ink)]">{enquiry.name}</div>
                      <div className="truncate text-xs text-[var(--color-muted)]">{enquiry.email}</div>
                    </TableCell>
                    <TableCell className="truncate font-medium">{enquiry.type_label}</TableCell>
                    <TableCell>
                      <p className="truncate text-[var(--color-muted)]">{preview(enquiry)}</p>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-[13px]">{dateTime(enquiry.created_at)}</TableCell>
                    <TableCell><Status enquiry={enquiry} /></TableCell>
                    <TableCell className="pl-0 text-right">
                      <button
                        type="button"
                        aria-expanded={open}
                        aria-controls={`enquiry-${enquiry.id}`}
                        aria-label={`${open ? 'Hide' : 'Show'} the message from ${enquiry.name}`}
                        onClick={() => setOpenId(open ? null : enquiry.id)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--color-muted)] hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)]"
                      >
                        <CaretDown className={`h-4 w-4 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} weight="bold" />
                      </button>
                    </TableCell>
                  </TableRow>
                  {open && (
                    <tr id={`enquiry-${enquiry.id}`} className={`border-b border-[var(--color-rule-2)] last:border-b-0 ${ticked ? 'bg-[var(--color-hover)]' : ''}`}>
                      <td colSpan={7} className="px-4 pb-5 pl-14 pt-1">
                        <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_14rem]">
                          <div className="min-w-0 space-y-4 text-sm">
                            {enquiry.message && <p className="max-w-2xl whitespace-pre-wrap leading-6 text-[var(--color-ink)]">{enquiry.message}</p>}
                            {Object.keys(enquiry.details || {}).length > 0 && (
                              <dl className="grid max-w-2xl gap-x-6 gap-y-1.5 text-[13px] sm:grid-cols-[auto_1fr]">
                                {Object.entries(enquiry.details).map(([key, value]) => (
                                  <Fragment key={key}>
                                    <dt className="font-medium text-[var(--color-ink-2)]">{label(key)}</dt>
                                    <dd className="text-[var(--color-muted)]">{Array.isArray(value) ? value.join(', ') : String(value)}</dd>
                                  </Fragment>
                                ))}
                              </dl>
                            )}
                          </div>
                          <div className="space-y-3 text-[13px]">
                            <div className="space-y-1">
                              {enquiry.organisation && <div className="font-medium text-[var(--color-ink-2)]">{enquiry.organisation}</div>}
                              <a className="block break-all text-[var(--color-ink-2)] hover:text-[var(--color-ink)]" href={`mailto:${enquiry.email}`}>{enquiry.email}</a>
                              {enquiry.phone && <a className="block text-[var(--color-ink-2)] hover:text-[var(--color-ink)]" href={`tel:${enquiry.phone}`}>{enquiry.phone}</a>}
                            </div>
                            {enquiry.spam_reason && (
                              <p className="leading-4 text-[var(--color-muted)]">
                                {enquiry.delivery_status === 'spam' ? 'Held: ' : 'Check: '}{enquiry.spam_reason}
                                {enquiry.delivery_status === 'spam' && '. Deleted on its own after 30 days.'}
                              </p>
                            )}
                            <div className="flex flex-wrap gap-2">
                              {enquiry.delivery_status === 'spam' && (
                                <Button variant="secondary" size="sm" isLoading={releasing === enquiry.id} onClick={() => release(enquiry)}>
                                  Not spam, send it
                                </Button>
                              )}
                              <Button
                                variant="dangerGhost"
                                size="sm"
                                aria-label={`Delete the enquiry from ${enquiry.name}`}
                                isLoading={deleting === enquiry.id}
                                onClick={() => remove(enquiry)}
                              >
                                Delete
                              </Button>
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}</TableBody>
          </Table>
          {meta.last_page > 1 && <Pagination currentPage={meta.current_page} totalPages={meta.last_page} onPageChange={load} />}
        </Card>
      )}
    </div>
  );
}
