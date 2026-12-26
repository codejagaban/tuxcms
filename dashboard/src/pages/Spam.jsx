import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from '@/components/shadcn/toast';
import { DoneNote } from '../components/ui/Done';
import { useDone } from '../lib/useDone';
import { IconSpam } from '../lib/icons';
import { apiErrorMessage, deploymentAPI } from '../lib/api';
import { useConfirm } from '../lib/confirm';
import { Button } from '@/components/shadcn/button';
import { Spinner } from '@/components/shadcn/spinner';
import FilterPills from '../components/ui/FilterPills';
import { Card } from '@/components/shadcn/card';
import { ListSkeleton } from '../components/ui/Skeleton';
import InboxList from '../components/inbox/InboxList';
import InboxReader from '../components/inbox/InboxReader';
import MessageText from '../components/inbox/MessageText';
import { showDateTime } from '../lib/dates';

const dateTime = (value) => showDateTime(value);

const host = (url) => (url || '').replace(/^https?:\/\//, '').replace(/\/$/, '');

// Every message is known by where it is held as well as its own id.
const keyOf = (item) => `${item.site_id ?? 'here'}-${item.kind}-${item.id}`;

const label = (key) => key.replace(/_/g, ' ').replace(/^./, (letter) => letter.toUpperCase());

/**
 * For the control panel's overall admin: what the spam filter is holding on
 * every site at once, to clear in one place, or to send on when it caught a
 * real message.
 */
export default function Spam() {
  const confirm = useConfirm();
  const [done, flash] = useDone();
  const [items, setItems] = useState([]);
  const [sites, setSites] = useState([]);
  const [loading, setLoading] = useState(true);
  // The spam could not be gathered at all, so nothing is known about any site.
  const [failed, setFailed] = useState(false);
  const [site, setSite] = useState('all');
  const [selected, setSelected] = useState([]);
  const [openKey, setOpenKey] = useState(null);
  const [busy, setBusy] = useState(null);
  const reader = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const response = await deploymentAPI.spam();
      setItems((response.data.data || []).map((item) => ({ ...item, key: keyOf(item) })));
      setSites(response.data.sites || []);
      setSelected([]);
    } catch (error) {
      setFailed(true);
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not gather the spam from your sites') });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const siteOf = (item) => sites.find((entry) => entry.id === item.site_id);
  const shown = useMemo(() => (site === 'all' ? items : items.filter((item) => String(item.site_id ?? 'here') === site)), [items, site]);
  // The list knows each message by its place-and-id key.
  const listed = shown.map((item) => ({ ...item, id: item.key }));
  const current = shown.find((item) => item.key === openKey) || shown[0];
  const totalHeld = sites.reduce((sum, entry) => sum + (entry.total || 0), 0);
  const chosenSite = site === 'all' ? null : sites.find((entry) => String(entry.id ?? 'here') === site);

  const open = (key) => {
    setOpenKey(key);
    if (window.innerWidth < 1024) requestAnimationFrame(() => reader.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  const run = async (name, action, fallback) => {
    setBusy(name);
    try {
      const response = await action();
      const failed = response.data.failed || [];
      if (failed.length) toast.add({ type: 'error', title: `${response.data.message} ${failed.join(' ')}`, timeout: 8000 });
      else flash(response.data.message, 4000);
      await load();
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, fallback), timeout: 8000 });
    } finally {
      setBusy(null);
    }
  };

  const toItems = (keys) => items.filter((item) => keys.includes(item.key)).map(({ site_id: siteId, kind, id }) => ({ site_id: siteId, kind, id }));

  const removeSelected = async () => {
    const count = selected.length;
    if (!(await confirm({
      title: `Delete ${count} held ${count === 1 ? 'message' : 'messages'}?`,
      message: 'They are deleted on the sites they came from, with any CVs attached. They cannot be brought back.',
      confirmLabel: 'Delete',
      danger: true,
    }))) return;
    run('selected', () => deploymentAPI.deleteSpam(toItems(selected)), 'Could not delete those messages');
  };

  const removeOne = async (item) => {
    if (!(await confirm({
      title: 'Delete this message?',
      message: `From ${item.name}, held on ${siteOf(item)?.name || 'this site'}. It cannot be brought back.`,
      confirmLabel: 'Delete',
      danger: true,
    }))) return;
    run(item.key, () => deploymentAPI.deleteSpam(toItems([item.key])), 'Could not delete this message');
  };

  const removeAll = async () => {
    const count = chosenSite ? chosenSite.total : totalHeld;
    if (!(await confirm({
      title: chosenSite ? `Delete all ${count} held on ${chosenSite.name}?` : `Delete all ${count} held messages on every site?`,
      message: 'Everything the spam filter is holding goes now, not after 30 days. It cannot be brought back.',
      confirmLabel: 'Delete all',
      danger: true,
    }))) return;
    run('all', () => deploymentAPI.deleteAllSpam(chosenSite ? { site_id: chosenSite.id } : { everywhere: true }), 'Could not delete the held messages');
  };

  const release = (item) => run(`release-${item.key}`, async () => {
    const response = await deploymentAPI.releaseSpam({ site_id: item.site_id, kind: item.kind, id: item.id });
    return { data: { message: response.data.message || 'Sent to the inbox.' } };
  }, 'Could not send this on');

  const unreachable = sites.filter((entry) => entry.error);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-heading">Spam</h1>
        <p className="page-deck">What the spam filter is holding on every website you run. Delete it here in one go, or send on anything it caught by mistake.</p>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <FilterPills
          id="spam-site-filter"
          label="Show spam from"
          options={[{ value: 'all', label: `All sites (${totalHeld})` }, ...sites.filter((entry) => !entry.error).map((entry) => ({ value: String(entry.id ?? 'here'), label: `${entry.name} (${entry.total})` }))]}
          value={site}
          onChange={(value) => { setSite(value); setSelected([]); setOpenKey(null); }}
        />
        <DoneNote>{done}</DoneNote>
      </div>

      {unreachable.length > 0 && (
        <p className="text-sm text-[var(--color-danger)]">
          Could not reach {unreachable.map((entry) => entry.name).join(', ')}, so {unreachable.length === 1 ? 'its' : 'their'} spam is not listed.
        </p>
      )}

      {loading ? (
        <ListSkeleton rows={5} />
      ) : failed ? (
        // Nothing came back, so this must not read as "all clear".
        <Card className="p-12 text-center">
          <IconSpam className="mx-auto h-9 w-9 text-[var(--color-muted)]" />
          <h2 className="mt-3 text-base font-semibold">Could not check for spam</h2>
          <p className="mt-2 text-sm text-[var(--color-muted)]">Your sites did not answer, so what they are holding is not known.</p>
          <Button className="mt-5" variant="outline" onClick={load}>Try again</Button>
        </Card>
      ) : shown.length === 0 ? (
        <Card className="p-12 text-center">
          <IconSpam className="mx-auto h-9 w-9 text-[var(--color-muted)]" />
          <h2 className="mt-3 text-base font-semibold">No spam held</h2>
          <p className="mt-2 text-sm text-[var(--color-muted)]">
            {chosenSite
              ? `${chosenSite.name} is clear.`
              : unreachable.length > 0 ? 'The sites that answered are clear.' : 'Every site is clear.'}
          </p>
        </Card>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)]">
          <InboxList
            items={listed}
            activeId={current?.key}
            onOpen={open}
            selected={selected}
            onToggle={(key) => setSelected((keys) => (keys.includes(key) ? keys.filter((other) => other !== key) : [...keys, key]))}
            onToggleAll={setSelected}
            noun="message"
            describe={(item) => ({ title: item.name, preview: item.message?.trim() || item.about, flag: siteOf(item)?.name })}
            summary={`${shown.length} held${shown.length < (chosenSite ? chosenSite.total : totalHeld) ? ` of ${chosenSite ? chosenSite.total : totalHeld}` : ''}`}
            actions={selected.length > 0 ? (
              <>
                <Button variant="destructive-outline" size="sm" onClick={removeSelected} disabled={busy === 'selected'}>{(busy === 'selected') && <Spinner data-icon="inline-start" />}Delete selected</Button>
                <Button variant="ghost" size="sm" onClick={() => setSelected([])}>Clear</Button>
              </>
            ) : (
              <Button variant="destructive-outline" size="sm" onClick={removeAll} disabled={busy === 'all'}>{(busy === 'all') && <Spinner data-icon="inline-start" />}
                {chosenSite ? 'Delete all held here' : 'Delete all, every site'}
              </Button>
            )}
            meta={{ current_page: 1, last_page: 1 }}
            onPage={() => {}}
          />
          {current && (
            <InboxReader
              ref={reader}
              title={current.name}
              lines={[
                <>
                  {current.email}
                  <span> · held on {siteOf(current)?.name}</span>
                  {siteOf(current)?.url && <span className="text-[var(--color-muted)]"> ({host(siteOf(current).url)})</span>}
                </>,
                `${current.about} · ${dateTime(current.created_at)}`,
              ]}
              note={current.spam_reason ? `Held as spam: ${current.spam_reason}.` : 'Held as spam.'}
              actions={(
                <>
                  <Button variant="outline" size="sm" onClick={() => release(current)} disabled={busy === `release-${current.key}`}>{(busy === `release-${current.key}`) && <Spinner data-icon="inline-start" />}
                    Not spam, send it
                  </Button>
                  <Button
                    variant="destructive-outline"
                    size="sm"
                    aria-label={`Delete the message from ${current.name}`}
                    onClick={() => removeOne(current)} disabled={busy === current.key}
                  >{(busy === current.key) && <Spinner data-icon="inline-start" />}
                    Delete
                  </Button>
                </>
              )}
            >
              <MessageText text={current.message} />
              {Object.keys(current.details || {}).length > 0 && (
                <dl className="mt-5 grid gap-x-6 gap-y-1.5 text-[0.8125rem] sm:grid-cols-[auto_1fr]">
                  {Object.entries(current.details).map(([key, value]) => (
                    <div key={key} className="contents">
                      <dt className="font-medium text-[var(--color-ink-2)]">{label(key)}</dt>
                      <dd className="text-[var(--color-muted)]">{Array.isArray(value) ? value.join(', ') : String(value)}</dd>
                    </div>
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
