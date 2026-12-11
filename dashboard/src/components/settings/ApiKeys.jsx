import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Button from '../ui/Button';
import Input from '../ui/Input';
import AddRow from './AddRow';
import DocsRow from './DocsRow';
import RowMenu from './RowMenu';
import StackedCard from './StackedCard';
import { KeyGlyph, Mark } from './marks';
import { apiErrorMessage, apiKeysAPI } from '../../lib/api';
import { Check, Copy, Trash } from '../../lib/icons';
import { useConfirm } from '../../lib/confirm';

const ROW = 'rounded-2xl bg-[var(--color-paper-2)]';

const date = (iso) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

const SAMPLE = `curl ${window.location.origin}/api/v1/public/posts \\
  -H "Authorization: Bearer tux_pub_…"`;

/** A key in full, with a button that copies it. */
function KeyRow({ value }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy. Select the key and copy it by hand.');
    }
  };

  return (
    <div className={`${ROW} flex items-center gap-3 py-3 pl-5 pr-3`}>
      <code className="min-w-0 flex-1 select-all break-all font-mono text-sm leading-6 text-[var(--color-ink)]">{value}</code>
      <button
        type="button"
        onClick={copy}
        className="flex h-10 shrink-0 items-center gap-2 rounded-xl bg-[var(--color-paper-3)] px-3.5 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-rule)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
      >
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}

/**
 * The keys a website built elsewhere reads this site's content with: the one
 * public key, always there to copy, and the secret keys, each shown once.
 */
export default function ApiKeys() {
  const confirm = useConfirm();
  const [keys, setKeys] = useState(null);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  // The secret key just made, shown until it is dismissed.
  const [fresh, setFresh] = useState(null);

  useEffect(() => {
    apiKeysAPI.list()
      .then((response) => setKeys({ public: response.data.public, secret: response.data.data }))
      .catch(() => setKeys({ public: null, secret: [] }));
  }, []);

  const create = async (event) => {
    event.preventDefault();
    setError(null);
    setBusy('create');
    try {
      const response = await apiKeysAPI.create({ name });
      setKeys((current) => ({ ...current, secret: [response.data.data, ...current.secret] }));
      setFresh({ id: response.data.data.id, name: response.data.data.name, key: response.data.key });
      setAdding(false);
    } catch (failure) {
      setError(failure.response?.data?.errors?.name?.[0] || null);
      toast.error(apiErrorMessage(failure, 'Could not make the key'));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (apiKey) => {
    if (!(await confirm({
      title: `Delete “${apiKey.name}”?`,
      message: 'Any site using this key stops getting drafts straight away. This cannot be undone.',
      confirmLabel: 'Delete key',
      danger: true,
    }))) return;
    setBusy(apiKey.id);
    try {
      const response = await apiKeysAPI.remove(apiKey.id);
      setKeys((current) => ({ ...current, secret: current.secret.filter((item) => item.id !== apiKey.id) }));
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
      <StackedCard
        title="Public key"
        mark={<Mark tone="var(--color-blue)" glyph={KeyGlyph} />}
        description="Your public key lets a website built elsewhere, such as a Next.js site, read what is published here. It only reads, so it can be safely used in your frontend code."
      >
        {keys.public ? <KeyRow value={keys.public.key} /> : <p className="text-sm text-[var(--color-muted)]">The public key could not be loaded. Refresh to try again.</p>}
      </StackedCard>

      <StackedCard
        title="Secret keys"
        mark={<Mark tone="var(--color-danger)" glyph={KeyGlyph} />}
        description="Secret keys also read drafts, for a site's preview mode. You can make one for each site that needs it. Keep them on a server and never put them in client-side code."
      >
        <div className="space-y-3">
          {fresh && (
            <div role="status" data-testid="fresh-key">
              <KeyRow value={fresh.key} />
              <p className="mt-2 flex flex-wrap items-baseline gap-x-3 px-1 text-[13px]">
                <span className="font-medium text-[var(--color-danger-ink)]">The key for {fresh.name}. Copy it now: it is not shown again.</span>
                <button type="button" onClick={() => setFresh(null)} className="font-medium text-[var(--color-ink-2)] hover:text-[var(--color-ink)]">
                  I have saved it
                </button>
              </p>
            </div>
          )}

          {keys.secret.length > 0 && (
            <ul className="space-y-2">
              {keys.secret.map((apiKey) => (
                <li key={apiKey.id} className={`${ROW} flex min-h-14 items-center gap-5 py-2 pl-5 pr-3`}>
                  <span className="shrink-0 font-mono text-sm text-[var(--color-ink)]">{apiKey.masked}</span>
                  <span className="min-w-0 flex-1 truncate text-sm text-[var(--color-ink-2)]">{apiKey.name}</span>
                  <span className="hidden shrink-0 text-sm text-[var(--color-ink-2)] sm:block">Created {date(apiKey.created_at)}</span>
                  <RowMenu
                    label={`Actions for the key ${apiKey.name}`}
                    items={[{ label: busy === apiKey.id ? 'Deleting…' : 'Delete key', danger: true, icon: <Trash className="h-4 w-4" />, onSelect: () => remove(apiKey) }]}
                  />
                </li>
              ))}
            </ul>
          )}

          {adding ? (
            <form onSubmit={create} className={`${ROW} px-5 py-4`}>
              <Input
                label="Name the new secret key after the site that will use it"
                autoFocus
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Such as Preview server"
                error={error}
                maxLength={100}
              />
              <div className="mt-4 flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setAdding(false)}>Cancel</Button>
                <Button type="submit" variant="primary" isLoading={busy === 'create'}>Generate key</Button>
              </div>
            </form>
          ) : (
            <AddRow onClick={() => { setAdding(true); setName(''); setError(null); }}>Generate new secret key</AddRow>
          )}
        </div>

        <DocsRow title="Documentation" subtitle="API keys details and usage">
          <p>Send a key with every request to the public content endpoints, as a bearer token. Answers may be kept for a minute.</p>
          <pre className="overflow-x-auto rounded-xl bg-[var(--color-paper-2)] px-4 py-3 font-mono text-xs leading-5 text-[var(--color-ink)]">{SAMPLE}</pre>
          <p>The public key reads only what is published. A secret key also reads drafts, so a preview mode can show a page before it goes live. How much each key is used shows in your control panel.</p>
        </DocsRow>
      </StackedCard>
    </div>
  );
}
