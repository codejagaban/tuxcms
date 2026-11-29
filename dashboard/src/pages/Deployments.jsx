import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { ArrowClockwise, ArrowUpRight, Copy, IconUsers, PencilSimpleLine, Plus, Trash } from '../lib/icons';
import { apiErrorMessage, deploymentAPI } from '../lib/api';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import { Card } from '../components/ui/Card';
import { ListSkeleton } from '../components/ui/Skeleton';
import { Modal, ModalContent, ModalFooter, ModalHeader, ModalTitle } from '../components/ui/Modal';
import { Table, TableBody, TableCell, TableHeadCell, TableHeader, TableRow } from '../components/ui/Table';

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

// An update the site is waiting on or working through.
const updating = (update) => ['queued', 'running'].includes(update?.status);

/**
 * The control panel: every install of TuxCMS, how each one is doing, and a
 * way into each one's dashboard without a password. Only the overall admin of
 * the install that is the panel sees this screen; the API checks the same.
 */
export default function Deployments() {
  const [sites, setSites] = useState([]);
  const [panel, setPanel] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(null);
  const [checkingAll, setCheckingAll] = useState(false);
  const [editing, setEditing] = useState(null); // null, 'new' or a site
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [joining, setJoining] = useState(null); // null, 'loading' or the code

  const load = useCallback(async () => {
    try {
      const response = await deploymentAPI.list();
      setSites(response.data.data || []);
      setPanel(response.data.panel || null);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not load the deployments'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const replace = (site) => setSites((all) => all.map((s) => (s.id === site.id ? site : s)));

  const checkAll = async () => {
    setCheckingAll(true);
    try {
      const response = await deploymentAPI.checkAll();
      setSites(response.data.data || []);
      const down = (response.data.data || []).filter((s) => s.error).length;
      if (down) toast.error(`${plural(down, 'site')} could not be reached`);
      else toast.success('Every site answered');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not check the sites'));
    } finally {
      setCheckingAll(false);
    }
  };

  const check = async (site) => {
    setBusy(`check-${site.id}`);
    try {
      const response = await deploymentAPI.check(site.id);
      replace(response.data.data);
      if (response.data.data.error) toast.error(`${site.name}: ${response.data.data.error}`);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not check that site'));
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
      if (created) toast.success(`Made the overall admin account on ${site.name}`);
    } catch (error) {
      tab?.close();
      toast.error(apiErrorMessage(error, `Could not open ${site.name}`));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (site) => {
    if (!window.confirm(`Stop managing ${site.name} here? The site keeps running; the panel just forgets it.`)) return;
    setBusy(`remove-${site.id}`);
    try {
      await deploymentAPI.remove(site.id);
      setSites((all) => all.filter((s) => s.id !== site.id));
      toast.success(`${site.name} is no longer managed here`);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not remove it'));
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
      toast.error(apiErrorMessage(error, 'Could not make a join code'));
    }
  };

  const copyCommand = async () => {
    try {
      await navigator.clipboard.writeText(joining.command);
      toast.success('Copied the command');
    } catch {
      toast.error('Could not copy; select the command and copy it yourself');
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
    if (!window.confirm(`Update ${site.name} to release ${latest}? It backs itself up first and switches back if anything fails.`)) return;
    setBusy(`upgrade-${site.id}`);
    try {
      const response = await deploymentAPI.upgrade(site.id);
      replace(response.data.data);
      toast.success(`${site.name} will update within five minutes`);
    } catch (error) {
      toast.error(apiErrorMessage(error, `Could not ask ${site.name} to update`));
    } finally {
      setBusy(null);
    }
  };

  const updatePanel = async () => {
    if (!window.confirm(`Update this panel to release ${panel?.latest?.commit}? It backs itself up first and switches back if anything fails.`)) return;
    setBusy('self-update');
    try {
      const response = await deploymentAPI.selfUpdate();
      setPanel((current) => ({ ...current, update: response.data.data }));
      toast.success('This panel will update within five minutes');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not queue the update'));
    } finally {
      setBusy(null);
    }
  };

  const panelBehind = Boolean(panel?.latest && panel?.release && panel.release.split(' ')[0] !== panel.latest.commit);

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
        toast.success(`${form.name} is in the panel. Use People to add who signs in there.`);
      } else {
        const response = await deploymentAPI.update(editing.id, form);
        replace(response.data.data);
        toast.success(`Saved ${form.name}`);
      }
      setEditing(null);
    } catch (error) {
      setErrors(Object.fromEntries(Object.entries(error.response?.data?.errors || {}).map(([key, value]) => [key, value[0]])));
      if (!error.response?.data?.errors) toast.error(apiErrorMessage(error, 'Could not save it'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-heading">Deployments</h1>
          <p className="page-deck">
            Every TuxCMS site this panel manages.
            {panel?.release && <> This panel runs <span className="font-mono text-[13px]">{panel.release.split(' ')[0]}</span>{panel?.latest && !panelBehind ? ', the latest release' : ''}.</>}
          </p>
          {panelBehind && (
            <p className="mt-2 flex flex-wrap items-center gap-3 text-sm text-[var(--color-warn-ink)]">
              {updating(panel.update)
                ? panel.update.message
                : <>Release <span className="font-mono text-[13px]">{panel.latest.commit}</span> is out.</>}
              {!updating(panel.update) && (
                <Button variant="secondary" size="sm" onClick={updatePanel} isLoading={busy === 'self-update'}>Update this panel</Button>
              )}
            </p>
          )}
          {panel?.update?.status === 'failed' && !panelBehind && (
            <p className="mt-2 text-sm text-[var(--color-danger)]">Last update failed: {panel.update.message}</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {sites.length > 0 && (
            <Button variant="icon" onClick={checkAll} isLoading={checkingAll} className="px-3">
              {!checkingAll && <ArrowClockwise className="h-4 w-4" />}
              Check all
            </Button>
          )}
          <Button onClick={startJoining} isLoading={joining === 'loading'}>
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
        <Card>
          <Table>
            <TableHeader><TableRow>
              <TableHeadCell>Site</TableHeadCell>
              <TableHeadCell>Health</TableHeadCell>
              <TableHeadCell>Published</TableHeadCell>
              <TableHeadCell>Content</TableHeadCell>
              <TableHeadCell className="text-right"><span className="sr-only">Actions</span></TableHeadCell>
            </TableRow></TableHeader>
            <TableBody>{sites.map((site) => {
              const s = site.status || {};
              const commit = (s.release || '').split(' ')[0];
              return (
                <TableRow key={site.id}>
                  <TableCell className="min-w-44">
                    <div className="font-semibold text-[var(--color-ink)]">{site.name}</div>
                    <a href={site.url} target="_blank" rel="noreferrer" className="mt-1 block text-xs text-[var(--color-muted)] hover:text-[var(--color-ink)]">
                      {site.url.replace(/^https?:\/\//, '')}
                    </a>
                    {commit && (
                      <div className={`mt-1 text-xs ${site.behind ? 'text-[var(--color-warn-ink)]' : 'text-[var(--color-muted)]'}`} title={s.release}>
                        Release <span className="font-mono">{commit}</span>
                        {site.behind === false && ', the latest'}
                        {site.behind && panel?.latest && <>, behind <span className="font-mono">{panel.latest.commit}</span></>}
                      </div>
                    )}
                    {s.update && (updating(s.update) || s.update.status === 'failed' || (s.update.status === 'done' && !site.behind)) && (
                      <div className={`mt-1 max-w-64 text-xs ${s.update.status === 'failed' ? 'text-[var(--color-danger)]' : 'text-[var(--color-muted)]'}`}>
                        {s.update.message}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    {site.error ? (
                      <Badge variant="danger" title={site.error}>Can&rsquo;t reach</Badge>
                    ) : (
                      <Badge variant="success">Up</Badge>
                    )}
                    <div className="mt-1.5 max-w-48 text-xs text-[var(--color-muted)]">
                      {site.error ? site.error : `Checked ${ago(site.checked_at) || 'never'}`}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm text-[var(--color-ink-2)]">{s.last_published_at ? ago(s.last_published_at) : 'Never published'}</div>
                    {s.unpublished_changes && <div className="mt-1 text-xs text-[var(--color-warn-ink)]">Unpublished changes</div>}
                  </TableCell>
                  <TableCell>
                    {site.status ? (
                      <>
                        <div className="text-sm text-[var(--color-ink-2)]">{plural(s.pages ?? 0, 'page')}, {plural(s.posts ?? 0, 'post')}</div>
                        <div className="mt-1 text-xs text-[var(--color-muted)]">
                          {s.enquiries_this_month === 1 ? '1 enquiry' : `${s.enquiries_this_month ?? 0} enquiries`} in 30 days
                        </div>
                      </>
                    ) : <span className="text-sm text-[var(--color-muted)]">Not checked yet</span>}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      {site.behind && !updating(s.update) && !site.error && (
                        <Button variant="secondary" size="sm" onClick={() => upgrade(site)} isLoading={busy === `upgrade-${site.id}`}>Update</Button>
                      )}
                      <Button variant="secondary" size="sm" onClick={() => open(site)} isLoading={busy === `open-${site.id}`} title={s.owner_signed_up === false ? `Opening makes the ${s.owner} account there` : undefined}>
                        Open
                        {busy !== `open-${site.id}` && <ArrowUpRight className="h-3.5 w-3.5" />}
                      </Button>
                      <Link
                        to={`/dashboard/deployments/${site.id}/people`}
                        aria-label={`People on ${site.name}`}
                        title="People"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--color-muted)] transition-colors duration-150 hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)]"
                      >
                        <IconUsers className="h-4 w-4" />
                      </Link>
                      <Button variant="icon" size="icon" aria-label={`Check ${site.name}`} isLoading={busy === `check-${site.id}`} onClick={() => check(site)}>
                        {busy !== `check-${site.id}` && <ArrowClockwise className="h-4 w-4" />}
                      </Button>
                      <Button variant="icon" size="icon" aria-label={`Edit ${site.name}`} onClick={() => startEditing(site)}>
                        <PencilSimpleLine className="h-4 w-4" />
                      </Button>
                      <Button variant="iconDanger" size="icon" aria-label={`Stop managing ${site.name}`} isLoading={busy === `remove-${site.id}`} onClick={() => remove(site)}>
                        {busy !== `remove-${site.id}` && <Trash className="h-4 w-4" />}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}</TableBody>
          </Table>
        </Card>
      )}

      <Modal isOpen={Boolean(joining && joining !== 'loading')} onClose={() => setJoining(null)} aria-label="Add a site">
        <ModalHeader onClose={() => setJoining(null)}><ModalTitle>Add a site</ModalTitle></ModalHeader>
        <ModalContent className="space-y-4">
          <p className="text-sm leading-6 text-[var(--color-ink-2)]">
            On the new site&rsquo;s server, in its folder, run:
          </p>
          <div className="flex items-start gap-2">
            <code className="block min-w-0 flex-1 break-all rounded-md bg-[var(--color-paper-3)] px-3 py-2.5 font-mono text-[13px] leading-5 text-[var(--color-ink)]">
              {joining?.command}
            </code>
            <Button variant="icon" size="icon" aria-label="Copy the command" onClick={copyCommand}>
              <Copy className="h-4 w-4" />
            </Button>
          </div>
          <p className="text-xs leading-5 text-[var(--color-muted)]">
            The site makes its own key and adds itself here once the panel can reach it. The code works once and lasts a day. The site needs its public address in APP_URL first.
          </p>
        </ModalContent>
        <ModalFooter>
          <Button type="button" variant="icon" className="px-3" onClick={() => { setJoining(null); startEditing('new'); }}>Enter a key instead</Button>
          <Button type="button" onClick={finishJoining}>Done</Button>
        </ModalFooter>
      </Modal>

      <Modal isOpen={editing !== null} onClose={() => setEditing(null)} aria-label={editing === 'new' ? 'Add a site' : 'Edit a site'}>
        <form onSubmit={save}>
          <ModalHeader onClose={() => setEditing(null)}><ModalTitle>{editing === 'new' ? 'Add a site' : `Edit ${editing?.name || ''}`}</ModalTitle></ModalHeader>
          <ModalContent className="space-y-4">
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
          </ModalContent>
          <ModalFooter>
            <Button type="button" variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
            <Button type="submit" isLoading={submitting}>{editing === 'new' ? 'Add site' : 'Save'}</Button>
          </ModalFooter>
        </form>
      </Modal>
    </div>
  );
}
