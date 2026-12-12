import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { apiErrorMessage } from '../lib/api';
import { toast } from '@/components/shadcn/toast';
import { Button } from '@/components/shadcn/button';
import { Spinner } from '@/components/shadcn/spinner';
import Input from '../components/ui/Input';
import AuthShell, { AuthAside, authLinkClass } from '../components/AuthShell';

// An invitation sends people here as #invite=<token>&email=<address>.
const fromInvitation = () => {
  const params = new URLSearchParams(window.location.hash.slice(1));
  return { invite: params.get('invite') || '', email: params.get('email') || '' };
};

/** Signing up for TuxCMS Cloud. */
export default function Signup() {
  const navigate = useNavigate();
  const { register } = useAuth();
  const [{ invite, email: invitedEmail }] = useState(fromInvitation);
  const [form, setForm] = useState({ name: '', email: invitedEmail, password: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      await register({ ...form, invite: invite || undefined });
      navigate('/dashboard');
    } catch (error) {
      const fields = error.response?.data?.errors;
      if (fields) setErrors(Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, value[0]])));
      else toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not create the account') });
    } finally {
      setBusy(false);
    }
  };

  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });

  return (
    <AuthShell
      kicker="TuxCMS"
      title={invite ? 'Join your team.' : 'Start a site.'}
      deck={invite
        ? 'Make your account, and you join the site you were invited to.'
        : 'Make your account, confirm your email, then name your first site.'}
    >
      <form onSubmit={submit} className="space-y-5">
        <Input label="Your name" autoComplete="name" value={form.name} error={errors.name} required onChange={set('name')} />
        <Input label="Email" type="email" autoComplete="email" placeholder="name@example.com" value={form.email} error={errors.email} required readOnly={Boolean(invite && invitedEmail)} onChange={set('email')} />
        <Input label="Password" type="password" autoComplete="new-password" placeholder="At least 8 characters" value={form.password} error={errors.password} required minLength={8} onChange={set('password')} />
        <Button type="submit" className="mt-2 w-full py-3" disabled={busy}>
          {busy && <Spinner data-icon="inline-start" />}
          Create account
        </Button>
      </form>
      <AuthAside>
        Already have an account? <Link to="/login" className={authLinkClass}>Sign in</Link>
      </AuthAside>
    </AuthShell>
  );
}
