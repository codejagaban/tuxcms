import { useCallback, useEffect, useState } from 'react';
import { Checkbox } from '@/components/shadcn/checkbox';
import { Input } from '@/components/shadcn/input';
import { toast } from '@/components/shadcn/toast';
import { DoneNote } from '../components/ui/Done';
import { useDone } from '../lib/useDone';
import { DownloadSimple, Trash } from '../lib/icons';
import { apiErrorMessage, waitlistAPI } from '../lib/api';
import { useConfirm } from '../lib/confirm';
import { Button } from '@/components/shadcn/button';
import { Spinner } from '@/components/shadcn/spinner';
import FilterPills from '../components/ui/FilterPills';
import { Card } from '@/components/shadcn/card';
import { ListSkeleton } from '../components/ui/Skeleton';
import { Table, TableHeader, TableBody, TableRow, TableCell, TableHead } from '@/components/shadcn/table';
import { Pagination } from '../components/ui/Pagination';
import { showDateTime } from '../lib/dates';

const dateTime = (value) => showDateTime(value);

const people = (count) => `${count} ${count === 1 ? 'address' : 'addresses'}`;

// Hands the browser a file the API sent, under the name the API gave it.
const save = (response, fallback) => {
  const named = /filename="?([^";]+)"?/.exec(response.headers['content-disposition'] || '');
  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = named ? named[1] : fallback;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

