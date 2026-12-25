import { Badge } from '@/components/shadcn/badge';
import SelectField from '@/components/ui/SelectField';
import { useCallback, useEffect, useState } from 'react';
import { toast } from '@/components/shadcn/toast';
import { Key, Plus, Trash } from '../lib/icons';
import { strongPassword } from '../lib/strongPassword';
import SetPasswordDialog from './SetPasswordDialog';
import { DoneNote } from './ui/Done';
import { useDone } from '../lib/useDone';
import { apiErrorMessage } from '../lib/api';
import { useConfirm } from '../lib/confirm';
import { Button } from '@/components/shadcn/button';
import { Spinner } from '@/components/shadcn/spinner';
import Input from './ui/Input';
import { Card } from '@/components/shadcn/card';
import { ListSkeleton } from './ui/Skeleton';
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/shadcn/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/shadcn/table';
import { showShortDate } from '../lib/dates';

const label = (role) => role.charAt(0).toUpperCase() + role.slice(1);
const blank = { name: '', email: '', password: '', role: 'editor' };

/**
 * The people who sign in to a site and what each may do: this site's, on the
 * Users screen, or another site's, from the control panel. `api` lists,
 * creates, updates and removes them; `meId` is the account signed in here,
 * which cannot change its own role or remove itself.
 *
 * The overall admin is marked and cannot be changed or removed, so the site
 * always keeps someone who can run it. The API checks the same.
 *
 * With `invites` (TuxCMS Cloud) people are invited by email instead, since an
 * account can belong to other sites: only its owner sets its password, and
 * removing someone takes them off this site only.
 */
