import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { reopenDashboard, useAuth } from '../lib/auth';
import { apiErrorMessage, cloudAPI } from '../lib/api';
import { Button, buttonVariants } from '@/components/shadcn/button';
import { Spinner } from '@/components/shadcn/spinner';
import { BootScreen } from '../components/ui/Skeleton';
import AuthShell, { AuthAside, authLinkClass } from '../components/AuthShell';

const article = (role) => (/^[aeiou]/.test(role) ? 'an' : 'a');

/**
 * Where an invitation email leads (#token=…). Signed in as the invited
 * account, it joins the site in one press; otherwise it leads to signing in
 * or making the account first, and back.
 */
export default function Invite() {
  const { user, isLoading, logout } = useAuth();
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') || '');
  const [invite, setInvite] = useState(null);
  const [problem, setProblem] = useState(token ? null : 'This invitation link is missing its code. Open it again from the email.');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) return;
    cloudAPI.invitation(token)
      .then((res) => setInvite(res.data.data))
      .catch((error) => setProblem(apiErrorMessage(error, 'This invitation cannot be opened.')));
  }, [token]);

  const accept = async () => {
    setBusy(true);
    try {
      await cloudAPI.accept(token);
      reopenDashboard();
    } catch (error) {
      setProblem(apiErrorMessage(error, 'Could not accept the invitation.'));
      setBusy(false);
    }
  };

  if (isLoading || (!invite && !problem)) return <BootScreen />;

  if (problem) {
    return (
      <AuthShell kicker="Invitation" title="This link no longer works." deck={problem}>
        <AuthAside><Link to="/dashboard" className={authLinkClass}>Go to the dashboard</Link></AuthAside>
      </AuthShell>
    );
  }

  const back = { returnTo: `/invite#token=${token}`, email: invite.email };
  const signedInAsThem = user && user.email.toLowerCase() === invite.email.toLowerCase();

  return (
    <AuthShell
      kicker="Invitation"
      title={`Join ${invite.site}.`}
      deck={`You are invited as ${article(invite.role)} ${invite.role}, at ${invite.email}.`}
    >
      {signedInAsThem && (
        <Button className="w-full py-3" onClick={accept} disabled={busy}>
          {busy && <Spinner data-icon="inline-start" />}
          Join {invite.site}
        </Button>
      )}

      {user && !signedInAsThem && (
        <>
          <p className="text-sm leading-6 text-[var(--color-ink-2)]">
            You are signed in as {user.email}. Sign out, then open the link again with {invite.email}.
          </p>
          <Button className="mt-5 w-full py-3" onClick={logout}>Sign out</Button>
        </>
      )}

      {!user && (invite.has_account ? (
        <Link to="/login" state={back} className={buttonVariants({ className: 'w-full py-3' })}>Sign in to join</Link>
      ) : (
        <Link to={`/signup#invite=${encodeURIComponent(token)}&email=${encodeURIComponent(invite.email)}`} className={buttonVariants({ className: 'w-full py-3' })}>Create your account</Link>
      ))}
    </AuthShell>
  );
}
