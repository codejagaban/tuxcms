import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Button from '../ui/Button';
import Input from '../ui/Input';
import SettingsCard from './SettingsCard';
import { apiErrorMessage, apiKeysAPI } from '../../lib/api';
import { Copy, Trash } from '../../lib/icons';
import { useConfirm } from '../../lib/confirm';

const KINDS = {
  content: { label: 'Published content', note: 'Reads only what is published. Safe to use in browser code.' },
  preview: { label: 'Preview', note: 'For draft previews. Keep it on a server, never in browser code.' },
};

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

// How much a key is used, and by which site when a browser named one.
const usage = (key) => {
  if (!key.last_used_at) return 'Not used yet';
  const count = `${key.requests.toLocaleString()} ${key.requests === 1 ? 'request' : 'requests'}`;
  return `${count}, last ${ago(key.last_used_at)}${key.last_origin ? ` from ${key.last_origin}` : ''}`;
};

/**
 * The keys a website built elsewhere, such as a Next.js site, reads this
 * site's content with. A new key is shown once, here, and never again.
 */
export default function ApiKeys() {
  const confirm = useConfirm();
  const [keys, setKeys] = useState(null);
  const [form, setForm] = useState({ name: '', kind: 'content' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(null);
  // The key just made, shown until it is dismissed.
  const [fresh, setFresh] = useState(null);

  useEffect(() => {
    apiKeysAPI.list().then((response) => setKeys(response.data.data)).catch(() => setKeys([]));
  }, []);

  const create = async () => {
    setErrors({});
    setBusy('create');
    try {
      const response = await apiKeysAPI.create(form);
      setKeys((current) => [response.data.data, ...current]);
      setFresh({ name: response.data.data.name, key: response.data.key });
      setForm({ name: '', kind: 'content' });
      toast.success('Key made');
    } catch (error) {
      setErrors(Object.fromEntries(Object.entries(error.response?.data?.errors || {}).map(([field, value]) => [field, value[0]])));
      toast.error(apiErrorMessage(error, 'Could not make the key'));
    } finally {
      setBusy(null);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(fresh.key);
      toast.success('Key copied');
    } catch {
      toast.error('Could not copy. Select the key and copy it by hand.');
    }
  };

  const remove = async (key) => {
    if (!(await confirm({
      title: `Delete “${key.name}”?`,
      message: 'Any site using this key stops getting content straight away. This cannot be undone.',
      confirmLabel: 'Delete key',
      danger: true,
    }))) return;
    setBusy(key.id);
    try {
      const response = await apiKeysAPI.remove(key.id);
      setKeys((current) => current.filter((item) => item.id !== key.id));
      toast.success(response.data.message);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not delete the key'));
    } finally {
      setBusy(null);
    }
  };

  if (!keys) return null;

  return (
    <SettingsCard
      title="API keys"
      description="For a website built elsewhere, such as a Next.js site, to read this site's content. A key only reads; it cannot change anything."
      footer={<Button variant="primary" onClick={create} isLoading={busy === 'create'}>Make a key</Button>}
    >
      <div className="space-y-6">
        {fresh && (
          <div className="rounded-lg bg-[var(--color-paper-3)] px-4 py-4" role="status" data-testid="fresh-key">
            <p className="text-sm font-medium text-[var(--color-ink)]">The key for {fresh.name}</p>
            <p className="mt-0.5 text-sm text-[var(--color-ink-2)]">Copy it now. It is not shown again.</p>
            <div className="mt-3 flex items-center gap-2">
              <code className="min-w-0 flex-1 select-all break-all rounded-md bg-[var(--color-paper)] px-3 py-2 font-mono text-xs leading-5 text-[var(--color-ink)]">
                {fresh.key}
              </code>
              <Button variant="secondary" size="sm" onClick={copy}><Copy className="h-4 w-4" /> Copy</Button>
            </div>
            <button type="button" onClick={() => setFresh(null)} className="mt-3 text-[13px] font-medium text-[var(--color-ink-2)] hover:text-[var(--color-ink)]">
              I have saved it
            </button>
          </div>
        )}

        {keys.length === 0 ? (
          <p className="text-sm text-[var(--color-muted)]">No keys yet. The public content endpoints answer only a request that carries one.</p>
        ) : (
          <ul className="divide-y divide-[var(--color-rule-2)]" data-testid="api-key-list">
            {keys.map((key) => (
              <li key={key.id} className="flex items-center gap-4 py-3 first:pt-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-[var(--color-ink)]">{key.name}</p>
                  <p className="mt-0.5 text-[13px] text-[var(--color-muted)]">
                    {KINDS[key.kind]?.label || key.kind}
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span className="font-mono text-xs">{key.prefix}…</span>
                  </p>
                  <p className="mt-0.5 text-[13px] text-[var(--color-ink-2)]">{usage(key)}</p>
                </div>
                <Button
                  variant="iconDanger"
                  size="icon"
                  onClick={() => remove(key)}
                  isLoading={busy === key.id}
                  aria-label={`Delete the key ${key.name}`}
                  title="Delete"
                >
                  <Trash className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_13rem]">
          <Input
            label="New key for"
            name="name"
            value={form.name}
            onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
            onKeyDown={(event) => { if (event.key === 'Enter') create(); }}
            placeholder="Such as acme.com"
            error={errors.name}
            maxLength={100}
          />
          <div>
            <label htmlFor="api-key-kind" className="mb-1.5 block text-sm font-medium text-[var(--color-ink-2)]">Reads</label>
            <select
              id="api-key-kind"
              className="field-control"
              value={form.kind}
              onChange={(event) => setForm((current) => ({ ...current, kind: event.target.value }))}
            >
              {Object.entries(KINDS).map(([value, kind]) => <option key={value} value={value}>{kind.label}</option>)}
            </select>
          </div>
        </div>
        <p className="-mt-3 text-xs text-[var(--color-muted)]">{KINDS[form.kind].note}</p>
      </div>
    </SettingsCard>
  );
}
