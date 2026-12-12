import { useState } from 'react';
import { GlobeHemisphereWest, Check, WarningCircle } from '../lib/icons';
import { ActionIcon, StableLabel } from './ui/Done';
import { useDone } from '../lib/useDone';
import { toast } from '@/components/shadcn/toast';
import { siteAPI } from '../lib/api';
import { useSiteStatus } from '../lib/useSiteStatus';

/**
 * Publishes the site by regenerating the static HTML.
 *
 * Shows real state — pending change count, last publish time, failures — so
 * an editor can tell whether what they see in the dashboard is actually live.
 * The button reports its own result: its globe turns into a spinner while it
 * works, then it reads Published with a green tick for a moment. Only a
 * failure needs a message of its own. With nothing waiting to go live it
 * rests, and wakes when a change is saved.
 */
export default function PublishButton() {
  const { status, refresh, nothingToPublish } = useSiteStatus();
  const [publishing, setPublishing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [done, flashDone] = useDone();

  const publish = async () => {
    setPublishing(true);
    setFailed(false);
    try {
      const res = await siteAPI.build();
      const { pages, webhooks = [] } = res.data.data;
      if (webhooks.some((hook) => !hook.ok)) {
        // Published, but a site built elsewhere did not take its rebuild call.
        toast.add({ type: 'error', title: res.data.message, timeout: 8000 });
      } else {
        flashDone(`Published ${pages} ${pages === 1 ? 'page' : 'pages'}`);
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
  } else if (done) {
    label = 'Published';
  }

  if (failed) {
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
        disabled={publishing || (nothingToPublish && !failed && !done)}
        title={done || (nothingToPublish && !failed ? 'Everything is live. Publish wakes up when something changes.' : undefined)}
        className="inline-flex min-h-9 items-center gap-2 whitespace-nowrap rounded-full bg-[var(--color-accent)] px-4 py-1.5 text-sm font-medium text-[var(--color-accent-ink)] transition-colors hover:bg-[var(--color-accent-strong)] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
      >
        <ActionIcon busy={publishing} done={done} icon={GlobeHemisphereWest} onAccent className="size-4" />
        <StableLabel words={['Publish', 'Publishing…', 'Published']} current={label} />
      </button>
    </div>
  );
}
