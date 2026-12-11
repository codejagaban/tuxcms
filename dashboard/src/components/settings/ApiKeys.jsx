import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Button from '../ui/Button';
import Input from '../ui/Input';
import AddRow from './AddRow';
import RowMenu from './RowMenu';
import StackedCard, { KeyMark } from './StackedCard';
import { apiErrorMessage, apiKeysAPI } from '../../lib/api';
import { CaretRight, Check, Copy, Key, Trash } from '../../lib/icons';
import { useConfirm } from '../../lib/confirm';

// The two kinds of key, each with its own card and colour: blue is safe to
// show, red must stay hidden.
const GROUPS = [
  {
    kind: 'content',
    title: 'Public keys',
    noun: 'public key',
    tone: 'var(--color-blue)',
    ink: 'text-[var(--color-blue-ink)]',
    description: 'A public key lets a website built elsewhere, such as a Next.js site, read what is published here. It only reads, so it is safe to use in browser code.',
  },
  {
    kind: 'preview',
    title: 'Preview keys',
    noun: 'preview key',
    tone: 'var(--color-danger)',
    ink: 'text-[var(--color-danger-ink)]',
    description: 'A preview key is for a site’s draft preview mode. Keep it on a server and never put it in browser code.',
  },
];

const SAMPLE = `curl ${window.location.origin}/api/v1/public/posts \\
  -H "Authorization: Bearer tux_pub_…"`;

const ago = (iso) => {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 14) return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  return date(iso);
};

const date = (iso) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

// How much a key is used, and by which site when a browser named one.
const Usage = ({ apiKey }) => {
  if (!apiKey.last_used_at) return <span className="text-[var(--color-muted)]">Not used yet</span>;
  return (
    <span className="text-[var(--color-ink-2)]">
      <span className="font-medium tabular-nums text-[var(--color-ink)]">{apiKey.requests.toLocaleString()}</span>
      {` ${apiKey.requests === 1 ? 'request' : 'requests'}, last ${ago(apiKey.last_used_at)}`}
      {apiKey.last_origin && <> from <span className="text-[var(--color-blue-ink)]">{apiKey.last_origin}</span></>}
    </span>
  );
};

/**
 * The keys a website built elsewhere reads this site's content with, in two
 * cards by kind. A new key is shown once, in its card, and never again.
 */
