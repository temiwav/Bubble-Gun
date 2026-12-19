import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ApiClientError } from '@/lib/api-client';
import { useForgotPassword } from '@/features/auth/use-auth';
import { usePageMeta } from '@/lib/use-page-meta';

const inputClass =
  'w-full rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-white placeholder:text-white/40 focus:border-brand-aqua-400 focus:outline-none';

export function ForgotPasswordPage() {
  usePageMeta('Forgot password', 'Request a BubbleRush password reset link.', true);
  const forgot = useForgotPassword();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [devToken, setDevToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    forgot.mutate(email, {
      onSuccess: (r) => {
        setSent(true);
        if (r.devToken) setDevToken(r.devToken);
      },
      onError: (err) =>
        setError(err instanceof ApiClientError ? err.message : 'Request failed. Try again.'),
    });
  };

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-white/10 bg-white/5 p-8">
      <h1 className="font-display text-3xl font-extrabold">Forgot password</h1>
      {sent ? (
        <div className="mt-6 flex flex-col gap-4">
          <p className="text-sm text-white/80">
            If an account exists for <strong>{email}</strong>, a password reset link is on its
            way. Check your inbox — the link expires in 1 hour.
          </p>
          {devToken && (
            <p className="rounded-lg border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-200">
              Dev mode:{' '}
              <Link to={`/reset-password?token=${devToken}`} className="underline">
                open the reset link
              </Link>
            </p>
          )}
          <Link to="/login" className="text-sm text-brand-aqua-300 hover:underline">
            Back to sign in
          </Link>
        </div>
      ) : (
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
          {error && (
            <p role="alert" className="text-sm text-brand-neon-pink">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={forgot.isPending}
            className="rounded-full bg-brand-gradient px-6 py-3 font-display font-bold disabled:opacity-50"
          >
            {forgot.isPending ? 'Sending…' : 'Send reset link'}
          </button>
          <Link to="/login" className="text-sm text-brand-aqua-300 hover:underline">
            Back to sign in
          </Link>
        </form>
      )}
    </div>
  );
}
