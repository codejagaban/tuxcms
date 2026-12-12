import { useEffect, useState } from 'react';
import { toast } from '@/components/shadcn/toast';
import { Button } from '@/components/shadcn/button';
import Input from '../ui/Input';
import DocsRow from './DocsRow';
import StackedCard from './StackedCard';
import CodeSample from '../ui/CodeSample';
import { ActionLabel } from '../ui/Done';
import { useDone } from '../../lib/useDone';
import { useConfirm } from '../../lib/confirm';
import { apiErrorMessage, apiKeysAPI } from '../../lib/api';
import { Check, Copy, Eye, FloppyDisk, Plus, Refresh } from '../../lib/icons';

// "today", "yesterday" or the date, which is all a key's history needs.
const day = (iso) => {
  const date = new Date(iso);
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / 86400000);
  if (days === 0) return 'today';
  if (days === 1) return 'yesterday';
  return `on ${date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`;
};

const DRAFT_ROUTE = `// app/api/draft/route.ts
import { draftMode } from 'next/headers';
import { redirect } from 'next/navigation';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const check = await fetch(
    \`${window.location.origin}/api/v1/public/preview/verify?token=\${searchParams.get('token')}\`,
    { headers: { Authorization: \`Bearer \${process.env.TUXCMS_PREVIEW_KEY}\` } },
  );
  if (!check.ok) return new Response('Preview link not valid', { status: 401 });

  const { data } = await check.json();
  (await draftMode()).enable();
  redirect(data.path);
}`;

const DRAFT_FETCH = `curl "${window.location.origin}/api/v1/public/preview/pages?path=/about" \\
  -H "Authorization: Bearer tux_prv_…"

curl ${window.location.origin}/api/v1/public/preview/posts/my-draft \\
  -H "Authorization: Bearer tux_prv_…"`;

/**
 * The preview key: lets a site built elsewhere show an editor a draft before
 * it is published. It lives on that site's server and is shown only once,
 * when it is made or replaced. Also the site's address, which the editors'
 * "Preview on site" button opens.
 */
export default function PreviewKey() {
  const confirm = useConfirm();
  const [state, setState] = useState(undefined);
  const [site, setSite] = useState('');
  const [savedSite, setSavedSite] = useState('');
  const [siteError, setSiteError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [fresh, setFresh] = useState(null);
  const [copied, setCopied] = useState(false);
  const [done, flash] = useDone();

  useEffect(() => {
    apiKeysAPI.list().then((response) => {
      setState(response.data.preview);
      setSite(response.data.preview_site_url || '');
      setSavedSite(response.data.preview_site_url || '');
    }).catch(() => setState(null));
  }, []);

  const saveSite = async () => {
    setBusy('site');
    setSiteError(null);
    try {
      const response = await apiKeysAPI.savePreviewSite(site.trim());
      setSite(response.data.preview_site_url);
      setSavedSite(response.data.preview_site_url);
      flash('site');
    } catch (error) {
      const message = error.response?.data?.errors?.url?.[0];
      if (message) setSiteError(message);
      else toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not save the address') });
    } finally {
      setBusy(null);
    }
  };

  const replace = async () => {
    if (state && !(await confirm({
      title: 'Replace the preview key?',
      message: 'The current key stops working at once. Put the new one on your site\'s server straight away, or previews there will fail.',
      confirmLabel: 'Replace key',
      danger: true,
    }))) return;
    setBusy('key');
    try {
      const response = await apiKeysAPI.replacePreview();
      const { key, ...info } = response.data.preview;
      setState(info);
      setFresh(key);
      setCopied(false);
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not make a preview key') });
    } finally {
      setBusy(null);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(fresh);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.add({ type: 'error', title: 'Could not copy. Select the key and copy it by hand.' });
    }
  };

  if (state === undefined) return null;

  const siteChanged = site.trim().replace(/\/+$/, '') !== savedSite;

  return (
    <StackedCard
      title="Preview key"
      icon={Eye}
      tone="teal"
      description="Lets your site show editors a draft before it is published. Keep it on your site's server, never in browser code: it reads drafts."
    >
      <div className="flex items-start gap-2.5">
        <Input
          label="Your site's address"
          placeholder="https://www.example.com"
          name="preview_site_url"
          type="url"
          value={site}
          onChange={(event) => { setSite(event.target.value); setSiteError(null); }}
          error={siteError}
          containerClassName="min-w-0 flex-1"
        />
        <Button type="button" className="mt-[1.625rem] h-10 shrink-0" onClick={saveSite} disabled={busy === 'site' || (!siteChanged && done !== 'site')}>
          <ActionLabel icon={FloppyDisk} label="Save" busy={busy === 'site'} done={done === 'site' && 'Saved'} doneWords={['Saved']} onAccent />
        </Button>
      </div>
      <p className="mt-1 text-xs leading-5 text-[var(--color-muted)]">&ldquo;Preview on site&rdquo; in the page and post editors opens drafts here.</p>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--color-paper-2)] py-2 pl-5 pr-2">
        {state ? (
          <div className="min-w-0">
            <p className="truncate font-mono text-sm text-[var(--color-ink)]">{state.prefix}…</p>
            <p className="mt-0.5 text-xs leading-5 text-[var(--color-muted)]">
              Made {day(state.created_at)}. {state.last_used_at ? `Last used ${day(state.last_used_at)}.` : 'Not used yet.'}
            </p>
          </div>
        ) : (
          <p className="text-sm text-[var(--color-ink-2)]">No preview key yet.</p>
        )}
        <Button type="button" variant="outline" className="h-10 shrink-0" onClick={replace} disabled={busy === 'key'}>
          <ActionLabel icon={state ? Refresh : Plus} label={state ? 'Replace key' : 'Make preview key'} busy={busy === 'key'} />
        </Button>
      </div>

      {fresh && (
        <div className="mt-3">
          <div className="inline-flex max-w-full items-center gap-3 rounded-2xl bg-[var(--color-paper-2)] py-2 pl-5 pr-2">
            <code className="min-w-0 select-all break-all font-mono text-sm leading-6 text-[var(--color-ink)]">{fresh}</code>
            <button
              type="button"
              onClick={copy}
              className="flex h-10 shrink-0 items-center gap-2 rounded-xl px-3.5 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-paper-3)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
            >
              {copied ? <Check className="h-4 w-4 text-[var(--color-success)]" strokeWidth={2.25} /> : <Copy className="h-4 w-4" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <p className="mt-2 px-1 text-xs leading-5 text-[var(--color-muted)]">Copy it now: it is shown only this once. Save it on your site&apos;s server as <span className="font-mono">TUXCMS_PREVIEW_KEY</span>.</p>
        </div>
      )}

      <DocsRow title="Preview documentation" subtitle="Draft mode on a Next.js site">
        <p>&ldquo;Preview on site&rdquo; opens <span className="font-mono">/api/draft</span> on your site with a link that works for an hour. Check it with TuxCMS, then switch on draft mode:</p>
        <CodeSample code={DRAFT_ROUTE} />
        <p>In draft mode, fetch drafts with the preview key instead of the published content:</p>
        <CodeSample code={DRAFT_FETCH} lang="shell" />
      </DocsRow>
    </StackedCard>
  );
}
