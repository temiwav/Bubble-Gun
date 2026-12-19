import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ApiClientError } from '@/lib/api-client';
import { useLogin } from '@/features/auth/use-auth';
import { usePageMeta } from '@/lib/use-page-meta';
import { GoogleSignInButton } from '@/components/GoogleButton';

const inputClass =
  'w-full rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-white placeholder:text-white/40 focus:border-brand-aqua-400 focus:outline-none';

export function LoginPage() {
  usePageMeta('Sign in', 'Sign in to your BubbleRush account.');
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next');
  // Only same-origin paths are honoured — never an absolute/external URL.
  const dest = next && next.startsWith('/') ? next : '/';
  const login = useLogin();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    login.mutate(
      { email, password },
      {
        onSuccess: () => navigate(dest),
        onError: (err) =>
          setError(err instanceof ApiClientError ? err.message : 'Sign-in failed. Try again.'),
      },
    );
  };

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-white/10 bg-white/5 p-8">
      <h1 className="font-display text-3xl font-extrabold">Sign in</h1>
      <div className="mt-6">
        <GoogleSignInButton onError={setError} onSuccess={() => navigate(dest)} />
      </div>
      <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm text-white/80">
          Email
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-white/80">
          Password
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-brand-neon-pink">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={login.isPending}
          className="rounded-full bg-brand-gradient px-6 py-3 font-display font-bold disabled:opacity-50"
        >
          {login.isPending ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <div className="mt-4 flex items-center justify-between text-sm text-white/60">
        <span>
          No account?{' '}
          <Link to="/register" className="text-brand-aqua-300 hover:underline">
            Register
          </Link>
        </span>
        <Link to="/forgot-password" className="text-brand-aqua-300 hover:underline">
          Forgot password?
        </Link>
      </div>
    </div>
  );
}
