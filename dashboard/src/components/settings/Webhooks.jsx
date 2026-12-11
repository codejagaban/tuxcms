import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Button from '../ui/Button';
import Input from '../ui/Input';
import SettingsCard from './SettingsCard';
import { apiErrorMessage, webhooksAPI } from '../../lib/api';
import { PencilSimple, Trash } from '../../lib/icons';
import { useConfirm } from '../../lib/confirm';

const AREAS = [
  { value: 'pages', label: 'Pages and the menu' },
  { value: 'posts', label: 'Blog posts' },
  { value: 'jobs', label: 'Jobs' },
];

const EMPTY = { name: '', url: '', areas: [] };

const ago = (iso) => {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 14) return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

const when = (areas) => {
  if (!areas?.length) return 'Every publish';
  const names = areas.map((area) => AREAS.find((item) => item.value === area)?.label.toLowerCase() || area);
  return `When ${names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : names[0]} change`;
};

/**
 * The addresses Publish calls, such as a Vercel deploy hook, so a site built
 * elsewhere rebuilds. A saved address only comes back cut short.
 */
export default function Webhooks() {
  const confirm = useConfirm();
  const [hooks, setHooks] = useState(null);
  const [form, setForm] = useState(EMPTY);
  // The webhook being edited, or null when the form adds a new one.
  const [editing, setEditing] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    webhooksAPI.list().then((response) => setHooks(response.data.data)).catch(() => setHooks([]));
  }, []);

  const replace = (hook) => setHooks((current) => current.map((item) => (item.id === hook.id ? hook : item)));

  const reset = () => {
    setEditing(null);
    setForm(EMPTY);
    setErrors({});
  };

  const save = async () => {
    setErrors({});
    setBusy('save');
    try {
      const response = editing ? await webhooksAPI.update(editing.id, form) : await webhooksAPI.create(form);
      if (editing) replace(response.data.data);
      else setHooks((current) => [...current, response.data.data]);
      toast.success(response.data.message);
      reset();
    } catch (error) {
      setErrors(Object.fromEntries(Object.entries(error.response?.data?.errors || {}).map(([field, value]) => [field.replace(/\..*/, ''), value[0]])));
      toast.error(apiErrorMessage(error, 'Could not save the webhook'));
    } finally {
      setBusy(null);
    }
  };

  const edit = (hook) => {
    setEditing(hook);
    setForm({ name: hook.name, url: '', areas: hook.areas || [] });
    setErrors({});
  };

  const test = async (hook) => {
    setBusy(`test-${hook.id}`);
    try {
      const response = await webhooksAPI.test(hook.id);
      replace(response.data.data);
      toast.success(response.data.message);
    } catch (error) {
      if (error.response?.data?.data) replace(error.response.data.data);
      toast.error(apiErrorMessage(error, 'The test call failed'), { duration: 8000 });
    } finally {
      setBusy(null);
    }
  };

  const remove = async (hook) => {
    if (!(await confirm({
      title: `Remove “${hook.name}”?`,
      message: 'Publish stops calling it, so that site no longer rebuilds by itself.',
      confirmLabel: 'Remove',
      danger: true,
    }))) return;
    setBusy(`remove-${hook.id}`);
    try {
      const response = await webhooksAPI.remove(hook.id);
      setHooks((current) => current.filter((item) => item.id !== hook.id));
      if (editing?.id === hook.id) reset();
      toast.success(response.data.message);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not remove the webhook'));
    } finally {
      setBusy(null);
    }
  };

  const toggleArea = (value) => setForm((current) => ({
    ...current,
    areas: current.areas.includes(value) ? current.areas.filter((area) => area !== value) : [...current.areas, value],
  }));

  if (!hooks) return null;

  return (
    <SettingsCard
      title="Webhooks"
      description="Publish calls these addresses, such as a Vercel or Netlify deploy hook, so a site built elsewhere rebuilds with the new content."
      footer={(
        <>
          {editing && <Button variant="secondary" onClick={reset}>Cancel</Button>}
          <Button variant="primary" onClick={save} isLoading={busy === 'save'}>{editing ? 'Save webhook' : 'Add webhook'}</Button>
        </>
      )}
    >
      <div className="space-y-6">
        {hooks.length === 0 ? (
          <p className="text-sm text-[var(--color-muted)]">None yet. Publishing only updates this site.</p>
        ) : (
          <ul className="divide-y divide-[var(--color-rule-2)]" data-testid="webhook-list">
            {hooks.map((hook) => (
              <li key={hook.id} className="flex items-center gap-3 py-3 first:pt-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-[var(--color-ink)]">{hook.name}</p>
                  <p className="mt-0.5 truncate font-mono text-xs text-[var(--color-muted)]">{hook.url}</p>
                  <p className="mt-0.5 text-[13px] text-[var(--color-ink-2)]">
                    {when(hook.areas)}
                    <span className="mx-1.5 text-[var(--color-muted)]" aria-hidden="true">·</span>
                    {!hook.last_called_at
                      ? <span className="text-[var(--color-muted)]">Not called yet</span>
                      : hook.last_error
                        ? <span className="text-[var(--color-danger)]">{hook.last_error.replace(/\.$/, '')}, {ago(hook.last_called_at)}</span>
                        : `Answered ${hook.last_status}, ${ago(hook.last_called_at)}`}
                  </p>
                </div>
                <Button variant="secondary" size="sm" onClick={() => test(hook)} isLoading={busy === `test-${hook.id}`}>Test</Button>
                <Button variant="icon" size="icon" onClick={() => edit(hook)} aria-label={`Edit the webhook ${hook.name}`} title="Edit">
                  <PencilSimple className="h-4 w-4" />
                </Button>
                <Button variant="iconDanger" size="icon" onClick={() => remove(hook)} isLoading={busy === `remove-${hook.id}`} aria-label={`Remove the webhook ${hook.name}`} title="Remove">
                  <Trash className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}

        <div className="space-y-4">
          {editing && <p className="text-sm font-medium text-[var(--color-ink)]">Editing {editing.name}</p>}
          <div className="grid gap-4 xl:grid-cols-[13rem_minmax(0,1fr)]">
            <Input
              label="Name"
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              placeholder="Such as acme.com"
              error={errors.name}
              maxLength={100}
            />
            <Input
              label="Address to call"
              type="url"
              spellCheck={false}
              autoComplete="off"
              value={form.url}
              onChange={(event) => setForm((current) => ({ ...current, url: event.target.value }))}
              placeholder={editing ? 'Saved. Leave blank to keep it' : 'https://api.vercel.com/v1/integrations/deploy/…'}
              error={errors.url}
            />
          </div>
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-[var(--color-ink-2)]">Call it when these change</legend>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              {AREAS.map((area) => (
                <label key={area.value} className="flex items-center gap-2.5 text-sm text-[var(--color-ink-2)]">
                  <input
                    type="checkbox"
                    className="rounded border-[var(--color-rule)]"
                    checked={form.areas.includes(area.value)}
                    onChange={() => toggleArea(area.value)}
                  />
                  {area.label}
                </label>
              ))}
            </div>
            <p className="mt-2 text-xs text-[var(--color-muted)]">
              Leave them all unticked to call it on every publish. A change to settings or media calls every webhook.
            </p>
            {errors.areas && <p className="mt-1.5 text-sm font-medium text-[var(--color-danger)]">{errors.areas}</p>}
          </fieldset>
        </div>
      </div>
    </SettingsCard>
  );
}
