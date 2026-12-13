import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import SelectField from '@/components/ui/SelectField';
import { toast } from '@/components/shadcn/toast';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowClockwise, ArrowUpRight, CaretRight, Copy, IconUsers, PencilSimpleLine, Plus, Trash } from '../lib/icons';
import { apiErrorMessage, deploymentAPI } from '../lib/api';
import { useConfirm } from '../lib/confirm';
import { Button } from '@/components/shadcn/button';
import { Spinner } from '@/components/shadcn/spinner';
import Input from '../components/ui/Input';
import { Card } from '@/components/shadcn/card';
import { ListSkeleton } from '../components/ui/Skeleton';
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/shadcn/sheet';
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/shadcn/dialog';
import { ActionIcon, ActionLabel, DoneNote } from '../components/ui/Done';
import { useDone } from '../lib/useDone';

const blank = { name: '', url: '', key: '' };

const ago = (iso) => {
  if (!iso) return null;
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 14) return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const host = (url) => url.replace(/^https?:\/\//, '');
const commitOf = (release) => (release || '').split(' ')[0];

// An update the site is waiting on or working through.
const updating = (update) => ['queued', 'running'].includes(update?.status);

// A site's state in one word, and the tone it is set in.
const condition = (site) => {
  const update = site.status?.update;
  if (site.error) return { word: 'Can’t reach', tone: 'text-[var(--color-danger)]' };
  if (updating(update)) return { word: update.status === 'queued' ? 'Update queued' : 'Updating', tone: 'text-[var(--color-blue-ink)]' };
  if (update?.status === 'failed') return { word: 'Update failed', tone: 'text-[var(--color-danger)]' };
  if (site.behind) return { word: 'Update available', tone: 'text-[var(--color-warn-ink)]' };
  return { word: 'Online', tone: 'text-[var(--color-success-ink)]' };
};

// How old a site's stored details may get before opening the screen asks again;
// sooner than that, only Check all or Check asks.
const STALE_MS = 24 * 60 * 60 * 1000;
// How often to ask while an update is on its way.
const FOLLOW_MS = 15 * 1000;

/** One label and its value in the side panel. */
const Fact = ({ label, children }) => (
  <div className="grid grid-cols-[8.5rem_1fr] gap-3 py-1.5 text-sm">
    <dt className="text-[var(--color-muted)] [overflow-wrap:anywhere]">{label}</dt>
    <dd className="min-w-0 text-[var(--color-ink-2)]">{children}</dd>
  </div>
);

const Group = ({ title, children }) => (
  <section className="py-4">
    <h3 className="mb-1.5 text-[13px] font-semibold text-[var(--color-ink)]">{title}</h3>
    <dl>{children}</dl>
  </section>
);

/**
 * The control panel: every install of TuxCMS as one compact line each. A line
 * opens a side panel with that site's details and everything that can be done
 * to it. Only the overall admin of the install that is the panel sees this
 * screen; the API checks the same.
 */
export default function Deployments() {
  const confirm = useConfirm();
  const [sites, setSites] = useState([]);
  const [panel, setPanel] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(null);
  const [checkingAll, setCheckingAll] = useState(false);
  // ?site=<id>, from the Dashboard, opens that site's details: the sheet shows
  // as soon as the site is in the list.
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedId, setSelectedId] = useState(() => Number(searchParams.get('site')) || null);
  const [editing, setEditing] = useState(null); // null, 'new' or a site
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [joining, setJoining] = useState(null); // null, 'loading' or the code
  const refreshedOnLoad = useRef(false);
  // Results whose button has gone (a dialog closed, a site removed, an update
  // started) are told beside Add site; a person changed, beside Add a person.
  const [pageDone, flashPage] = useDone();
  const [peopleDone, flashPeople] = useDone();
  const [checked, flashChecked] = useDone();
  const [opened, flashOpened] = useDone();
  const [copied, flashCopied] = useDone();

  const selected = useMemo(() => sites.find((site) => site.id === selectedId) || null, [sites, selectedId]);

  // The people who sign in to the open site, fetched when it opens.
  const [people, setPeople] = useState({ siteId: null, list: [], roles: [], loading: false, error: null });
  useEffect(() => {
    if (!selectedId) return undefined;
    let active = true;
    deploymentAPI.people(selectedId).list()
      .then((response) => {
        if (active) setPeople({ siteId: selectedId, list: response.data.data || [], roles: response.data.roles || [], loading: false, error: null });
      })
      .catch((error) => {
        if (active) setPeople({ siteId: selectedId, list: [], roles: [], loading: false, error: apiErrorMessage(error, 'Could not load the people on this site') });
      });
    return () => { active = false; };
  }, [selectedId]);
  const peopleReady = people.siteId === selectedId;

  const changeRole = async (person, role) => {
    setBusy(`person-${person.id}`);
    try {
      const response = await deploymentAPI.people(selectedId).update(person.id, { role });
      setPeople((current) => ({ ...current, list: current.list.map((p) => (p.id === person.id ? response.data.data : p)) }));
      flashPeople(`${person.name} is now ${role === 'admin' ? 'an' : 'a'} ${role}`, 4000);
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not change that role') });
    } finally {
      setBusy(null);
    }
  };

  const removePerson = async (person) => {
    if (!(await confirm({
      title: `Remove ${person.name}?`,
      message: `They will be signed out of ${selected?.name} and can no longer sign in there.`,
      confirmLabel: 'Remove',
      danger: true,
    }))) return;
    setBusy(`person-${person.id}`);
    try {
      await deploymentAPI.people(selectedId).remove(person.id);
      setPeople((current) => ({ ...current, list: current.list.filter((p) => p.id !== person.id) }));
      flashPeople(`Removed ${person.name}`, 4000);
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not remove them') });
    } finally {
      setBusy(null);
    }
  };

  const load = useCallback(async () => {
    try {
      const response = await deploymentAPI.list();
      setSites(response.data.data || []);
      setPanel(response.data.panel || null);
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not load the deployments') });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Ask every site again without a word, for stale details or a running update.
  const refresh = useCallback(async () => {
    try {
      const response = await deploymentAPI.checkAll();
      setSites(response.data.data || []);
      const list = await deploymentAPI.list();
      setPanel(list.data.panel || null);
    } catch {
      // The next refresh, or Check all, tries again.
    }
  }, []);

  // Details older than a day are fetched afresh once the list is in.
  useEffect(() => {
    if (loading || refreshedOnLoad.current || sites.length === 0) return;
    refreshedOnLoad.current = true;
    if (sites.some((site) => !site.checked_at || Date.now() - new Date(site.checked_at).getTime() > STALE_MS)) {
      refresh();
    }
  }, [loading, sites, refresh]);

  // While an update is on its way, follow it until it finishes.
  const following = sites.some((site) => updating(site.status?.update)) || updating(panel?.update);
  useEffect(() => {
    if (!following) return undefined;
    const timer = setInterval(refresh, FOLLOW_MS);
    return () => clearInterval(timer);
  }, [following, refresh]);

  const replace = (site) => setSites((all) => all.map((s) => (s.id === site.id ? site : s)));

  const checkAll = async () => {
    setCheckingAll(true);
    try {
      const response = await deploymentAPI.checkAll();
      setSites(response.data.data || []);
      const down = (response.data.data || []).filter((s) => s.error).length;
      if (down) toast.add({ type: 'error', title: `${plural(down, 'site')} could not be reached` });
      else flashChecked('Checked');
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not check the sites') });
    } finally {
      setCheckingAll(false);
    }
  };

  const check = async (site) => {
    setBusy(`check-${site.id}`);
    try {
      const response = await deploymentAPI.check(site.id);
      replace(response.data.data);
      if (response.data.data.error) toast.add({ type: 'error', title: `${site.name}: ${response.data.data.error}` });
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not check that site') });
    } finally {
      setBusy(null);
    }
  };

  // The tab opens on the click itself, so no pop-up blocker stops it, and is
  // sent to the one-time link once the site hands it over.
  const open = async (site) => {
    const tab = window.open('', '_blank');
    setBusy(`open-${site.id}`);
    try {
      const response = await deploymentAPI.enter(site.id);
      const { url, created_owner: created } = response.data.data;
      if (tab) {
        tab.opener = null;
        tab.location.href = url;
      } else {
        window.location.href = url;
      }
      if (created) flashOpened(`Made the overall admin account on ${site.name}`, 5000);
    } catch (error) {
      tab?.close();
      toast.add({ type: 'error', title: apiErrorMessage(error, `Could not open ${site.name}`) });
    } finally {
      setBusy(null);
    }
  };

  const remove = async (site) => {
    if (!(await confirm({
      title: `Stop managing ${site.name}?`,
      message: 'The site keeps running. The panel just forgets it; you can add it again with a join code.',
      confirmLabel: 'Stop managing',
      danger: true,
    }))) return;
    setBusy(`remove-${site.id}`);
    try {
      await deploymentAPI.remove(site.id);
      setSelectedId(null);
      setSites((all) => all.filter((s) => s.id !== site.id));
      flashPage(`${site.name} is no longer managed here`, 4000);
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not remove it') });
    } finally {
      setBusy(null);
    }
  };

  // A one-time join code: the new site runs one command and adds itself.
  const startJoining = async () => {
    setJoining('loading');
    try {
      const response = await deploymentAPI.joinCode();
      setJoining(response.data.data);
    } catch (error) {
      setJoining(null);
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not make a join code') });
    }
  };

  const copyCommand = async () => {
    try {
      await navigator.clipboard.writeText(joining.command);
      flashCopied('Copied');
    } catch {
      toast.add({ type: 'error', title: 'Could not copy; select the command and copy it yourself' });
    }
  };

  const finishJoining = async () => {
    setJoining(null);
    setLoading(true);
    await load();
  };

  // The site carries the update out on its next scheduled run.
  const upgrade = async (site) => {
    const latest = panel?.latest?.commit;
    if (!(await confirm({
      title: `Update ${site.name}?`,
      message: `It moves to release ${latest} now, in a minute or two. Its current code is kept beside the new one, and it switches back if anything fails.`,
      confirmLabel: 'Update',
      go: true,
    }))) return;
    setBusy(`upgrade-${site.id}`);
    try {
      const response = await deploymentAPI.upgrade(site.id);
      replace(response.data.data);
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, `Could not ask ${site.name} to update`) });
    } finally {
      setBusy(null);
    }
  };

  const updatePanel = async () => {
    if (!(await confirm({
      title: 'Update this panel?',
      message: `It moves to release ${panel?.latest?.commit} now, in a minute or two. Its current code is kept beside the new one, and it switches back if anything fails.`,
      confirmLabel: 'Update',
      go: true,
    }))) return;
    setBusy('self-update');
    try {
      const response = await deploymentAPI.selfUpdate();
      setPanel((current) => ({ ...current, update: response.data.data }));
      flashPage('This panel is updating; reload in a minute or two', 6000);
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not queue the update') });
    } finally {
      setBusy(null);
    }
  };

  const panelCommit = commitOf(panel?.release);
  const panelBehind = Boolean(panel?.latest && panelCommit && panelCommit !== panel.latest.commit);

  // What Update all would move: the sites behind and not already at it, and
  // this panel when it is behind too.
  const waiting = sites.filter((site) => site.behind && !updating(site.status?.update));
  const panelWaiting = panelBehind && !updating(panel?.update);
  const waitingCount = waiting.length + (panelWaiting ? 1 : 0);

  const updateAll = async () => {
    const names = [...waiting.map((site) => site.name), ...(panelWaiting ? ['this panel'] : [])];
    const listed = new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(names);
    if (!(await confirm({
      title: waitingCount === 1 ? 'Update 1 install?' : `Update all ${waitingCount} installs?`,
      message: `${listed.charAt(0).toUpperCase()}${listed.slice(1)} ${waitingCount === 1 ? 'moves' : 'each move'} to release ${panel?.latest?.commit} now, in a minute or two. The current code is kept beside the new one, and an install switches back if anything fails.`,
      confirmLabel: waitingCount === 1 ? 'Update' : 'Update all',
      go: true,
    }))) return;
    setBusy('update-all');
    try {
      const response = await deploymentAPI.upgradeAll();
      const { data, asked = [], failed = [], panel: panelUpdate } = response.data;
      setSites(data || []);
      if (panelUpdate) setPanel((current) => ({ ...current, update: panelUpdate }));
      const started = asked.length + (panelUpdate ? 1 : 0);
      if (started) flashPage(`${plural(started, 'install')} updating${panelUpdate ? '; reload in a minute or two' : ''}`, panelUpdate ? 6000 : 4000);
      else if (failed.length === 0) flashPage('Everything is already up to date', 4000);
      failed.forEach((site) => toast.add({ type: 'error', title: `${site.name} could not be asked to update: ${site.message}` }));
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not start the updates') });
    } finally {
      setBusy(null);
    }
  };

  const startEditing = (site) => {
    setErrors({});
    setForm(site === 'new' ? blank : { name: site.name, url: site.url, key: '' });
    setEditing(site);
  };

  const save = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setErrors({});
    try {
      if (editing === 'new') {
        const response = await deploymentAPI.create(form);
        setSites((all) => [...all, response.data.data].sort((a, b) => a.name.localeCompare(b.name)));
        flashPage(`${form.name} is in the panel. Use People to add who signs in there.`, 6000);
      } else {
        const response = await deploymentAPI.update(editing.id, form);
        replace(response.data.data);
        flashPage(`Saved ${form.name}`, 4000);
      }
      setEditing(null);
    } catch (error) {
      setErrors(Object.fromEntries(Object.entries(error.response?.data?.errors || {}).map(([key, value]) => [key, value[0]])));
      if (!error.response?.data?.errors) toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not save it') });
    } finally {
      setSubmitting(false);
    }
  };

  const s = selected?.status || {};
  const selectedCondition = selected ? condition(selected) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-heading">Deployments</h1>
          <p className="page-deck">
            {sites.length > 0 ? `${plural(sites.length, 'site')} on TuxCMS.` : 'Every TuxCMS site this panel manages.'}
            {panelCommit && (
              <> This panel runs <span className="font-mono text-xs">{panelCommit}</span>{panel?.latest && !panelBehind ? ', the latest' : ''}.</>
            )}
          </p>
          {panelBehind && (
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-[var(--color-warn-ink)]">
              {updating(panel.update)
                ? panel.update.message
                : <span>Release <span className="font-mono text-xs">{panel.latest.commit}</span> is out.</span>}
              {!updating(panel.update) && (
                <Button variant="go" size="sm" onClick={updatePanel} disabled={busy === 'self-update'}>{(busy === 'self-update') && <Spinner data-icon="inline-start" />}Update this panel</Button>
              )}
            </p>
          )}
          {panel?.update?.status === 'failed' && (
            <p className="mt-2 max-w-2xl text-sm text-[var(--color-danger)]">This panel&rsquo;s last update failed: {panel.update.message}</p>
          )}
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <DoneNote className="mr-1">{pageDone}</DoneNote>
          {waitingCount > 0 && (
            <Button variant="go" onClick={updateAll} disabled={busy === 'update-all'}>{(busy === 'update-all') && <Spinner data-icon="inline-start" />}
              {waitingCount === 1 ? 'Update 1 install' : `Update all ${waitingCount}`}
            </Button>
          )}
          {sites.length > 0 && (
            <Button variant="ghost" onClick={checkAll} className="px-3" disabled={checkingAll}>
              <ActionLabel icon={ArrowClockwise} label="Check all" busy={checkingAll} done={checked} doneWords={['Checked']} />
            </Button>
          )}
          <Button onClick={startJoining} disabled={joining === 'loading'}>{(joining === 'loading') && <Spinner data-icon="inline-start" />}
            {joining !== 'loading' && <Plus className="h-4 w-4" weight="bold" />}
            Add site
          </Button>
        </div>
      </div>

      {loading ? (
        <ListSkeleton rows={3} />
      ) : sites.length === 0 ? (
        <Card className="px-6 py-10">
          <h2 className="text-base font-semibold text-[var(--color-ink)]">No sites yet</h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-[var(--color-muted)]">
            Choose Add site for a one-line command. Run it on the new site&rsquo;s server and the site adds itself here.
          </p>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          {/* The same columns as each line, named once. */}
          <div aria-hidden="true" className="hidden grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_1rem] gap-x-6 border-b border-[var(--color-rule-2)] bg-[var(--surface-head)] px-5 py-2.5 text-[13px] font-medium text-[var(--color-muted)] sm:grid">
            <span>Site</span>
            <span>Status</span>
            <span>Release</span>
            <span>Published</span>
            <span />
          </div>
          <ul className="divide-y divide-[var(--color-rule-2)]">
            {sites.map((site) => {
              const { word, tone } = condition(site);
              const status = site.status || {};
              const active = site.id === selectedId;
              const commit = commitOf(status.release);
              return (
                <li key={site.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(site.id)}
                    aria-haspopup="dialog"
                    aria-label={`${site.name}: ${word}. Open details`}
                    className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1 px-5 py-3.5 text-left transition-colors duration-150 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_1rem] ${active ? 'bg-[var(--color-paper-3)]' : 'hover:bg-[var(--color-paper-2)]'}`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-[var(--color-ink)]">{site.name}</span>
                      <span className="block truncate text-xs text-[var(--color-muted)]">{host(site.url)}</span>
                    </span>
                    <span className="min-w-0 text-right sm:text-left">
                      <span className={`block text-sm font-medium ${tone}`}>{word}</span>
                      <span className="block truncate text-xs text-[var(--color-muted)]">
                        {site.error ? 'Not answering the panel' : `Checked ${ago(site.checked_at) || 'never'}`}
                      </span>
                    </span>
                    <span className="hidden min-w-0 sm:block">
                      <span className="block truncate font-mono text-xs text-[var(--color-ink-2)]">{commit || 'Unknown'}</span>
                      <span className={`block truncate text-xs ${site.behind ? 'text-[var(--color-warn-ink)]' : 'text-[var(--color-muted)]'}`}>
                        {updating(status.update)
                          ? 'Updating now'
                          : site.behind && panel?.latest
                            ? `Newer: ${panel.latest.commit}`
                            : site.behind === false ? 'Latest release' : '\u00a0'}
                      </span>
                    </span>
                    <span className="hidden min-w-0 sm:block">
                      <span className="block truncate text-sm text-[var(--color-ink-2)]">
                        {status.last_published_at ? ago(status.last_published_at) : 'Never'}
                      </span>
                      <span className={`block truncate text-xs ${status.unpublished_changes ? 'text-[var(--color-warn-ink)]' : 'text-[var(--color-muted)]'}`}>
                        {status.unpublished_changes ? 'Changes not yet live' : 'Everything is live'}
                      </span>
                    </span>
                    <CaretRight className="hidden h-4 w-4 text-[var(--color-muted)] sm:block" />
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <Sheet open={Boolean(selected)} onOpenChange={(isOpen) => { if (!isOpen) { setSelectedId(null); if (searchParams.has('site')) setSearchParams({}, { replace: true }); } }}>
        <SheetContent>
          {selected && (
            <>
              <SheetHeader>
                <SheetTitle>{selected.name}</SheetTitle>
                <SheetDescription render={<div />}>
                  <a href={selected.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-[var(--color-ink)]">
                    {host(selected.url)} <ArrowUpRight className="h-3 w-3" />
                  </a>
                </SheetDescription>
              </SheetHeader>
              <SheetBody>
                <div className="divide-y divide-[var(--color-rule-2)]">
                  <section className="pb-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className={`text-base font-semibold ${selectedCondition.tone}`}>{selectedCondition.word}</p>
                        <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                          {selected.error ? selected.error : `Checked ${ago(selected.checked_at) || 'never'}`}
                        </p>
                      </div>
                      <Button variant="ghost" size="sm" className="px-3" onClick={() => check(selected)} disabled={busy === `check-${selected.id}`}>{(busy === `check-${selected.id}`) && <Spinner data-icon="inline-start" />}
                        {busy !== `check-${selected.id}` && <ArrowClockwise className="h-4 w-4" />}
                        Check now
                      </Button>
                    </div>
                  </section>

                  <Group title="Release">
                    <Fact label="Running">
                      <span className="font-mono text-xs">{commitOf(s.release) || 'Unknown'}</span>
                      {selected.behind === false && <span className="text-[var(--color-muted)]"> (the latest)</span>}
                    </Fact>
                    {selected.behind && panel?.latest && (
                      <Fact label="Latest">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="font-mono text-xs">{panel.latest.commit}</span>
                          {!updating(s.update) && !selected.error && (
                            <Button variant="go" size="sm" onClick={() => upgrade(selected)} disabled={busy === `upgrade-${selected.id}`}>{(busy === `upgrade-${selected.id}`) && <Spinner data-icon="inline-start" />}Update</Button>
                          )}
                        </div>
                      </Fact>
                    )}
                    {s.update && (
                      <Fact label="Last update">
                        <span className={s.update.status === 'failed' ? 'text-[var(--color-danger)]' : ''}>{s.update.message}</span>
                        {s.update.at && <span className="block text-xs text-[var(--color-muted)]">{ago(s.update.at)}</span>}
                      </Fact>
                    )}
                  </Group>

                  <section className="py-4">
                    <div className="mb-1.5 flex items-baseline justify-between gap-3">
                      <h3 className="text-[13px] font-semibold text-[var(--color-ink)]">People</h3>
                      {peopleReady && !people.error && (
                        <span className="text-xs text-[var(--color-muted)]">{people.list.length === 1 ? '1 person signs in' : `${people.list.length} people sign in`}</span>
                      )}
                    </div>
                    {!peopleReady ? (
                      <div className="space-y-2 py-1"><div className="skeleton h-9 rounded-md" /><div className="skeleton h-9 rounded-md" /></div>
                    ) : people.error ? (
                      <p className="text-sm text-[var(--color-danger)]">{people.error}</p>
                    ) : people.list.length === 0 ? (
                      <p className="text-sm text-[var(--color-muted)]">Nobody signs in here yet. Open the dashboard to make the overall admin.</p>
                    ) : (
                      <ul className="divide-y divide-[var(--color-rule)]">
                        {people.list.map((person) => (
                          <li key={person.id} className="flex items-center gap-3 py-2.5">
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium text-[var(--color-ink)]">{person.name}</span>
                              <span className="block truncate text-xs text-[var(--color-muted)]">{person.email}</span>
                            </span>
                            {person.is_owner ? (
                              <span className="shrink-0 text-xs text-[var(--color-muted)]">Overall admin</span>
                            ) : (
                              <>
                                <SelectField
                                  size="sm"
                                  className="w-28 shrink-0"
                                  value={person.role}
                                  disabled={busy === `person-${person.id}`}
                                  aria-label={`Role for ${person.name}`}
                                  onValueChange={(role) => changeRole(person, role)}
                                  options={people.roles.map((role) => ({ value: role.name, label: role.name.charAt(0).toUpperCase() + role.name.slice(1) }))}
                                />
                                <Button variant="destructive-ghost" size="icon" aria-label={`Remove ${person.name}`} onClick={() => removePerson(person)} disabled={busy === `person-${person.id}`}>{(busy === `person-${person.id}`) && <Spinner data-icon="inline-start" />}
                                  {busy !== `person-${person.id}` && <Trash className="h-4 w-4" />}
                                </Button>
                              </>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="mt-2 flex min-w-0 items-center gap-3">
                      <Link to={`/dashboard/deployments/${selected.id}/people`} className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-[var(--color-blue-ink)] hover:underline">
                        <Plus className="h-3.5 w-3.5" /> Add a person
                      </Link>
                      <DoneNote className="text-xs">{peopleDone}</DoneNote>
                    </div>
                  </section>

                  <Group title="Publishing">
                    <Fact label="Last published">{s.last_published_at ? ago(s.last_published_at) : 'Never'}</Fact>
                    <Fact label="Changes">
                      {s.unpublished_changes
                        ? <span className="text-[var(--color-warn-ink)]">Not yet published</span>
                        : 'All published'}
                    </Fact>
                  </Group>

                  <Group title="Content">
                    <Fact label="Pages">{s.pages ?? '—'}</Fact>
                    <Fact label="Blog posts">{s.posts ?? '—'}</Fact>
                    <Fact label="Enquiries">{s.enquiries_this_month ?? 0} in the last 30 days</Fact>
                  </Group>

                  {/* Sites built elsewhere that read content here, from the keys made in its Settings. */}
                  {Array.isArray(s.api_keys) && (
                    <Group title="API keys">
                      {s.api_keys.length === 0 ? (
                        <p className="py-1.5 text-sm text-[var(--color-muted)]">None. No outside site reads content from it.</p>
                      ) : s.api_keys.map((key, index) => (
                        <Fact key={`${key.name}-${index}`} label={key.name}>
                          {key.last_used_at
                            ? `${plural(key.requests, 'request')}, last ${ago(key.last_used_at)}${key.last_origin ? ` from ${key.last_origin}` : ''}`
                            : 'Not used yet'}
                        </Fact>
                      ))}
                    </Group>
                  )}

                  <Group title="Site">
                    <Fact label="Theme">{s.theme || 'Default'}</Fact>
                    <Fact label="Overall admin">
                      {s.owner || '—'}
                      {s.owner && s.owner_signed_up === false && (
                        <span className="block text-xs text-[var(--color-muted)]">Made the first time you open the dashboard</span>
                      )}
                    </Fact>
                    <Fact label="PHP / Laravel">{s.php ? `${s.php} / ${s.laravel}` : '—'}</Fact>
                  </Group>
                </div>
              </SheetBody>
              <SheetFooter>
                <div className="flex items-center gap-2">
                  <Button onClick={() => open(selected)} disabled={busy === `open-${selected.id}`}>{(busy === `open-${selected.id}`) && <Spinner data-icon="inline-start" />}
                    Open dashboard
                    {busy !== `open-${selected.id}` && <ArrowUpRight className="h-3.5 w-3.5" />}
                  </Button>
                  <DoneNote>{opened}</DoneNote>

                  <span className="ml-auto flex items-center gap-1">
                    <Button variant="ghost" size="icon" aria-label={`Edit ${selected.name}`} title="Edit" onClick={() => startEditing(selected)}>
                      <PencilSimpleLine className="h-4 w-4" />
                    </Button>
                    <Button variant="destructive-ghost" size="icon" aria-label={`Stop managing ${selected.name}`} title="Stop managing" onClick={() => remove(selected)} disabled={busy === `remove-${selected.id}`}>{(busy === `remove-${selected.id}`) && <Spinner data-icon="inline-start" />}
                      {busy !== `remove-${selected.id}` && <Trash className="h-4 w-4" />}
                    </Button>
                  </span>
                </div>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={Boolean(joining && joining !== 'loading')} onOpenChange={(open) => { if (!open) setJoining(null); }}><DialogContent>
        <DialogHeader><DialogTitle>Add a site</DialogTitle></DialogHeader>
        <DialogBody className="space-y-4">
          <p className="text-sm leading-6 text-[var(--color-ink-2)]">
            On the new site&rsquo;s server, in its folder, run:
          </p>
          <div className="flex items-start gap-2">
            <code className="block min-w-0 flex-1 break-all rounded-md bg-[var(--color-paper-3)] px-3 py-2.5 font-mono text-xs leading-5 text-[var(--color-ink)]">
              {joining?.command}
            </code>
            <Button variant="ghost" size="icon" aria-label={copied ? 'Command copied' : 'Copy the command'} title={copied || 'Copy'} onClick={copyCommand}>
              <ActionIcon done={copied} icon={Copy} className="h-4 w-4" />
            </Button>
          </div>
          <p className="text-xs leading-5 text-[var(--color-muted)]">
            The site makes its own key and adds itself here once the panel can reach it. The code works once and lasts a day. The site needs its public address in APP_URL first.
          </p>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="ghost" className="px-3" onClick={() => { setJoining(null); startEditing('new'); }}>Enter a key instead</Button>
          <Button type="button" onClick={finishJoining}>Done</Button>
        </DialogFooter>
      </DialogContent></Dialog>

      <Dialog open={editing !== null} onOpenChange={(open) => { if (!open) setEditing(null); }}><DialogContent>
        <form onSubmit={save}>
          <DialogHeader><DialogTitle>{editing === 'new' ? 'Add a site' : `Edit ${editing?.name || ''}`}</DialogTitle></DialogHeader>
          <DialogBody className="space-y-4">
            <Input label="Name" value={form.name} error={errors.name} required onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Input label="Address" type="url" placeholder="https://example.com" value={form.url} error={errors.url} required onChange={(e) => setForm({ ...form, url: e.target.value })} />
            <div>
              <Input
                label="Fleet key"
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={form.key}
                error={errors.key}
                required={editing === 'new'}
                placeholder={editing === 'new' ? 'tuxfleet_…' : 'Leave empty to keep the current key'}
                onChange={(e) => setForm({ ...form, key: e.target.value })}
              />
              {!errors.key && (
                <p className="mt-1.5 text-xs text-[var(--color-muted)]">
                  Run <code className="font-mono">php artisan fleet:key</code> on the site&rsquo;s server and paste what it prints. The panel checks it can reach the site before saving.
                </p>
              )}
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button type="submit" disabled={submitting}>{submitting && <Spinner data-icon="inline-start" />}{editing === 'new' ? 'Add site' : 'Save'}</Button>
          </DialogFooter>
        </form>
      </DialogContent></Dialog>
    </div>
  );
}
