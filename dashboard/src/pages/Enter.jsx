import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { BootScreen } from '../components/ui/Skeleton';

/**
 * Where the control panel sends its overall admin: the link carries a
 * one-time code in its fragment, which is spent here for a session. The code
 * works once and only for a minute, so it is wiped from the address at once.
 */
export default function Enter() {
  const { enter } = useAuth();
  const navigate = useNavigate();
  const [code] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('code'));
  const [failed, setFailed] = useState(code ? null : 'This link has no sign-in code. Open the site again from the control panel.');
  // Spend the code once, even when React runs this effect twice in dev.
  const spent = useRef(false);

  useEffect(() => {
    if (spent.current) return;
    spent.current = true;

    window.history.replaceState(null, '', window.location.pathname);
    if (!code) return;

    enter(code)
      .then(() => navigate('/dashboard', { replace: true }))
      .catch((error) => setFailed(error.response?.data?.message || 'That sign-in link did not work. Open the site again from the control panel.'));
  }, [code, enter, navigate]);

  if (!failed) return <BootScreen />;

  return (
    <main className="dashboard-grain flex min-h-dvh items-center justify-center bg-[var(--color-paper)] px-6">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-semibold tracking-[-0.03em] text-[var(--color-ink)]">Could not sign you in</h1>
        <p className="mt-3 text-sm leading-6 text-[var(--color-muted)]">{failed}</p>
        <Link to="/login" className="mt-6 inline-block text-sm font-medium text-[var(--color-ink)] underline underline-offset-4">Sign in with a password</Link>
      </div>
    </main>
  );
}
