import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Trash } from '../lib/icons';
import { apiErrorMessage, userAPI } from '../lib/api';
import { useAuth } from '../lib/auth';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import { Card } from '../components/ui/Card';
import { ListSkeleton } from '../components/ui/Skeleton';
import { Modal, ModalContent, ModalFooter, ModalHeader, ModalTitle } from '../components/ui/Modal';
import { Table, TableBody, TableCell, TableHeadCell, TableHeader, TableRow } from '../components/ui/Table';

const label = (role) => role.charAt(0).toUpperCase() + role.slice(1);
const blank = { name: '', email: '', password: '', role: 'editor' };

/**
 * The people who sign in to the dashboard and what each may do. Only a role
 * that may manage users sees this screen; the API checks the same.
 *
 * The overall admin is marked and cannot be changed or removed, and nobody
 * changes their own role or removes themselves, so the site always keeps
 * someone who can run it.
 */
export default function Users() {
  const { user: me } = useAuth();
  const [people, setPeople] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await userAPI.list();
      setPeople(response.data.data || []);
      setRoles(response.data.roles || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not load the people who sign in'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const changeRole = async (person, role) => {
    setSaving(person.id);
    try {
      const response = await userAPI.update(person.id, { role });
      setPeople((all) => all.map((p) => (p.id === person.id ? response.data.data : p)));
      toast.success(`${person.name} is now ${role === 'admin' ? 'an' : 'a'} ${role}`);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not change that role'));
    } finally {
      setSaving(null);
    }
  };

  const remove = async (person) => {
    if (!window.confirm(`Remove ${person.name}? They will be signed out and can no longer sign in.`)) return;
    setSaving(person.id);
    try {
      await userAPI.remove(person.id);
      setPeople((all) => all.filter((p) => p.id !== person.id));
      toast.success(`Removed ${person.name}`);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not remove them'));
    } finally {
      setSaving(null);
    }
  };

  const add = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setErrors({});
    try {
      const response = await userAPI.create(form);
      setPeople((all) => [...all, response.data.data].sort((a, b) => a.name.localeCompare(b.name)));
      toast.success(`Added ${form.name}. Pass on their password; they can sign in now.`);
      setAdding(false);
      setForm(blank);
    } catch (error) {
      setErrors(Object.fromEntries(Object.entries(error.response?.data?.errors || {}).map(([key, value]) => [key, value[0]])));
      if (!error.response?.data?.errors) toast.error(apiErrorMessage(error, 'Could not add them'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-heading">Users</h1>
          <p className="page-deck">The people who sign in, and what each of them may change.</p>
        </div>
        <Button onClick={() => setAdding(true)}>
          <Plus className="h-4 w-4" weight="bold" />
          Add person
        </Button>
      </div>

      {loading ? (
        <ListSkeleton rows={4} />
      ) : (
        <Card>
          <Table>
            <TableHeader><TableRow>
              <TableHeadCell>Person</TableHeadCell>
              <TableHeadCell>Role</TableHeadCell>
              <TableHeadCell className="text-right"><span className="sr-only">Remove</span></TableHeadCell>
            </TableRow></TableHeader>
            <TableBody>{people.map((person) => {
              const locked = person.is_owner || person.id === me?.id;
              return (
                <TableRow key={person.id}>
                  <TableCell className="min-w-64">
                    <div className="flex items-center gap-2 font-semibold text-[var(--color-ink)]">
                      {person.name}
                      {person.is_owner && <Badge variant="primary">Overall admin</Badge>}
                      {person.id === me?.id && !person.is_owner && <Badge>You</Badge>}
                    </div>
                    <div className="mt-1 text-xs text-[var(--color-muted)]">{person.email}</div>
                  </TableCell>
                  <TableCell className="min-w-48">
                    {locked ? (
                      <span className="text-sm text-[var(--color-ink-2)]">{label(person.role)}</span>
                    ) : (
                      <select
                        className="field-control max-w-44"
                        value={person.role}
                        disabled={saving === person.id}
                        aria-label={`Role for ${person.name}`}
                        onChange={(event) => changeRole(person, event.target.value)}
                      >
                        {roles.map((role) => <option key={role.name} value={role.name}>{label(role.name)}</option>)}
                      </select>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {!locked && (
                      <Button variant="iconDanger" size="icon" aria-label={`Remove ${person.name}`} isLoading={saving === person.id} onClick={() => remove(person)}>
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

      <Modal isOpen={adding} onClose={() => setAdding(false)} aria-label="Add a person">
        <form onSubmit={add}>
          <ModalHeader onClose={() => setAdding(false)}><ModalTitle>Add a person</ModalTitle></ModalHeader>
          <ModalContent className="space-y-4">
            <Input label="Name" value={form.name} error={errors.name} required onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Input label="Email" type="email" value={form.email} error={errors.email} required onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <Input label="Starting password" type="password" autoComplete="new-password" value={form.password} error={errors.password} required minLength={8} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            <div className="flex flex-col">
              <label htmlFor="new-role" className="mb-1.5 text-sm font-medium text-[var(--color-ink-2)]">Role</label>
              <select id="new-role" className="field-control" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                {roles.map((role) => <option key={role.name} value={role.name}>{label(role.name)}</option>)}
              </select>
              <p className="mt-1.5 text-xs text-[var(--color-muted)]">{roles.find((role) => role.name === form.role)?.description}</p>
            </div>
          </ModalContent>
          <ModalFooter>
            <Button type="button" variant="secondary" onClick={() => setAdding(false)}>Cancel</Button>
            <Button type="submit" isLoading={submitting}>Add person</Button>
          </ModalFooter>
        </form>
      </Modal>
    </div>
  );
}
