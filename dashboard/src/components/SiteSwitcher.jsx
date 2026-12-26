import { useState } from 'react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/shadcn/dropdown-menu';
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/shadcn/dialog';
import { Button } from '@/components/shadcn/button';
import { Spinner } from '@/components/shadcn/spinner';
import { toast } from '@/components/shadcn/toast';
import Input from './ui/Input';
import { CaretUpDown, Plus } from '../lib/icons';
import { reopenDashboard, useAuth } from '../lib/auth';
import { apiErrorMessage, cloudAPI } from '../lib/api';

const roleLabel = (role) => role.charAt(0).toUpperCase() + role.slice(1);

/**
 * TuxCMS Cloud: the site being worked on, at the top of the sidebar, and
 * every other site the account belongs to. Moving to another, or making a
 * new one, opens the dashboard afresh on it.
 */
export default function SiteSwitcher({ rail = false, onTip, onTipEnd }) {
  const { user } = useAuth();
  const [making, setMaking] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const site = user?.site;
  const sites = user?.sites || [];

  const choose = async (id) => {
    if (Number(id) === site?.id) return;
    try {
      await cloudAPI.chooseSite(Number(id));
      reopenDashboard();
    } catch (err) {
      toast.add({ type: 'error', title: apiErrorMessage(err, 'Could not open that site') });
    }
  };

  const make = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await cloudAPI.createSite(name);
      reopenDashboard();
    } catch (err) {
      setError(err.response?.data?.errors?.name?.[0] || apiErrorMessage(err, 'Could not make the site'));
      setBusy(false);
    }
  };

  if (!site) return null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          onMouseEnter={(event) => onTip?.(event, site.name)}
          onMouseLeave={() => onTipEnd?.()}
          className={`mt-3 flex shrink-0 items-center rounded-xl text-left shadow-[inset_0_0_0_1px_var(--color-rule-2)] transition-colors duration-200 hover:bg-[var(--color-paper-2)] ${
            rail ? 'mx-auto h-11 w-11 justify-center' : 'h-11 gap-2.5 pl-3 pr-2.5'
          }`}
          aria-label={`Site: ${site.name}. Change site`}
        >
          {rail ? (
            <span className="text-[0.9375rem] font-semibold leading-none">{site.name.charAt(0).toUpperCase()}</span>
          ) : (
            <>
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{site.name}</span>
              <CaretUpDown className="h-4 w-4 shrink-0 text-[var(--color-muted)]" />
            </>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side={rail ? 'right' : 'bottom'}
          align="start"
          sideOffset={rail ? 12 : 6}
          className={`rounded-2xl p-2 ${rail ? 'w-64' : 'w-(--anchor-width)'}`}
        >
          <DropdownMenuGroup>
            <DropdownMenuLabel>Your sites</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={String(site.id)} onValueChange={choose}>
              {sites.map((item) => (
                <DropdownMenuRadioItem key={item.id} value={String(item.id)} className="rounded-xl py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{item.name}</span>
                    <span className="block text-xs text-[var(--color-muted)]">{roleLabel(item.role)}</span>
                  </span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem onClick={() => setMaking(true)} className="gap-3 rounded-xl py-2.5 font-medium text-[var(--color-ink)]">
              <Plus className="h-4 w-4" weight="bold" />
              New site
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={making} onOpenChange={(open) => { if (!open) { setMaking(false); setError(''); } }}>
        <DialogContent className="max-w-md">
          <form onSubmit={make}>
            <DialogHeader><DialogTitle>Make a new site</DialogTitle></DialogHeader>
            <DialogBody>
              <Input label="Site name" placeholder="Fieldwork Studio" value={name} error={error} required maxLength={120} autoFocus onChange={(event) => setName(event.target.value)} />
              <p className="mt-2 text-sm text-[var(--color-muted)]">You will be its admin. It starts empty, with its own API key.</p>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setMaking(false)}>Cancel</Button>
              <Button type="submit" disabled={busy}>{busy && <Spinner data-icon="inline-start" />}Make the site</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
