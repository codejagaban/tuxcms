import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { IconSpam } from '../lib/icons';
import { apiErrorMessage, deploymentAPI } from '../lib/api';
import { useConfirm } from '../lib/confirm';
import Button from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ListSkeleton } from '../components/ui/Skeleton';
import InboxList from '../components/inbox/InboxList';
import InboxReader from '../components/inbox/InboxReader';
import MessageText from '../components/inbox/MessageText';

const dateTime = (value) => (value
  ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : '');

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
  const [items, setItems] = useState([]);
  const [sites, setSites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [site, setSite] = useState('all');
  const [selected, setSelected] = useState([]);
  const [openKey, setOpenKey] = useState(null);
  const [busy, setBusy] = useState(null);
  const reader = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await deploymentAPI.spam();
      setItems((response.data.data || []).map((item) => ({ ...item, key: keyOf(item) })));
      setSites(response.data.sites || []);
      setSelected([]);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not gather the spam from your sites'));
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
      if (failed.length) toast.error(`${response.data.message} ${failed.join(' ')}`, { duration: 8000 });
      else toast.success(response.data.message);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, fallback), { duration: 8000 });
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

      <div className="flex flex-wrap gap-2" role="group" aria-label="Show spam from">
        {[{ key: 'all', name: 'All sites', total: totalHeld }, ...sites.filter((entry) => !entry.error).map((entry) => ({ key: String(entry.id ?? 'here'), name: entry.name, total: entry.total }))].map((entry) => (
          <button
            key={entry.key}
            type="button"
            aria-pressed={site === entry.key}
            onClick={() => { setSite(entry.key); setSelected([]); setOpenKey(null); }}
            className={`min-h-8 rounded-full border px-3.5 text-[13px] font-medium ${site === entry.key
              ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-accent-ink)]'
              : 'border-[var(--color-rule-2)] text-[var(--color-ink-2)] hover:bg-[var(--color-paper-2)]'}`}
          >
            {entry.name} ({entry.total})
          </button>
        ))}
      </div>

      {unreachable.length > 0 && (
        <p className="text-sm text-[var(--color-danger)]">
          Could not reach {unreachable.map((entry) => entry.name).join(', ')}, so {unreachable.length === 1 ? 'its' : 'their'} spam is not listed.
        </p>
      )}

      {loading ? (
        <ListSkeleton rows={5} />
      ) : shown.length === 0 ? (
        <Card className="p-12 text-center">
          <IconSpam className="mx-auto h-9 w-9 text-[var(--color-muted)]" />
          <h2 className="mt-3 text-base font-semibold">No spam held</h2>
          <p className="mt-2 text-sm text-[var(--color-muted)]">{chosenSite ? `${chosenSite.name} is clear.` : 'Every site is clear.'}</p>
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
                <Button variant="dangerGhost" size="sm" isLoading={busy === 'selected'} onClick={removeSelected}>Delete selected</Button>
                <Button variant="icon" size="sm" onClick={() => setSelected([])}>Clear</Button>
              </>
            ) : (
              <Button variant="dangerGhost" size="sm" isLoading={busy === 'all'} onClick={removeAll}>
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
                  <Button variant="secondary" size="sm" isLoading={busy === `release-${current.key}`} onClick={() => release(current)}>
                    Not spam, send it
                  </Button>
                  <Button
                    variant="dangerGhost"
                    size="sm"
                    aria-label={`Delete the message from ${current.name}`}
                    isLoading={busy === current.key}
                    onClick={() => removeOne(current)}
                  >
                    Delete
                  </Button>
                </>
              )}
            >
              <MessageText text={current.message} />
              {Object.keys(current.details || {}).length > 0 && (
                <dl className="mt-5 grid gap-x-6 gap-y-1.5 text-[13px] sm:grid-cols-[auto_1fr]">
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
