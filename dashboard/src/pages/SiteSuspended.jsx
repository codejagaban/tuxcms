import { useState } from 'react';
import { reopenDashboard, useAuth } from '../lib/auth';
import { apiErrorMessage, cloudAPI } from '../lib/api';
import { toast } from '@/components/shadcn/toast';
import { Button } from '@/components/shadcn/button';
import { Spinner } from '@/components/shadcn/spinner';
import AuthShell, { AuthAside, authLinkClass } from '../components/AuthShell';

/**
 * TuxCMS Cloud: the site chosen is suspended, so none of its screens answer.
 * Its people can move to another of their sites, or sign out.
 */
export default function SiteSuspended() {
  const { user, logout } = useAuth();
  const [moving, setMoving] = useState(null);
  const others = (user?.sites || []).filter((site) => site.id !== user?.site?.id);

  const open = async (site) => {
    setMoving(site.id);
    try {
      await cloudAPI.chooseSite(site.id);
      reopenDashboard();
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not open that site') });
      setMoving(null);
    }
  };

  return (
    <AuthShell
      title={user?.site?.name ? `${user.site.name} is suspended.` : 'This site is suspended.'}
      deck="Its content is kept, but its dashboard and API are off for now. Write to support@tuxcms.com to find out why."
    >
      {others.length > 0 && (
        <div className="flex flex-col gap-3">
          {others.map((site) => (
            <Button key={site.id} variant="outline" className="w-full justify-between py-3" onClick={() => open(site)} disabled={moving !== null}>
              <span className="truncate">Open {site.name}</span>
              {moving === site.id && <Spinner data-icon="inline-end" />}
            </Button>
          ))}
        </div>
      )}
      <AuthAside>
        <button type="button" onClick={logout} className={authLinkClass}>Sign out</button>
      </AuthAside>
    </AuthShell>
  );
}
