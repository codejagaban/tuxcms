import Badge from './ui/Badge';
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
import { Card } from './ui/Card';
import { ListSkeleton } from './ui/Skeleton';
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/shadcn/dialog';
import { Table, TableBody, TableCell, TableHeadCell, TableHeader, TableRow } from './ui/Table';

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
 */
export default function PeopleManager({ api, meId = null, heading, deck }) {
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
  const maySetPassword = (person) => meId == null || !person.is_owner || person.id === meId;

  const remove = async (person) => {
    if (!(await confirm({
      title: `Remove ${person.name}?`,
      message: 'They will be signed out and can no longer sign in.',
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
    // whole screen is held to a comfortable width.
    <div className="mx-auto max-w-[58rem] space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          {heading}
          {deck && <p className="page-deck">{deck}</p>}
        </div>
        <div className="flex min-w-0 items-center gap-3">
          <DoneNote>{done}</DoneNote>
          <Button onClick={() => setAdding(true)}>
            <Plus className="h-4 w-4" weight="bold" />
            Add person
          </Button>
        </div>
      </div>

      {loading ? (
        <ListSkeleton rows={4} />
      ) : (
        <Card>
          <Table>
            <TableHeader><TableRow>
              <TableHeadCell>Person</TableHeadCell>
              <TableHeadCell>Role</TableHeadCell>
              <TableHeadCell className="text-right"><span className="sr-only">Password and remove</span></TableHeadCell>
            </TableRow></TableHeader>
            <TableBody>{people.map((person) => {
              const locked = person.is_owner || person.id === meId;
              return (
                <TableRow key={person.id}>
                  <TableCell className="min-w-64">
                    <div className="flex items-center gap-2 font-medium text-[var(--color-ink)]">
                      {person.name}
                      {person.is_owner && <Badge variant="primary">Overall admin</Badge>}
                      {person.id === meId && !person.is_owner && <Badge>You</Badge>}
                    </div>
                    <div className="mt-1 text-xs text-[var(--color-muted)]">{person.email}</div>
                  </TableCell>
                  <TableCell className="min-w-48">
                    {locked ? (
                      <span className="text-sm text-[var(--color-ink-2)]">{label(person.role)}</span>
                    ) : (
                      <SelectField
                        className="max-w-44"
                        value={person.role}
                        disabled={saving === person.id}
                        aria-label={`Role for ${person.name}`}
                        onValueChange={(role) => changeRole(person, role)}
                        options={roles.map((role) => ({ value: role.name, label: label(role.name) }))}
                      />
                    )}
                  </TableCell>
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
