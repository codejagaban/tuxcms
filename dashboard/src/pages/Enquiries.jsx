import { useCallback, useEffect, useState } from 'react';
import { ChatText } from '../lib/icons';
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
                <Button variant="danger" size="sm" isLoading={deleting === 'selected'} onClick={removeSelected}>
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
          <Table>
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
              <TableHeadCell>From</TableHeadCell>
              <TableHeadCell>Type</TableHeadCell>
              <TableHeadCell>Details</TableHeadCell>
              <TableHeadCell>Received</TableHeadCell>
              <TableHeadCell>Email delivery</TableHeadCell>
            </TableRow></TableHeader>
            <TableBody>{enquiries.map((enquiry) => (
              <TableRow key={enquiry.id} className={selected.includes(enquiry.id) ? 'bg-[var(--color-hover)]' : ''}>
                <TableCell className="w-10 pr-0 align-top">
                  <input
                    type="checkbox"
                    aria-label={`Select the enquiry from ${enquiry.name}`}
                    className="mt-0.5 h-4 w-4 accent-[var(--color-ink)]"
                    checked={selected.includes(enquiry.id)}
                    onChange={() => toggle(enquiry.id)}
                  />
                </TableCell>
                <TableCell className="min-w-56 align-top">
                  <div className="font-semibold text-[var(--color-ink)]">{enquiry.name}</div>
                  {enquiry.organisation && <div className="mt-1 text-xs text-[var(--color-ink-2)]">{enquiry.organisation}</div>}
                  <a className="mt-1 block text-xs text-[var(--color-muted)] hover:text-[var(--color-ink)]" href={`mailto:${enquiry.email}`}>{enquiry.email}</a>
                  {enquiry.phone && <a className="mt-1 block text-xs text-[var(--color-muted)] hover:text-[var(--color-ink)]" href={`tel:${enquiry.phone}`}>{enquiry.phone}</a>}
                </TableCell>
                <TableCell className="align-top font-medium">{enquiry.type_label}</TableCell>
                <TableCell className="min-w-72 align-top text-xs leading-5">
                  <dl className="space-y-1">
                    {Object.entries(enquiry.details || {}).map(([key, value]) => (
                      <div key={key}>
                        <dt className="inline font-medium text-[var(--color-ink-2)]">{label(key)}: </dt>
                        <dd className="inline text-[var(--color-muted)]">{Array.isArray(value) ? value.join(', ') : String(value)}</dd>
                      </div>
                    ))}
                  </dl>
                  {enquiry.message && <p className="mt-2 max-w-xl whitespace-pre-wrap text-[var(--color-muted)]">{enquiry.message}</p>}
                </TableCell>
                <TableCell className="min-w-44 align-top">{dateTime(enquiry.created_at)}</TableCell>
                <TableCell className="align-top">
                  {enquiry.delivery_status === 'spam' ? (
                    <Badge variant="draft">Held as spam</Badge>
                  ) : (
                    <Badge variant={enquiry.delivery_status === 'sent' ? 'published' : 'danger'}>
                      {enquiry.delivery_status === 'sent' ? 'Sent' : 'Not emailed'}
                    </Badge>
                  )}
                  {enquiry.spam_reason && (
                    <p className="mt-2 max-w-48 text-xs leading-4 text-[var(--color-muted)]">
                      {enquiry.delivery_status === 'spam' ? '' : 'Check: '}{enquiry.spam_reason}
                    </p>
                  )}
                  {enquiry.delivery_status === 'spam' && (
                    <p className="mt-1 max-w-48 text-xs leading-4 text-[var(--color-muted)]">Deleted on its own after 30 days.</p>
                  )}
                  {enquiry.delivery_status === 'spam' && (
                    <Button className="mt-2" variant="secondary" size="sm" isLoading={releasing === enquiry.id} onClick={() => release(enquiry)}>
                      Not spam, send it
                    </Button>
                  )}
                  <div className="mt-2">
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
                </TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
          {meta.last_page > 1 && <Pagination currentPage={meta.current_page} totalPages={meta.last_page} onPageChange={load} />}
        </Card>
      )}
    </div>
  );
}
