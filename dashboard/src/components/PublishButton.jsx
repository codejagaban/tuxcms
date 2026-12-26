import { useState } from 'react';
import { GlobeHemisphereWest, Check, WarningCircle } from '../lib/icons';
import { ActionLabel } from './ui/Done';
import { useDone } from '../lib/useDone';
import { toast } from '@/components/shadcn/toast';
import { siteAPI } from '../lib/api';
import { useSiteStatus } from '../lib/useSiteStatus';
import { showDate } from '../lib/dates';

/**
 * Publishes the site by regenerating the static HTML.
 *
 * Shows real state — pending change count, last publish time, failures — so
 * an editor can tell whether what they see in the dashboard is actually live.
 * The button reports its own result: its globe turns into a spinner while it
 * works, then it reads Published with a green tick for a moment. Only a
 * failure needs a message of its own. With nothing waiting to go live it
 * rests as a quiet grey pill, and turns black again when a change is saved.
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
    return showDate(date);
  };

  // Resting: everything is live, so the button steps back to a quiet grey
  // until a change is saved. It is not dimmed, which would read as broken.
  const resting = nothingToPublish && !failed && !done && !publishing;

  let detail = null;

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
        disabled={publishing || resting}
        title={done || (resting ? 'Everything is live. Publish wakes up when something changes.' : undefined)}
        className={`inline-flex min-h-9 items-center pointer-coarse:min-h-11 gap-2 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-medium [transition:color_150ms,background-color_150ms,scale_100ms_ease-out] motion-safe:enabled:active:scale-[0.97] ${
          resting
            ? 'cursor-default bg-[var(--color-paper-3)] text-[var(--color-ink-2)]'
            : 'bg-[var(--color-accent)] text-[var(--color-accent-ink)] hover:bg-[var(--color-accent-strong)] disabled:cursor-progress'
        }`}
      >
        <ActionLabel icon={GlobeHemisphereWest} label="Publish" busy={publishing} done={done && 'Published'} doneWords={['Published']} onAccent={!resting} />
      </button>
    </div>
  );
}
