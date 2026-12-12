import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { useAuth } from '../lib/auth';
import { authAPI } from '../lib/api';
import { Button } from '@/components/shadcn/button';
import { Spinner } from '@/components/shadcn/spinner';
import Input from '../components/ui/Input';
import AuthShell, { AuthAside, authLinkClass } from '../components/AuthShell';

const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [cloud, setCloud] = useState(false);
  const { register, handleSubmit, formState: { errors } } = useForm();
  // Where to go after signing in: back to an invitation, or the dashboard.
  const returnTo = location.state?.returnTo || '/dashboard';

  // In TuxCMS Cloud anyone may sign up; a self-hosted site has no sign-up.
  useEffect(() => {
    authAPI.options().then((res) => setCloud(Boolean(res.data.data?.cloud))).catch(() => {});
  }, []);

  const onSubmit = async (data) => {
    setIsLoading(true);
    try {
      await login(data.email, data.password);
      navigate(returnTo);
    } catch (error) {
      console.error('Login error:', error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthShell
      kicker={cloud ? 'TuxCMS' : 'Private workspace'}
      title="Welcome back."
      deck={cloud ? 'Sign in to manage your sites.' : 'Sign in to manage your website.'}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        <Input
          label="Email"
          type="email"
          placeholder="name@example.com"
          autoComplete="email"
          defaultValue={location.state?.email}
          error={errors.email?.message}
          {...register('email', {
            required: 'Email is required',
            pattern: {
              value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
              message: 'Invalid email address',
            },
          })}
        />

        <Input
          label="Password"
          type="password"
          placeholder="••••••••"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password', {
            required: 'Password is required',
            minLength: {
              value: 6,
              message: 'Password must be at least 6 characters',
            },
          })}
        />

        <Button type="submit" className="mt-2 w-full py-3" disabled={isLoading}>
          {isLoading && <Spinner data-icon="inline-start" />}
          Sign in
        </Button>
      </form>

      {cloud ? (
        <AuthAside>
          New to TuxCMS? <Link to="/signup" className={authLinkClass}>Create an account</Link>
        </AuthAside>
      ) : (
        // Accounts on a self-hosted site are made by its admin, or with
        // `php artisan user:create`.
        <AuthAside>Access is managed by your site administrator.</AuthAside>
      )}
    </AuthShell>
  );
};

export default Login;
