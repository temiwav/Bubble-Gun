import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ApiClientError } from '@/lib/api-client';
import { useResetPassword } from '@/features/auth/use-auth';
import { usePageMeta } from '@/lib/use-page-meta';

const inputClass =
  'w-full rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-white placeholder:text-white/40 focus:border-brand-aqua-400 focus:outline-none';

export function ResetPasswordPage() {
  usePageMeta('Reset password', 'Choose a new BubbleRush password.', true);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const reset = useResetPassword();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    reset.mutate(
      { token, password },
      {
        onSuccess: () => setDone(true),
        onError: (err) =>
          setError(
            err instanceof ApiClientError ? err.message : 'Reset failed — request a new link.',
          ),
      },
    );
  };

  if (!token) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-white/10 bg-white/5 p-8">
        <h1 className="font-display text-2xl font-extrabold">Invalid reset link</h1>
        <p className="mt-4 text-sm text-white/70">
          This link is missing its token.{' '}
          <Link to="/forgot-password" className="text-brand-aqua-300 hover:underline">
            Request a new reset link
          </Link>
          .
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-white/10 bg-white/5 p-8">
      <h1 className="font-display text-3xl font-extrabold">Choose a new password</h1>
      {done ? (
        <div className="mt-6 flex flex-col gap-4">
          <p className="text-sm text-white/80">
            Your password has been updated. Sign in with your new password.
          </p>
          <button
            onClick={() => navigate('/login')}
            className="rounded-full bg-brand-gradient px-6 py-3 font-display font-bold"
          >
            Sign in
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
          <label className="flex flex-col gap-1 text-sm text-white/80">
            New password
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
            />
            <span className="text-xs text-white/50">
              At least 8 characters with a letter and a digit.
            </span>
          </label>
          <label className="flex flex-col gap-1 text-sm text-white/80">
            Confirm new password
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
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
            disabled={reset.isPending}
            className="rounded-full bg-brand-gradient px-6 py-3 font-display font-bold disabled:opacity-50"
          >
            {reset.isPending ? 'Updating…' : 'Reset password'}
          </button>
        </form>
      )}
    </div>
  );
}
