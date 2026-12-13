import { useCallback, useEffect, useMemo, useState } from 'react';
import SelectField from '@/components/ui/SelectField';
import { toast } from '@/components/shadcn/toast';
import { Key, Plus, Trash } from '../lib/icons';
import { strongPassword } from '../lib/strongPassword';
import SetPasswordDialog from './SetPasswordDialog';
import { DoneNote } from './ui/Done';
import { useDone } from '../lib/useDone';
import { apiErrorMessage, deploymentAPI, userAPI } from '../lib/api';
import { useConfirm } from '../lib/confirm';
import { Badge } from '@/components/shadcn/badge';
import { Button } from '@/components/shadcn/button';
import { Spinner } from '@/components/shadcn/spinner';
import Input from './ui/Input';
import { Card } from '@/components/shadcn/card';
import { ListSkeleton } from './ui/Skeleton';
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/shadcn/dialog';
import { Table, TableBody, TableCell, TableHeadCell, TableHeader, TableRow } from './ui/Table';

const label = (role) => role.charAt(0).toUpperCase() + role.slice(1);
const host = (url) => url.replace(/^https?:\/\//, '');
const blank = { site: '', name: '', email: '', password: '', role: 'editor' };
const ALL = 'all';

// The API for one site's people: this panel's own, or a managed site's.
const apiFor = (siteId) => (siteId == null ? userAPI : deploymentAPI.people(siteId));
const keyOf = (person) => `${person.site_id ?? 'panel'}:${person.id}`;

/**
 * Everyone who signs in, on the control panel and on every site it manages,
 * for the panel's overall admin. Each person carries the site they belong to,
 * and every change goes to that site, under its own rules.
 */
export default function EveryonePanel({ meId }) {
  const confirm = useConfirm();
  const [people, setPeople] = useState([]);
  const [sites, setSites] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState(ALL);
  const [saving, setSaving] = useState(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [settingPassword, setSettingPassword] = useState(null);
  const [showStart, setShowStart] = useState(false);
  const [done, flash] = useDone();

  const load = useCallback(async () => {
    try {
      const response = await deploymentAPI.everyone();
      setPeople(response.data.data || []);
      setSites(response.data.sites || []);
      setRoles(response.data.roles || []);
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not load the people on your sites') });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const siteOf = useCallback((id) => sites.find((site) => (site.id ?? null) === (id ?? null)), [sites]);
  const shown = useMemo(
    () => (filter === ALL ? people : people.filter((person) => String(person.site_id ?? 'panel') === filter)),
    [people, filter],
  );
  const unreachable = sites.filter((site) => site.error);

  const changeRole = async (person, role) => {
    setSaving(keyOf(person));
    try {
      const response = await apiFor(person.site_id).update(person.id, { role });
      setPeople((all) => all.map((p) => (keyOf(p) === keyOf(person) ? { ...response.data.data, site_id: person.site_id } : p)));
      flash(`${person.name} is now ${role === 'admin' ? 'an' : 'a'} ${role} on ${siteOf(person.site_id)?.name}`, 4000);
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not change that role') });
    } finally {
      setSaving(null);
    }
  };

  const remove = async (person) => {
    const site = siteOf(person.site_id)?.name;
    if (!(await confirm({
      title: `Remove ${person.name}?`,
      message: `They will be signed out of ${site} and can no longer sign in there.`,
      confirmLabel: 'Remove',
      danger: true,
    }))) return;
    setSaving(keyOf(person));
    try {
      await apiFor(person.site_id).remove(person.id);
      setPeople((all) => all.filter((p) => keyOf(p) !== keyOf(person)));
      flash(`Removed ${person.name} from ${site}`, 4000);
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not remove them') });
    } finally {
      setSaving(null);
    }
  };

  const openAdd = () => {
    setErrors({});
    setForm({ ...blank, site: filter === ALL ? 'panel' : filter });
    setAdding(true);
  };

  const add = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setErrors({});
    const siteId = form.site === 'panel' ? null : Number(form.site);
    const { site: _site, ...person } = form;
    try {
      const response = await apiFor(siteId).create(person);
      setPeople((all) => [...all, { ...response.data.data, site_id: siteId }]);
      flash(`Added ${person.name} to ${siteOf(siteId)?.name}. Pass on their password; they can sign in now.`, 6000);
      setAdding(false);
      setShowStart(false);
    } catch (error) {
      setErrors(Object.fromEntries(Object.entries(error.response?.data?.errors || {}).map(([key, value]) => [key, value[0]])));
      if (!error.response?.data?.errors) toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not add them') });
    } finally {
      setSubmitting(false);
    }
  };

  const count = (site) => people.filter((p) => (p.site_id ?? null) === (site.id ?? null)).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-heading">Users</h1>
          <p className="page-deck">Everyone who signs in, here and on every site you manage.</p>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <DoneNote className="mr-1">{done}</DoneNote>
          <SelectField
            className="max-w-64"
            aria-label="Show people on"
            value={filter}
            onValueChange={setFilter}
            options={[
              { value: ALL, label: `All sites (${people.length})` },
              ...sites.map((site) => ({
                value: String(site.id ?? 'panel'),
                label: `${site.name} (${site.error ? 'unreachable' : count(site)})`,
                disabled: Boolean(site.error),
              })),
            ]}
          />
          <Button onClick={openAdd}>
            <Plus className="h-4 w-4" weight="bold" />
            Add person
          </Button>
        </div>
      </div>

      {unreachable.length > 0 && (
        <p className="text-sm text-[var(--color-warn-ink)]">
          {unreachable.map((site) => `${site.name}: ${site.error}`).join(' ')}
        </p>
      )}

      {loading ? (
        <ListSkeleton rows={5} />
      ) : (
        <Card>
          <Table>
            <TableHeader><TableRow>
              <TableHeadCell>Person</TableHeadCell>
              <TableHeadCell>Site</TableHeadCell>
              <TableHeadCell>Role</TableHeadCell>
              <TableHeadCell className="text-right"><span className="sr-only">Password and remove</span></TableHeadCell>
            </TableRow></TableHeader>
            <TableBody>{shown.map((person) => {
              const site = siteOf(person.site_id);
              const isMe = person.site_id == null && person.id === meId;
              const locked = person.is_owner || isMe;
              const busy = saving === keyOf(person);
              return (
                <TableRow key={keyOf(person)}>
                  <TableCell className="min-w-56">
                    <div className="flex items-center gap-2 font-semibold text-[var(--color-ink)]">
                      {person.name}
                      {person.is_owner && <Badge variant="primary">Overall admin</Badge>}
                      {isMe && !person.is_owner && <Badge>You</Badge>}
                    </div>
                    <div className="mt-1 text-xs text-[var(--color-muted)]">{person.email}</div>
                  </TableCell>
                  <TableCell className="min-w-40">
                    <div className="text-sm text-[var(--color-ink-2)]">{site?.name}</div>
                    {site && <div className="mt-1 text-xs text-[var(--color-muted)]">{host(site.url)}</div>}
                  </TableCell>
                  <TableCell className="min-w-40">
                    {locked ? (
                      <span className="text-sm text-[var(--color-ink-2)]">{label(person.role)}</span>
                    ) : (
                      <SelectField
                        className="max-w-40"
                        value={person.role}
                        disabled={busy}
                        aria-label={`Role for ${person.name} on ${site?.name}`}
                        onValueChange={(role) => changeRole(person, role)}
                        options={roles.map((role) => ({ value: role.name, label: label(role.name) }))}
                      />
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right">
                    {/* On a managed site every password can be set; here, the
                        overall admin's is theirs alone. */}
                    {(person.site_id != null || !person.is_owner || isMe) && (
                      <Button variant="ghost" size="icon" aria-label={`Set a password for ${person.name} on ${site?.name}`} title="Set password" onClick={() => setSettingPassword(person)}>
                        <Key className="h-4 w-4" />
                      </Button>
                    )}
                    {!locked && (
                      <Button variant="destructive-ghost" size="icon" aria-label={`Remove ${person.name} from ${site?.name}`} onClick={() => remove(person)} disabled={busy}>{busy && <Spinner data-icon="inline-start" />}
                        {!busy && <Trash className="h-4 w-4" />}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}</TableBody>
          </Table>
        </Card>
      )}

      {roles.length > 0 && (
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {roles.map((role) => (
            <div key={role.name}>
              <dt className="text-sm font-semibold text-[var(--color-ink)]">{label(role.name)}</dt>
              <dd className="mt-1 text-sm leading-5 text-[var(--color-muted)]">{role.description}</dd>
            </div>
          ))}
        </dl>
      )}

      <SetPasswordDialog
        person={settingPassword}
        self={settingPassword != null && settingPassword.site_id == null && settingPassword.id === meId}
        where={settingPassword ? siteOf(settingPassword.site_id)?.name : null}
        onClose={() => setSettingPassword(null)}
        onDone={flash}
        save={(password) => apiFor(settingPassword.site_id).update(settingPassword.id, { password })}
      />

      <Dialog open={adding} onOpenChange={(open) => { if (!open) setAdding(false); }}><DialogContent className="max-w-lg">
        <form onSubmit={add}>
          <DialogHeader><DialogTitle>Add a person</DialogTitle></DialogHeader>
          <DialogBody className="space-y-4">
            <div className="flex flex-col">
              <label htmlFor="new-site" className="mb-1.5 text-sm font-medium text-[var(--color-ink-2)]">Site</label>
              <SelectField
                id="new-site"
                value={form.site}
                onValueChange={(site) => setForm({ ...form, site })}
                options={sites.filter((site) => !site.error).map((site) => ({ value: String(site.id ?? 'panel'), label: `${site.name} (${host(site.url)})` }))}
              />
            </div>
            <Input label="Name" value={form.name} error={errors.name} required onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Input label="Email" type="email" value={form.email} error={errors.email} required onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <div>
              <Input label="Starting password" type={showStart ? 'text' : 'password'} autoComplete="new-password" spellCheck={false} value={form.password} error={errors.password} required minLength={8} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              <button
                type="button"
                className="mt-1.5 text-sm font-medium text-[var(--color-ink-2)] underline-offset-4 hover:text-[var(--color-ink)] hover:underline"
                onClick={() => { setForm({ ...form, password: strongPassword() }); setShowStart(true); }}
              >
                Generate a strong one
              </button>
            </div>
            <div className="flex flex-col">
              <label htmlFor="new-person-role" className="mb-1.5 text-sm font-medium text-[var(--color-ink-2)]">Role</label>
              <SelectField
                id="new-person-role"
                value={form.role}
                onValueChange={(role) => setForm({ ...form, role })}
                options={roles.map((role) => ({ value: role.name, label: label(role.name) }))}
              />
              {/* Room for two lines, so switching roles never resizes the window. */}
              <p className="mt-1.5 min-h-[2lh] text-xs text-[var(--color-muted)]">{roles.find((role) => role.name === form.role)?.description}</p>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAdding(false)}>Cancel</Button>
            <Button type="submit" disabled={submitting}>{submitting && <Spinner data-icon="inline-start" />}Add person</Button>
          </DialogFooter>
        </form>
      </DialogContent></Dialog>
    </div>
  );
}