export default function PeopleManager({ api, meId = null, heading, deck, invites = null }) {
  const confirm = useConfirm();
  const [people, setPeople] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [settingPassword, setSettingPassword] = useState(null);
  const [showStart, setShowStart] = useState(false);
  const [done, flash] = useDone();
  const [pending, setPending] = useState([]);
  const [inviting, setInviting] = useState(false);
  const [invite, setInvite] = useState({ email: '', role: 'editor' });

  const load = useCallback(async () => {
    try {
      const response = await api.list();
      setPeople(response.data.data || []);
      setRoles(response.data.roles || []);
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not load the people who sign in') });
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => { load(); }, [load]);

  const loadInvites = useCallback(async () => {
    if (!invites) return;
    try {
      const response = await invites.list();
      setPending(response.data.data || []);
    } catch {
      // The people list still works; the invitations show on the next visit.
    }
  }, [invites]);

  useEffect(() => { loadInvites(); }, [loadInvites]);

  const sendInvite = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setErrors({});
    try {
      await invites.create(invite);
      flash(`Invited ${invite.email}. The link works for 7 days.`, 6000);
      setInviting(false);
      setInvite({ email: '', role: 'editor' });
      loadInvites();
    } catch (error) {
      setErrors(Object.fromEntries(Object.entries(error.response?.data?.errors || {}).map(([key, value]) => [key, value[0]])));
      if (!error.response?.data?.errors) toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not send the invitation') });
    } finally {
      setSubmitting(false);
    }
  };

  const withdraw = async (item) => {
    if (!(await confirm({ title: `Withdraw the invitation to ${item.email}?`, message: 'The link in their email will stop working.', confirmLabel: 'Withdraw', danger: true }))) return;
    try {
      await invites.remove(item.id);
      setPending((all) => all.filter((p) => p.id !== item.id));
      flash(`Withdrawn`, 3000);
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not withdraw it') });
    }
  };

  const changeRole = async (person, role) => {
    setSaving(person.id);
    try {
      const response = await api.update(person.id, { role });
      setPeople((all) => all.map((p) => (p.id === person.id ? response.data.data : p)));
      flash(`${person.name} is now ${role === 'admin' ? 'an' : 'a'} ${role}`, 4000);
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not change that role') });
    } finally {
      setSaving(null);
    }
  };

  // The overall admin's password is theirs alone to set; from the control
  // panel, which they run, every password on the site can be set.
  const maySetPassword = (person) => (invites ? person.id === meId : meId == null || !person.is_owner || person.id === meId);

  const remove = async (person) => {
    if (!(await confirm({
      title: `Remove ${person.name}?`,
      message: invites ? 'They lose access to this site. Their account and any other sites stay theirs.' : 'They will be signed out and can no longer sign in.',
      confirmLabel: 'Remove',
      danger: true,
    }))) return;
    setSaving(person.id);
    try {
      await api.remove(person.id);
      setPeople((all) => all.filter((p) => p.id !== person.id));
      flash(`Removed ${person.name}`, 4000);
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not remove them') });
    } finally {
      setSaving(null);
    }
  };

  const add = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setErrors({});
    try {
      const response = await api.create(form);
      setPeople((all) => [...all, response.data.data].sort((a, b) => a.name.localeCompare(b.name)));
      flash(`Added ${form.name}. Pass on their password; they can sign in now.`, 6000);
      setAdding(false);
      setForm(blank);
      setShowStart(false);
    } catch (error) {
      setErrors(Object.fromEntries(Object.entries(error.response?.data?.errors || {}).map(([key, value]) => [key, value[0]])));
      if (!error.response?.data?.errors) toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not add them') });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    // Two short columns read badly stretched across a wide screen, so the
    // whole screen is held to the same width as Settings and API.
    <div className="mx-auto max-w-[68rem] space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          {heading}
          {deck && <p className="page-deck">{deck}</p>}
        </div>
        <div className="flex min-w-0 items-center">
          {/* The gap belongs to the note, so the button is not pushed in
              from the edge while the note is empty. */}
          <DoneNote className="mr-3 empty:mr-0">{done}</DoneNote>
          <Button onClick={() => (invites ? setInviting(true) : setAdding(true))}>
            <Plus className="h-4 w-4" weight="bold" />
            {invites ? 'Invite person' : 'Add person'}
          </Button>
        </div>
      </div>

      {loading ? (
        <ListSkeleton rows={4} />
      ) : (
        <Card>
          <Table>
            <TableHeader><TableRow>
              <TableHead>Person</TableHead>
              <TableHead className="hidden md:table-cell">Role</TableHead>
              <TableHead className="text-right"><span className="sr-only">Password and remove</span></TableHead>
            </TableRow></TableHeader>
            <TableBody>{people.map((person) => {
              const locked = person.is_owner || person.id === meId;
              // Shown in its own column, and under the name on a phone, where
              // a third column would push the row off the screen.
              const role = locked ? (
                <span className="text-sm text-[var(--color-ink-2)]">{label(person.role)}</span>
              ) : (
                <SelectField
                  className="max-w-44"
                  value={person.role}
                  disabled={saving === person.id}
                  aria-label={`Role for ${person.name}`}
                  onValueChange={(next) => changeRole(person, next)}
                  options={roles.map((item) => ({ value: item.name, label: label(item.name) }))}
                />
              );
              return (
                <TableRow key={person.id}>
                  <TableCell className="w-full max-w-0 md:w-auto md:max-w-none md:min-w-64">
                    <div className="flex items-center gap-2 font-medium text-[var(--color-ink)]">
                      <span className="min-w-0 truncate">{person.name}</span>
                      {person.is_owner && <Badge variant="primary">Overall admin</Badge>}
                      {person.id === meId && !person.is_owner && <Badge>You</Badge>}
                    </div>
                    <div className="mt-1 truncate text-xs text-[var(--color-muted)]">{person.email}</div>
                    <div className="mt-2 md:hidden">{role}</div>
                  </TableCell>
                  <TableCell className="hidden min-w-48 md:table-cell">{role}</TableCell>
                  <TableCell className="whitespace-nowrap text-right">
                    {maySetPassword(person) && (
                      <Button variant="ghost" size="icon" aria-label={`Set a password for ${person.name}`} title="Set password" onClick={() => setSettingPassword(person)}>
                        <Key className="h-4 w-4" />
                      </Button>
                    )}
                    {!locked && (
                      <Button variant="destructive-ghost" size="icon" aria-label={`Remove ${person.name}`} onClick={() => remove(person)} disabled={saving === person.id}>{(saving === person.id) && <Spinner data-icon="inline-start" />}
                        {saving !== person.id && <Trash className="h-4 w-4" />}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}</TableBody>
          </Table>
        </Card>
      )}

      {pending.length > 0 && (
        <section aria-labelledby="pending-invites">
          <h2 id="pending-invites" className="mb-3 text-base font-semibold text-[var(--color-ink)]">Invited, not joined yet</h2>
          <Card>
            <Table>
              <TableHeader><TableRow>
                <TableHead>Email</TableHead>
                <TableHead className="hidden md:table-cell">Role</TableHead>
                <TableHead className="hidden md:table-cell">Link works until</TableHead>
                <TableHead className="text-right"><span className="sr-only">Withdraw</span></TableHead>
              </TableRow></TableHeader>
              <TableBody>{pending.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="w-full max-w-0 font-medium text-[var(--color-ink)] md:w-auto md:max-w-none md:min-w-56">
                    <div className="truncate">{item.email}</div>
                    <div className="mt-1 truncate text-xs font-normal text-[var(--color-muted)] md:hidden">{label(item.role)}, link works until {showShortDate(item.expires_at)}</div>
                  </TableCell>
                  <TableCell className="hidden text-sm text-[var(--color-ink-2)] md:table-cell">{label(item.role)}</TableCell>
                  <TableCell className="hidden whitespace-nowrap text-sm text-[var(--color-muted)] md:table-cell">
                    {showShortDate(item.expires_at)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="destructive-ghost" size="icon" aria-label={`Withdraw the invitation to ${item.email}`} onClick={() => withdraw(item)}>
                      <Trash className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          </Card>
        </section>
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
        self={settingPassword?.id === meId}
        onClose={() => setSettingPassword(null)}
        onDone={flash}
        save={(password) => api.update(settingPassword.id, { password })}
      />

      <Dialog open={inviting} onOpenChange={(open) => { if (!open) setInviting(false); }}><DialogContent className="max-w-lg">
        <form onSubmit={sendInvite}>
          <DialogHeader><DialogTitle>Invite a person</DialogTitle></DialogHeader>
          <DialogBody className="space-y-4">
            <Input label="Email" type="email" value={invite.email} error={errors.email} required autoFocus onChange={(e) => setInvite({ ...invite, email: e.target.value })} />
            <div className="flex flex-col">
              <label htmlFor="invite-role" className="mb-1.5 text-sm font-medium text-[var(--color-ink-2)]">Role</label>
              <SelectField
                id="invite-role"
                value={invite.role}
                onValueChange={(role) => setInvite({ ...invite, role })}
                options={roles.map((role) => ({ value: role.name, label: label(role.name) }))}
              />
              <p className="mt-1.5 min-h-[2lh] text-xs text-[var(--color-muted)]">{roles.find((role) => role.name === invite.role)?.description}</p>
            </div>
            <p className="text-sm text-[var(--color-muted)]">They get an email with a link to join, with the account they have or a new one.</p>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setInviting(false)}>Cancel</Button>
            <Button type="submit" disabled={submitting}>{submitting && <Spinner data-icon="inline-start" />}Send invitation</Button>
          </DialogFooter>
        </form>
      </DialogContent></Dialog>

      <Dialog open={adding} onOpenChange={(open) => { if (!open) setAdding(false); }}><DialogContent className="max-w-lg">
        <form onSubmit={add}>
          <DialogHeader><DialogTitle>Add a person</DialogTitle></DialogHeader>
          <DialogBody className="space-y-4">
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
              <label htmlFor="new-role" className="mb-1.5 text-sm font-medium text-[var(--color-ink-2)]">Role</label>
              <SelectField
                id="new-role"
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
