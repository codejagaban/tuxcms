import { useState } from 'react';
import { reopenDashboard, useAuth } from '../lib/auth';
import { apiErrorMessage, authAPI, cloudAPI } from '../lib/api';
import { toast } from '@/components/shadcn/toast';
import { Button } from '@/components/shadcn/button';
import { Spinner } from '@/components/shadcn/spinner';
import Input from '../components/ui/Input';
import AuthShell, { AuthAside, authLinkClass } from '../components/AuthShell';

/**
 * A TuxCMS Cloud account with no site yet: first it confirms its email, then
 * it names a site. Also where someone lands after deleting their last site.
 */
export default function NoSiteYet() {
  const { user } = useAuth();
  return user?.email_verified_at ? <NameSite /> : <ConfirmEmail />;
}

function ConfirmEmail() {
  const { user, refresh, logout } = useAuth();
  const [checking, setChecking] = useState(false);
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState('');

  const check = async () => {
    setChecking(true);
    try {
      const next = await refresh();
      if (!next.email_verified_at) setNote('Not confirmed yet. Open the link in the email, then try again.');
    } finally {
      setChecking(false);
    }
  };

  const resend = async () => {
    setSending(true);
    try {
      await authAPI.resendConfirmation();
      setNote(`Sent again to ${user.email}.`);
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not send it again') });
    } finally {
      setSending(false);
    }
  };

  return (
    <AuthShell
      kicker="One more step"
      title="Check your inbox."
      deck={`We sent a link to ${user?.email}. Open it to confirm your email, then come back here.`}
    >
      <div className="flex flex-col gap-3">
        <Button className="w-full py-3" onClick={check} disabled={checking}>
          {checking && <Spinner data-icon="inline-start" />}
          I have confirmed it
        </Button>
        <Button variant="ghost" className="w-full" onClick={resend} disabled={sending}>
          {sending && <Spinner data-icon="inline-start" />}
          Send the link again
        </Button>
      </div>
      <p className="mt-4 min-h-[1lh] text-sm text-[var(--color-muted)]" role="status">{note}</p>
      <AuthAside>
        Wrong address? <button type="button" onClick={logout} className={authLinkClass}>Sign out</button> and sign up again.
      </AuthAside>
    </AuthShell>
  );
}

function NameSite() {
  const { user, logout } = useAuth();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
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

  return (
    <AuthShell
      kicker={`Signed in as ${user?.email}`}
      title="Name your site."
      deck="The website this content is for. You can rename it later, and make more sites."
    >
      <form onSubmit={submit} className="space-y-5">
        <Input label="Site name" placeholder="Fieldwork Studio" value={name} error={error} required maxLength={120} autoFocus onChange={(event) => setName(event.target.value)} />
        <Button type="submit" className="w-full py-3" disabled={busy}>
          {busy && <Spinner data-icon="inline-start" />}
          Make the site
        </Button>
      </form>
      <AuthAside>
        <button type="button" onClick={logout} className={authLinkClass}>Sign out</button>
      </AuthAside>
    </AuthShell>
  );
}
