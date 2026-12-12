import { useEffect, useId, useState } from 'react';
import { Checkbox } from '@/components/shadcn/checkbox';
import { toast } from '@/components/shadcn/toast';
import { Button } from '@/components/shadcn/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/shadcn/dialog';
import Input from '../ui/Input';
import AddRow from './AddRow';
import RowMenu from './RowMenu';
import StackedCard from './StackedCard';
import DocsRow from './DocsRow';
import { apiErrorMessage, webhooksAPI } from '../../lib/api';
import { CaretRight, FloppyDisk, PaperPlane, PencilSimple, Plus, Trash, Webhook } from '../../lib/icons';
import { useConfirm } from '../../lib/confirm';
import { ActionLabel, DoneNote } from '../ui/Done';
import { useDone } from '../../lib/useDone';
import CodeSample from '../ui/CodeSample';

const AREAS = [
  { value: 'pages', label: 'Pages and the menu' },
  { value: 'posts', label: 'Blog posts' },
  { value: 'jobs', label: 'Jobs' },
];

const EMPTY = { name: '', url: '', areas: [] };

// What each call carries, as the docs describe it.
const PAYLOAD = `{
  "event": "publish",
  "site": "https://yoursite.com",
  "published_at": "2026-12-11T10:00:00+00:00",
  "changed": ["posts"]
}`;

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

// How the last call went, in the colour of its outcome.
const Outcome = ({ hook }) => {
  if (!hook.last_called_at) return <span className="text-[var(--color-muted)]">Not called yet</span>;
  if (hook.last_error) {
    return <span className="font-medium text-[var(--color-danger-ink)]">{hook.last_error.replace(/\.$/, '')}, {ago(hook.last_called_at)}</span>;
  }
  return <span className="font-medium text-[var(--color-success-ink)]">Answered {hook.last_status}, {ago(hook.last_called_at)}</span>;
};

/**
 * The addresses Publish calls, such as a Vercel deploy hook, so a site built
 * elsewhere rebuilds. A saved address only comes back cut short.
 */