export default function Waitlist() {
  const [signups, setSignups] = useState([]);
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0, joined: 0, held: 0 });
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState('joined');
  // What is typed in the search box, and what the list was last asked for.
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(null);
  const confirm = useConfirm();
  const [done, flash] = useDone();
  const held = view === 'held';

  useEffect(() => {
    const wait = setTimeout(() => setSearch(typed.trim()), 250);
    return () => clearTimeout(wait);
  }, [typed]);

  const load = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const response = await waitlistAPI.list({ page, per_page: 25, ...(held ? { held: 1 } : {}), ...(search ? { q: search } : {}) });
      setSignups(response.data.data || []);
      setMeta(response.data.meta);
      setSelected([]);
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not load the waitlist') });
    } finally {
      setLoading(false);
    }
  }, [held, search]);

  useEffect(() => { load(); }, [load]);

  // Stays on this page unless what was removed emptied it.
  const reload = (removed) => load(removed >= signups.length && meta.current_page > 1 ? meta.current_page - 1 : meta.current_page);

  const exportCsv = async () => {
    setBusy('export');
    try {
      save(await waitlistAPI.exportCsv(), 'waitlist.csv');
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not export the waitlist') });
    } finally {
      setBusy(null);
    }
  };

  // The spam filter held this one by mistake: put it on the list.
  const release = async (signup) => {
    setBusy(`release-${signup.id}`);
    try {
      const response = await waitlistAPI.release(signup.id);
      flash(response.data.message, 4000);
      await reload(1);
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not add this address') });
    } finally {
      setBusy(null);
    }
  };

  const remove = async (signup) => {
    if (!(await confirm({
      title: 'Remove this address?',
      message: `${signup.email} comes off the waitlist. It cannot be brought back.`,
      confirmLabel: 'Remove',
      danger: true,
    }))) return;
    setBusy(`remove-${signup.id}`);
    try {
      await waitlistAPI.remove(signup.id);
      flash('Removed.');
      await reload(1);
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not remove this address') });
    } finally {
      setBusy(null);
    }
  };

  const removeSelected = async () => {
    const count = selected.length;
    if (!(await confirm({
      title: `Remove ${people(count)}?`,
      message: 'They come off the waitlist and cannot be brought back.',
      confirmLabel: 'Remove',
      danger: true,
    }))) return;
    setBusy('selected');
    try {
      const response = await waitlistAPI.removeMany(selected);
      flash(response.data.message, 4000);
      await reload(count);
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not remove those addresses') });
    } finally {
      setBusy(null);
    }
  };

  // Everything the spam filter is holding, without waiting the 30 days.
  const removeHeld = async () => {
    if (!(await confirm({
      title: `Remove ${people(meta.held)} held as spam?`,
      message: 'Everything the spam filter is holding goes now. It cannot be brought back.',
      confirmLabel: 'Remove all',
      danger: true,
    }))) return;
    setBusy('held');
    try {
      const response = await waitlistAPI.removeHeld();
      flash(response.data.message, 4000);
      await load();
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not remove the held addresses') });
    } finally {
      setBusy(null);
    }
  };

  const allTicked = signups.length > 0 && signups.every((signup) => selected.includes(signup.id));
  const toggle = (id) => setSelected((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-heading">Waitlist</h1>
          <p className="page-deck">The email addresses left in the website's waitlist form, newest first. Export them to write to everyone at once.</p>
        </div>
        <div className="flex items-center gap-3">
          <DoneNote>{done}</DoneNote>
          <Button onClick={exportCsv} disabled={(busy === 'export') || !meta.joined}>{(busy === 'export') && <Spinner data-icon="inline-start" />}
            {busy !== 'export' && <DownloadSimple className="h-4 w-4" weight="bold" />}
            Export CSV
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterPills
          id="waitlist-view"
          label="Which addresses to show"
          options={[
            { value: 'joined', label: `On the list (${meta.joined})` },
            { value: 'held', label: `Held as spam${meta.held > 0 ? ` (${meta.held})` : ''}` },
          ]}
          value={view}
          onChange={setView}
        />
        <Input
          type="search"
          className="w-full sm:max-w-64"
          aria-label="Search the waitlist"
          placeholder="Search by email or name"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
        />
      </div>

      {loading && signups.length === 0 ? (
        <ListSkeleton rows={5} />
      ) : signups.length === 0 ? (
        <Card className="p-12 text-center">
          <h2 className="text-base font-semibold">
            {search ? 'No address matches that' : held ? 'Nothing is being held' : 'Nobody has joined yet'}
          </h2>
          <p className="mx-auto mt-2 max-w-[46ch] text-sm text-[var(--color-muted)]">
            {search
              ? 'Try part of the email address, or clear the search.'
              : held
                ? 'Addresses the spam filter is unsure of wait here, off the list, for 30 days.'
                : 'Addresses appear here as people fill in the waitlist form on the website.'}
          </p>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 border-b border-[var(--color-rule-2)] px-4 py-2.5 text-sm text-[var(--color-muted)]">
            {selected.length > 0
              ? <span className="font-medium text-[var(--color-ink)]">{selected.length} selected</span>
              : <span>{people(meta.total)}{search ? ' found' : held ? ' held' : ''}</span>}
            <div className="flex flex-wrap gap-2">
              {selected.length > 0 ? (
                <>
                  <Button variant="destructive-outline" size="sm" onClick={removeSelected} disabled={busy === 'selected'}>{(busy === 'selected') && <Spinner data-icon="inline-start" />}Remove selected</Button>
                  <Button variant="ghost" size="sm" onClick={() => setSelected([])}>Clear</Button>
                </>
              ) : held && meta.held > 0 && (
                <Button variant="destructive-outline" size="sm" onClick={removeHeld} disabled={busy === 'held'}>{(busy === 'held') && <Spinner data-icon="inline-start" />}Remove all held</Button>
              )}
            </div>
          </div>
          <Table>
            <TableHeader><TableRow>
              <TableHead className="w-10">
                <Checkbox
                  aria-label="Select every address on this page"
                  className="flex"
                  checked={allTicked}
                  indeterminate={selected.length > 0 && !allTicked}
                  onCheckedChange={() => setSelected(allTicked ? [] : signups.map((signup) => signup.id))}
                />
              </TableHead>
              <TableHead>Email</TableHead>
              <TableHead className="hidden md:table-cell">{held ? 'Why it is held' : 'Page'}</TableHead>
              <TableHead className="hidden md:table-cell">Joined</TableHead>
              <TableHead className="text-right"><span className="sr-only">{held ? 'Add to the list or remove' : 'Remove'}</span></TableHead>
            </TableRow></TableHeader>
            <TableBody>{signups.map((signup) => (
              <TableRow key={signup.id} className={selected.includes(signup.id) ? 'bg-[var(--color-hover)]' : ''}>
                <TableCell className="w-10">
                  <Checkbox
                    aria-label={`Select ${signup.email}`}
                    className="flex"
                    checked={selected.includes(signup.id)}
                    onCheckedChange={() => toggle(signup.id)}
                  />
                </TableCell>
                {/* On a phone the cell cuts long text and carries what the
                    hidden columns say, so the row fits the screen. */}
                <TableCell className="w-full max-w-0 md:w-auto md:max-w-none md:min-w-56">
                  <a className="block truncate font-medium text-[var(--color-ink)] hover:text-[var(--color-ink-2)]" href={`mailto:${signup.email}`}>{signup.email}</a>
                  {signup.name && <div className="mt-0.5 truncate text-xs text-[var(--color-muted)]">{signup.name}</div>}
                  <div className="mt-0.5 truncate text-xs text-[var(--color-muted)] md:hidden">
                    {[held ? signup.spam_reason : signup.source, dateTime(signup.created_at)].filter(Boolean).join(', ')}
                  </div>
                  {held && (
                    <Button className="mt-2 md:hidden" variant="outline" size="sm" onClick={() => release(signup)} disabled={busy === `release-${signup.id}`}>
                      {(busy === `release-${signup.id}`) && <Spinner data-icon="inline-start" />}
                      Not spam, add it
                    </Button>
                  )}
                </TableCell>
                <TableCell className="hidden text-[var(--color-muted)] md:table-cell">
                  {held ? signup.spam_reason : (signup.source || <span className="sr-only">Not known</span>)}
                </TableCell>
                <TableCell className="hidden whitespace-nowrap text-[var(--color-muted)] md:table-cell">{dateTime(signup.created_at)}</TableCell>
                <TableCell className="whitespace-nowrap text-right">
                  <div className="flex items-center justify-end gap-1">
                    {held && (
                      <Button className="hidden md:inline-flex" variant="outline" size="sm" onClick={() => release(signup)} disabled={busy === `release-${signup.id}`}>{(busy === `release-${signup.id}`) && <Spinner data-icon="inline-start" />}
                        Not spam, add it
                      </Button>
                    )}
                    <Button variant="destructive-ghost" size="icon" aria-label={`Remove ${signup.email}`} title="Remove" onClick={() => remove(signup)} disabled={busy === `remove-${signup.id}`}>{(busy === `remove-${signup.id}`) && <Spinner data-icon="inline-start" />}
                      {busy !== `remove-${signup.id}` && <Trash className="h-4 w-4" />}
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
