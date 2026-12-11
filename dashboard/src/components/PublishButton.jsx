import { useState, useEffect, useCallback } from 'react';
import { GlobeHemisphereWest, Check, CircleNotch, WarningCircle } from '../lib/icons';
import { toast } from '@/components/shadcn/toast';
import { siteAPI } from '../lib/api';

/**
 * Publishes the site by regenerating the static HTML.
 *
 * Shows real state — pending change count, last publish time, failures — so
 * an editor can tell whether what they see in the dashboard is actually live.
 */
export default function PublishButton() {
  const [status, setStatus] = useState(null);
  const [publishing, setPublishing] = useState(false);
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const res = await siteAPI.status();
      setStatus(res.data.data);
    } catch {
      // A status failure shouldn't block editing; the button still works.
    }
  }, []);

  useEffect(() => {
    refresh();

    // No timer: the status is asked for again when a save republishes, and
    // when someone comes back to the tab, in case another person published.
    const onReturn = () => { if (document.visibilityState === 'visible') refresh(); };
    window.addEventListener('tuxcms:published', refresh);
    document.addEventListener('visibilitychange', onReturn);

    return () => {
      window.removeEventListener('tuxcms:published', refresh);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, [refresh]);

  const publish = async () => {
    setPublishing(true);
    setFailed(false);
    try {
      const res = await siteAPI.build();
      const { pages, webhooks = [] } = res.data.data;
      if (webhooks.some((hook) => !hook.ok)) {
        // Published, but a site built elsewhere did not take its rebuild call.
        toast.add({ type: 'error', title: res.data.message, timeout: 8000 });
      } else if (webhooks.length) {
        toast.add({ type: 'success', title: res.data.message });
      } else {
        toast.add({ type: 'success', title: `Published ${pages} ${pages === 1 ? 'page' : 'pages'}` });
      }
      await refresh();
    } catch (error) {
      setFailed(true);
      toast.add({ type: 'error', title: error.response?.data?.message || 'Publish failed' });
    } finally {
      setPublishing(false);
    }
  };

  const pending = status?.pending_changes ?? 0;
  const lastPublished = status?.last_published_at
    ? new Date(status.last_published_at)
    : null;

  const relativeTime = (date) => {
    const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
    if (seconds < 60) return 'just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    return date.toLocaleDateString();
  };

  let label = 'Publish';
  let detail = null;

  if (publishing) {
    label = 'Publishing…';
  } else if (failed) {
    detail = 'Last publish failed';
  } else if (pending > 0) {
    detail = `${pending} ${pending === 1 ? 'change' : 'changes'} pending`;
  } else if (lastPublished) {
    detail = `Published ${relativeTime(lastPublished)}`;
  } else {
    detail = 'Not published yet';
  }

  return (
    <div className="flex items-center gap-3">
      <div className="hidden text-right sm:block">
        <div className="flex items-center justify-end gap-1.5 text-xs text-[var(--color-muted)]">
          {failed ? (
            <WarningCircle className="h-3.5 w-3.5" weight="fill" />
          ) : pending > 0 ? (
            <span className="h-2 w-2 rounded-full bg-[var(--color-warn)]" />
          ) : lastPublished ? (
            <Check className="h-3.5 w-3.5" weight="bold" />
          ) : null}
          {detail}
        </div>
      </div>

      <button
        onClick={publish}
        disabled={publishing}
        className="inline-flex min-h-9 items-center gap-2 whitespace-nowrap rounded-full bg-[var(--color-accent)] px-4 py-1.5 text-sm font-medium text-[var(--color-accent-ink)] transition-colors hover:bg-[var(--color-accent-strong)] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
      >
        {publishing ? (
          <CircleNotch className="h-4 w-4 animate-spin" weight="bold" />
        ) : (
          <GlobeHemisphereWest className="h-4 w-4" weight="bold" />
        )}
        {label}
      </button>
    </div>
  );
}