export default function Webhooks() {
  const confirm = useConfirm();
  const formId = useId();
  const [hooks, setHooks] = useState(null);
  // "new", a webhook being edited, or null when the form is closed.
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(null);
  // A save or removal closes what did it, so it is told under the Add row.
  // Adding and editing both happen in a dialog.
  const [note, flashNote] = useDone();
  // The webhook whose Test just answered.
  const [tested, flashTested] = useDone();

  useEffect(() => {
    webhooksAPI.list().then((response) => setHooks(response.data.data)).catch(() => setHooks([]));
  }, []);

  const replace = (hook) => setHooks((current) => current.map((item) => (item.id === hook.id ? hook : item)));

  const close = () => {
    setEditing(null);
    setForm(EMPTY);
    setErrors({});
  };

  const open = (hook) => {
    setEditing(hook || 'new');
    setForm(hook ? { name: hook.name, url: '', areas: hook.areas || [] } : EMPTY);
    setErrors({});
  };

  const save = async (event) => {
    event.preventDefault();
    setErrors({});
    setBusy('save');
    try {
      const isNew = editing === 'new';
      const response = isNew ? await webhooksAPI.create(form) : await webhooksAPI.update(editing.id, form);
      if (isNew) setHooks((current) => [...current, response.data.data]);
      else replace(response.data.data);
      flashNote(response.data.message, 5000);
      close();
    } catch (error) {
      setErrors(Object.fromEntries(Object.entries(error.response?.data?.errors || {}).map(([field, value]) => [field.replace(/\..*/, ''), value[0]])));
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not save the webhook') });
    } finally {
      setBusy(null);
    }
  };

  const test = async (hook) => {
    setBusy(`test-${hook.id}`);
    try {
      const response = await webhooksAPI.test(hook.id);
      replace(response.data.data);
      flashTested(hook.id);
    } catch (error) {
      if (error.response?.data?.data) replace(error.response.data.data);
      toast.add({ type: 'error', title: apiErrorMessage(error, 'The test call failed'), timeout: 8000 });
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
      if (editing?.id === hook.id) close();
      flashNote(response.data.message, 5000);
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not remove the webhook') });
    } finally {
      setBusy(null);
    }
  };

  const toggleArea = (value) => setForm((current) => ({
    ...current,
    areas: current.areas.includes(value) ? current.areas.filter((area) => area !== value) : [...current.areas, value],
  }));

  if (!hooks) return null;

  const formPanel = (
    <form id={formId} onSubmit={save}>
      <DialogHeader>
        <DialogTitle>{editing === 'new' ? 'Add a webhook' : `Edit ${editing?.name}`}</DialogTitle>
        <DialogDescription className="sr-only">Publish calls this address so the site there rebuilds.</DialogDescription>
      </DialogHeader>
      <DialogBody>
      <div className="grid gap-4">
        <Input
          label="Name"
          autoFocus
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
          placeholder={editing === 'new' ? 'https://api.vercel.com/v1/integrations/deploy/…' : 'Saved. Leave blank to keep it'}
          error={errors.url}
        />
      </div>
      <fieldset className="mt-4">
        <legend className="mb-2 text-sm font-medium text-[var(--color-ink-2)]">Call it when these change</legend>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {AREAS.map((area) => (
            <label key={area.value} className="flex items-center gap-2.5 text-sm text-[var(--color-ink-2)]">
              <Checkbox
                checked={form.areas.includes(area.value)}
                onCheckedChange={() => toggleArea(area.value)}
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
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={close}>Cancel</Button>
        <Button type="submit" disabled={busy === 'save'}>
          <ActionLabel icon={editing === 'new' ? Plus : FloppyDisk} label={editing === 'new' ? 'Add webhook' : 'Save'} busy={busy === 'save'} onAccent />
        </Button>
      </DialogFooter>
    </form>
  );

  return (
    <StackedCard
      title="Webhooks"
      icon={Webhook}
      tone="blue"
      description="Tell a site built elsewhere when you publish, so it rebuilds with the new content."
    >
      <div className="space-y-3">
        {hooks.length > 0 && (
          <ul className="space-y-2" data-testid="webhook-list">
            {hooks.map((hook) => (
              <li key={hook.id} className="flex items-center gap-3 rounded-2xl bg-[var(--color-paper-2)] py-3.5 pl-5 pr-3">
                <div className="min-w-0 flex-1">
                  <p className="flex min-w-0 items-baseline gap-2">
                    <span className="truncate text-sm font-medium text-[var(--color-ink)]">{hook.name}</span>
                    <span className="shrink-0 text-xs font-medium text-[var(--color-blue-ink)]">{when(hook.areas)}</span>
                  </p>
                  <p className="mt-0.5 truncate font-mono text-xs text-[var(--color-muted)]">{hook.url}</p>
                  <p className="mt-1 text-[13px]"><Outcome hook={hook} /></p>
                </div>
                <Button variant="outline" size="sm" onClick={() => test(hook)} disabled={busy === `test-${hook.id}`}>
                  <ActionLabel icon={PaperPlane} label="Test" busy={busy === `test-${hook.id}`} done={tested === hook.id ? 'Sent' : null} doneWords={['Sent']} />
                </Button>
                <RowMenu
                  label={`Actions for the webhook ${hook.name}`}
                  items={[
                    { label: 'Edit', icon: <PencilSimple className="h-4 w-4" />, onSelect: () => open(hook) },
                    { label: busy === `remove-${hook.id}` ? 'Removing…' : 'Remove', danger: true, icon: <Trash className="h-4 w-4" />, onSelect: () => remove(hook) },
                  ]}
                />
              </li>
            ))}
          </ul>
        )}

        <AddRow onClick={() => open(null)}>Add webhook</AddRow>
      </div>
      {/* Takes no room until there is a result to tell. */}
      <div className={note ? 'mt-3 px-1' : ''}>
        <DoneNote>{note}</DoneNote>
      </div>

      <Dialog open={!!editing} onOpenChange={(isOpen) => { if (!isOpen) close(); }}>
        <DialogContent className="max-w-lg">{formPanel}</DialogContent>
      </Dialog>

      <DocsRow title="Webhooks documentation" subtitle="Events, usage examples and security">
        <p>Each publish sends a <span className="font-medium text-[var(--color-ink)]">POST</span> to every webhook whose content changed, such as a Vercel or Netlify deploy hook. It waits up to 8 seconds for an answer, and a failed call never stops the publish.</p>
        <CodeSample code={PAYLOAD} lang="json" />
        <p>To check a call came from this site, put a secret in the address, such as <span className="font-mono text-xs">?secret=…</span>. Addresses are stored encrypted and only https addresses on the internet are accepted.</p>
      </DocsRow>
    </StackedCard>
  );
}
