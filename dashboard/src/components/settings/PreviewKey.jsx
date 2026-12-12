import { useEffect, useState } from 'react';
import { toast } from '@/components/shadcn/toast';
import { Button } from '@/components/shadcn/button';
import Input from '../ui/Input';
import StackedCard from './StackedCard';
import { ActionLabel } from '../ui/Done';
import { useDone } from '../../lib/useDone';
import { useConfirm } from '../../lib/confirm';
import { apiErrorMessage, apiKeysAPI } from '../../lib/api';
import { Check, Copy, Eye, FloppyDisk, Plus, Refresh, Trash } from '../../lib/icons';

// "today", "yesterday" or the date, which is all a key's history needs.
const day = (iso) => {
  const date = new Date(iso);
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / 86400000);
  if (days === 0) return 'today';
  if (days === 1) return 'yesterday';
  return `on ${date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`;
};

/**
 * The preview key: lets a site built elsewhere show an editor a draft before
 * it is published. It lives on that site's server and is shown only once,
 * when it is made or replaced. Also the site's address, which the editors'
 * "Preview on site" button opens.
 */
export default function PreviewKey() {
  const confirm = useConfirm();
  const [state, setState] = useState(undefined);
  // The addresses as typed; the last row is always empty to add another.
  const [sites, setSites] = useState(['']);
  const [savedSites, setSavedSites] = useState([]);
  const [siteErrors, setSiteErrors] = useState({});
  const [added, setAdded] = useState(false);
  const [busy, setBusy] = useState(null);
  const [fresh, setFresh] = useState(null);
  const [copied, setCopied] = useState(false);
  const [done, flash] = useDone();

  useEffect(() => {
    apiKeysAPI.list().then((response) => {
      setState(response.data.preview);
      setSites(response.data.preview_sites.length ? response.data.preview_sites : ['']);
      setSavedSites(response.data.preview_sites);
    }).catch(() => setState(null));
  }, []);

  const clean = (list) => list.map((url) => url.trim().replace(/\/+$/, '')).filter(Boolean);

  const editSite = (index, value) => {
    setSites((current) => current.map((url, i) => (i === index ? value : url)));
    setSiteErrors((current) => ({ ...current, [index]: undefined }));
  };

  const removeSite = (index) => {
    setSites((current) => (current.length > 1 ? current.filter((_, i) => i !== index) : ['']));
    setSiteErrors({});
  };

  const saveSites = async () => {
    setBusy('site');
    setSiteErrors({});
    // Errors come back by position in what was sent, so send the rows as they are.
    const rows = sites.map((url) => url.trim());
    try {
      const response = await apiKeysAPI.savePreviewSites(rows.filter(Boolean));
      setSites(response.data.preview_sites.length ? response.data.preview_sites : ['']);
      setSavedSites(response.data.preview_sites);
      flash('site');
    } catch (error) {
      const errors = error.response?.data?.errors || {};
      const filled = rows.map((url, index) => [url, index]).filter(([url]) => url);
      const byRow = {};
      Object.entries(errors).forEach(([key, [message]]) => {
        const sent = key.match(/^urls\.(\d+)$/);
        if (sent && filled[sent[1]]) byRow[filled[sent[1]][1]] = message;
      });
      if (Object.keys(byRow).length) setSiteErrors(byRow);
      else toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not save the addresses') });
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

  const sitesChanged = clean(sites).join('\n') !== savedSites.join('\n');

  return (
    <StackedCard
      title="Preview key"
      icon={Eye}
      tone="teal"
      description="Lets your site show editors a draft before it is published. Keep it on your site's server, never in browser code: it reads drafts."
    >
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-[var(--color-ink-2)]">Your sites</legend>
        <div className="flex flex-col gap-2">
          {sites.map((url, index) => (
            <div key={index} className="flex items-start gap-1.5">
              <Input
                aria-label={`Site address ${index + 1}`}
                placeholder={index === 0 ? 'https://www.example.com' : 'https://staging.example.com'}
                type="url"
                value={url}
                onChange={(event) => editSite(index, event.target.value)}
                error={siteErrors[index]}
                autoFocus={added && index === sites.length - 1}
                containerClassName="min-w-0 flex-1"
              />
              {(sites.length > 1 || url) && (
                <button
                  type="button"
                  onClick={() => removeSite(index)}
                  aria-label={`Remove ${url || 'this address'}`}
                  title="Remove"
                  className="grid size-10 shrink-0 place-items-center rounded-full text-[var(--color-muted)] transition-colors hover:bg-[var(--color-paper-3)] hover:text-[var(--color-danger)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                >
                  <Trash className="size-[18px]" />
                </button>
              )}
            </div>
          ))}
        </div>
      </fieldset>
      <p className="mt-2 text-xs leading-5 text-[var(--color-muted)]">&ldquo;Preview on site&rdquo; in the page and post editors opens drafts on these, such as your live site and a staging copy.</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button type="button" className="h-10" onClick={saveSites} disabled={busy === 'site' || (!sitesChanged && done !== 'site')}>
          <ActionLabel icon={FloppyDisk} label="Save" busy={busy === 'site'} done={done === 'site' && 'Saved'} doneWords={['Saved']} onAccent />
        </Button>
        {sites.length < 10 && sites[sites.length - 1].trim() !== '' && (
          <Button type="button" variant="ghost" className="h-10" onClick={() => { setSites((current) => [...current, '']); setAdded(true); }}>
            <Plus className="size-4" /> Add a site
          </Button>
        )}
      </div>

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
    </StackedCard>
  );
}
