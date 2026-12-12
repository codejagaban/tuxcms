import { useCallback, useEffect, useState } from 'react';
import { siteAPI } from './api';

/**
 * The site's publish state: what is waiting to go live and when it last did.
 * Asked again after any change is saved, after a publish, and when someone
 * comes back to the tab, in case another person published meanwhile.
 */
export function useSiteStatus() {
  const [status, setStatus] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const res = await siteAPI.status();
      setStatus(res.data.data);
    } catch {
      // A status failure shouldn't block editing; Publish stays usable.
    }
  }, []);

  useEffect(() => {
    siteAPI.status().then((res) => setStatus(res.data.data)).catch(() => {});
    const onReturn = () => { if (document.visibilityState === 'visible') refresh(); };
    window.addEventListener('tuxcms:published', refresh);
    window.addEventListener('tuxcms:changed', refresh);
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      window.removeEventListener('tuxcms:published', refresh);
      window.removeEventListener('tuxcms:changed', refresh);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, [refresh]);

  // Unknown (still loading, or the check failed) counts as something to publish.
  const nothingToPublish = status ? (status.pending_changes ?? 0) === 0 : false;

  return { status, refresh, nothingToPublish };
}