export default function ApiKeys() {
  const confirm = useConfirm();
  const [keys, setKeys] = useState(null);
  // The kind whose card has its form open, and what is typed there.
  const [adding, setAdding] = useState(null);
  const [name, setName] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  // The key just made, shown until it is dismissed.
  const [fresh, setFresh] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    apiKeysAPI.list().then((response) => setKeys(response.data.data)).catch(() => setKeys([]));
  }, []);

  const open = (kind) => {
    setAdding(kind);
    setName('');
    setError(null);
  };

  const create = async (event) => {
    event.preventDefault();
    setError(null);
    setBusy('create');
    try {
      const response = await apiKeysAPI.create({ name, kind: adding });
      setKeys((current) => [response.data.data, ...current]);
      setFresh({ id: response.data.data.id, kind: adding, name: response.data.data.name, key: response.data.key });
      setCopied(false);
      setAdding(null);
      toast.success('Key made');
    } catch (failure) {
      setError(failure.response?.data?.errors?.name?.[0] || null);
      toast.error(apiErrorMessage(failure, 'Could not make the key'));
    } finally {
      setBusy(null);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(fresh.key);
      setCopied(true);
      toast.success('Key copied');
    } catch {
      toast.error('Could not copy. Select the key and copy it by hand.');
    }
  };

  const remove = async (apiKey) => {
    if (!(await confirm({
      title: `Delete “${apiKey.name}”?`,
      message: 'Any site using this key stops getting content straight away. This cannot be undone.',
      confirmLabel: 'Delete key',
      danger: true,
    }))) return;
    setBusy(apiKey.id);
    try {
      const response = await apiKeysAPI.remove(apiKey.id);
      setKeys((current) => current.filter((item) => item.id !== apiKey.id));
      // A key deleted straight after it was made takes its copy box with it.
      setFresh((current) => (current?.id === apiKey.id ? null : current));
      toast.success(response.data.message);
    } catch (failure) {
      toast.error(apiErrorMessage(failure, 'Could not delete the key'));
    } finally {
      setBusy(null);
    }
  };

  if (!keys) return null;

  return (
    <div className="space-y-5">
      {GROUPS.map((group) => {
        const list = keys.filter((apiKey) => apiKey.kind === group.kind);
        const shown = fresh?.kind === group.kind ? fresh : null;

        return (
          <StackedCard
            key={group.kind}
            title={group.title}
            mark={<KeyMark tone={group.tone}><Key className="h-3.5 w-3.5" /></KeyMark>}
            description={group.description}
          >
            <div className="space-y-3">
              {shown && (
                <div role="status" data-testid="fresh-key">
                  <div className="flex items-center gap-3 rounded-2xl bg-[var(--color-paper-2)] py-3 pl-5 pr-3 shadow-[inset_0_0_0_1px_var(--color-hairline)]">
                    <code className="min-w-0 flex-1 select-all break-all font-mono text-sm leading-6 text-[var(--color-ink)]">{shown.key}</code>
                    <Button variant="secondary" onClick={copy} className="shrink-0">
                      {copied ? <Check className="h-4 w-4 text-[var(--color-success-ink)]" /> : <Copy className="h-4 w-4" />}
                      {copied ? 'Copied' : 'Copy'}
                    </Button>
                  </div>
                  <p className="mt-2 flex flex-wrap items-baseline gap-x-3 px-1 text-[13px]">
                    <span className={`font-medium ${group.ink}`}>The key for {shown.name}. Copy it now: it is not shown again.</span>
                    <button type="button" onClick={() => setFresh(null)} className="font-medium text-[var(--color-ink-2)] hover:text-[var(--color-ink)]">
                      I have saved it
                    </button>
                  </p>
                </div>
              )}

              {list.length > 0 && (
                <ul className="space-y-2">
                  {list.map((apiKey) => (
                    <li key={apiKey.id} className="flex items-center gap-4 rounded-2xl bg-[var(--color-paper-2)] py-3.5 pl-5 pr-3 shadow-[inset_0_0_0_1px_var(--color-hairline)]">
                      <div className="min-w-0 flex-1">
                        <p className="flex min-w-0 items-baseline gap-4">
                          <span className="shrink-0 font-mono text-sm text-[var(--color-ink)]">{apiKey.prefix.replace(/^tux_(pub|pre)_/, '')}···</span>
                          <span className="truncate text-sm text-[var(--color-ink-2)]">{apiKey.name}</span>
                        </p>
                        <p className="mt-0.5 text-[13px]"><Usage apiKey={apiKey} /></p>
                      </div>
                      <span className="hidden shrink-0 text-sm text-[var(--color-muted)] sm:block">Created {date(apiKey.created_at)}</span>
                      <RowMenu
                        label={`Actions for the key ${apiKey.name}`}
                        items={[{ label: busy === apiKey.id ? 'Deleting…' : 'Delete key', danger: true, icon: <Trash className="h-4 w-4" />, onSelect: () => remove(apiKey) }]}
                      />
                    </li>
                  ))}
                </ul>
              )}

              {adding === group.kind ? (
                <form onSubmit={create} className="rounded-2xl bg-[var(--color-paper-2)] px-5 py-4 shadow-[inset_0_0_0_1px_var(--color-hairline)]">
                  <Input
                    label={`Name the new ${group.noun} after the site that will use it`}
                    autoFocus
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Such as acme.com"
                    error={error}
                    maxLength={100}
                  />
                  <div className="mt-4 flex justify-end gap-2">
                    <Button type="button" variant="secondary" onClick={() => setAdding(null)}>Cancel</Button>
                    <Button type="submit" variant="primary" isLoading={busy === 'create'}>Generate key</Button>
                  </div>
                </form>
              ) : (
                <AddRow tone="neutral" onClick={() => open(group.kind)}>Generate new {group.noun}</AddRow>
              )}

              {group.kind === 'content' && (
                <details className="group pt-2">
                  <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 text-[13px] font-medium text-[var(--color-ink-2)] hover:text-[var(--color-ink)] [&::-webkit-details-marker]:hidden">
                    <CaretRight className="h-3.5 w-3.5 transition-transform duration-200 group-open:rotate-90" />
                    How to use a key
                  </summary>
                  <div className="mt-3 space-y-2 text-[13px] leading-5 text-[var(--color-ink-2)]">
                    <p>Send it with every request to the public content endpoints. Answers may be kept for a minute.</p>
                    <pre className="overflow-x-auto rounded-lg bg-[var(--color-paper-3)] px-3 py-2.5 font-mono text-xs leading-5 text-[var(--color-ink)]">{SAMPLE}</pre>
                  </div>
                </details>
              )}
            </div>
          </StackedCard>
        );
      })}
    </div>
  );
}
