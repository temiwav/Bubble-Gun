import { useEffect, useRef, useState } from 'react';
import { useGoogleLogin, useOAuthProviders } from '@/features/auth/use-auth';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize(config: { client_id: string; callback: (r: { credential: string }) => void }): void;
          renderButton(el: HTMLElement, opts: Record<string, unknown>): void;
        };
      };
    };
  }
}

let gisPromise: Promise<void> | null = null;
function loadGis(): Promise<void> {
  if (!gisPromise) {
    gisPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('Failed to load Google sign-in'));
      document.head.appendChild(s);
    });
  }
  return gisPromise;
}

/**
 * "Continue with Google" — real Google Identity Services button. Rendered only
 * when the API reports a configured OAuth client ID; nothing fake is shown.
 */
export function GoogleSignInButton({
  onError,
  onSuccess,
}: {
  onError: (msg: string) => void;
  onSuccess?: () => void;
}) {
  const { data: providers, isLoading } = useOAuthProviders();
  const googleLogin = useGoogleLogin();
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const clientId = providers?.google.enabled ? providers.google.clientId : null;

  useEffect(() => {
    if (!clientId || !ref.current) return;
    let cancelled = false;
    loadGis()
      .then(() => {
        if (cancelled || !window.google || !ref.current) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: ({ credential }) => {
            googleLogin.mutate(credential, {
              onSuccess: () => onSuccess?.(),
              onError: (e) => onError(e instanceof Error ? e.message : 'Google sign-in failed'),
            });
          },
        });
        ref.current.innerHTML = '';
        window.google.accounts.id.renderButton(ref.current, {
          theme: 'filled_black',
          size: 'large',
          width: 320,
          text: 'continue_with',
        });
        setReady(true);
      })
      .catch(() => onError('Could not load Google sign-in'));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId]);

  if (isLoading) return null;
  if (!clientId) return null; // OAuth not configured — don't show a dead button.
  return (
    <div className="flex flex-col items-center gap-2">
      <div ref={ref} aria-busy={!ready} />
      {googleLogin.isPending && <p className="text-xs text-white/60">Signing in with Google…</p>}
    </div>
  );
}
