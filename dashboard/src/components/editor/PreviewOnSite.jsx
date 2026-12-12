import { useState } from 'react';
import { toast } from '@/components/shadcn/toast';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/shadcn/dropdown-menu';
import api, { apiErrorMessage } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { ArrowUpRight, CaretDown } from '../../lib/icons';

const host = (url) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};

const LOOK = 'hidden items-center gap-1.5 px-2 text-sm font-medium text-[var(--color-ink-2)] transition-colors hover:text-[var(--color-ink)] disabled:opacity-60 data-popup-open:text-[var(--color-ink)] sm:inline-flex';

/**
 * Opens the last saved version of a page or post on a site built elsewhere,
 * in its draft mode. Shown only when a site's address is set (API &
 * webhooks); with several sites it asks which. The tab opens at the click,
 * so no popup blocker stops it, and is sent on once TuxCMS has made the
 * hour-long link.
 */
export default function PreviewOnSite({ kind, id }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const sites = user?.preview_sites || [];

  if (!sites.length || !id) return null;

  const open = async (site) => {
    const tab = window.open('', '_blank');
    setBusy(true);
    try {
      const response = await api.post(`/${kind === 'post' ? 'posts' : 'pages'}/${id}/preview-link`, { site });
      if (tab) {
        tab.opener = null;
        tab.location.href = response.data.data.url;
      } else {
        window.location.assign(response.data.data.url);
      }
    } catch (error) {
      tab?.close();
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not open the preview') });
    } finally {
      setBusy(false);
    }
  };

  if (sites.length === 1) {
    return (
      <button type="button" onClick={() => open(sites[0])} disabled={busy} title={`Opens the last saved version on ${host(sites[0])}`} className={LOOK}>
        Preview on site <ArrowUpRight className="h-4 w-4" />
      </button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger disabled={busy} className={LOOK}>
        Preview on site <CaretDown className="h-4 w-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuGroup>
          {sites.map((site) => (
            <DropdownMenuItem key={site} onClick={() => open(site)}>
              {host(site)}
              <ArrowUpRight className="ml-auto text-[var(--color-muted)]" />
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
