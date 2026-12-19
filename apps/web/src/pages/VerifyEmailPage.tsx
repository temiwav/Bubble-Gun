import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiClientError } from '@/lib/api-client';
import { useRequestVerification, useVerifyEmail, useMe } from '@/features/auth/use-auth';
import { usePageMeta } from '@/lib/use-page-meta';

/** Handles the email-verification link: verifies ?token= or offers a resend. */
export function VerifyEmailPage() {
  usePageMeta('Verify email', 'Confirm your BubbleRush email address.', true);
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const { data: me } = useMe();
  const verify = useVerifyEmail();
  const resend = useRequestVerification();
  const attempted = useRef(false);
  const [result, setResult] = useState<'pending' | 'ok' | 'error'>('pending');
  const [error, setError] = useState<string | null>(null);
  const [devToken, setDevToken] = useState<string | null>(null);

  useEffect(() => {
    if (!token || attempted.current) return;
    attempted.current = true;
    verify.mutate(token, {
      onSuccess: () => setResult('ok'),
      onError: (e) => {
        setResult('error');
        setError(e instanceof ApiClientError ? e.message : 'Verification failed.');
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-white/10 bg-white/5 p-8">
      <h1 className="font-display text-3xl font-extrabold">Verify email</h1>
      <div className="mt-6 flex flex-col gap-4 text-sm text-white/80">
        {token && result === 'pending' && <p>Verifying your email…</p>}
        {result === 'ok' && (
          <>
            <p>Your email is verified. Thanks for confirming your account.</p>
            <Link to="/" className="text-brand-aqua-300 hover:underline">
              Continue shopping
            </Link>
          </>
        )}
        {result === 'error' && (
          <>
            <p role="alert" className="text-brand-neon-pink">
              {error}
            </p>
            <p>The link may have expired — request a new one below.</p>
          </>
        )}
        {!token && (
          <>
            {me?.emailVerified ? (
              <p>Your email is already verified.</p>
            ) : (
              <p>
                Click below to send a new verification link
                {me ? ` to ${me.email}` : ''}.
              </p>
            )}
            {!me?.emailVerified && (
              <button
                type="button"
                disabled={resend.isPending || !me}
                onClick={() =>
                  resend.mutate(undefined, {
                    onSuccess: (r) => r.devToken && setDevToken(r.devToken),
                    onError: (e) =>
                      setError(e instanceof ApiClientError ? e.message : 'Request failed'),
                  })
                }
                className="rounded-full bg-brand-gradient px-6 py-3 font-display font-bold disabled:opacity-50"
              >
                {resend.isPending ? 'Sending…' : me ? 'Resend verification email' : 'Sign in first'}
              </button>
            )}
            {resend.isSuccess && !devToken && (
              <p className="text-brand-aqua-300">Verification email sent — check your inbox.</p>
            )}
            {devToken && (
              <p className="rounded-lg border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-200">
                Dev mode:{' '}
                <Link to={`/verify-email?token=${devToken}`} className="underline">
                  open the verification link
                </Link>
              </p>
            )}
            {error && (
              <p role="alert" className="text-brand-neon-pink">
                {error}
              </p>
            )}
            {!me && (
              <Link to="/login" className="text-brand-aqua-300 hover:underline">
                Sign in
              </Link>
            )}
          </>
        )}
      </div>
    </div>
  );
}
