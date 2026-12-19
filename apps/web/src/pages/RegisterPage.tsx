import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ApiClientError } from '@/lib/api-client';
import { useRegister } from '@/features/auth/use-auth';
import { usePageMeta } from '@/lib/use-page-meta';
import { GoogleSignInButton } from '@/components/GoogleButton';

const inputClass =
  'w-full rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-white placeholder:text-white/40 focus:border-brand-aqua-400 focus:outline-none';

export function RegisterPage() {
  usePageMeta('Create account', 'Create a BubbleRush wholesale account.');
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next');
  const dest = next && next.startsWith('/') ? next : '/';
  const register = useRegister();
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    acceptTerms: false,
  });
  const [error, setError] = useState<string | null>(null);

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!form.acceptTerms) {
      setError('You must accept the terms and conditions.');
      return;
    }
    register.mutate(
      {
        firstName: form.firstName,
        lastName: form.lastName,
        email: form.email,
        password: form.password,
        confirmPassword: form.confirmPassword,
        acceptTerms: true,
        ...(form.phone ? { phone: form.phone } : {}),
      },
      {
        onSuccess: () => navigate(dest),
        onError: (err) =>
          setError(err instanceof ApiClientError ? err.message : 'Registration failed.'),
      },
    );
  };

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-white/10 bg-white/5 p-8">
      <h1 className="font-display text-3xl font-extrabold">Create account</h1>
      <div className="mt-6">
        <GoogleSignInButton onError={setError} onSuccess={() => navigate(dest)} />
      </div>
      <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-sm text-white/80">
            First name
            <input
              required
              value={form.firstName}
              onChange={set('firstName')}
              autoComplete="given-name"
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm text-white/80">
            Last name
            <input
              required
              value={form.lastName}
              onChange={set('lastName')}
              autoComplete="family-name"
              className={inputClass}
            />
          </label>
        </div>
        <label className="flex flex-col gap-1 text-sm text-white/80">
          Email
          <input
            type="email"
            required
            value={form.email}
            onChange={set('email')}
            autoComplete="email"
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-white/80">
          Phone (optional)
          <input
            type="tel"
            value={form.phone}
            onChange={set('phone')}
            autoComplete="tel"
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-white/80">
          Password
          <input
            type="password"
            required
            minLength={8}
            value={form.password}
            onChange={set('password')}
            autoComplete="new-password"
            className={inputClass}
          />
          <span className="text-xs text-white/50">
            At least 8 characters with a letter and a digit.
          </span>
        </label>
        <label className="flex flex-col gap-1 text-sm text-white/80">
          Confirm password
          <input
            type="password"
            required
            minLength={8}
            value={form.confirmPassword}
            onChange={set('confirmPassword')}
            autoComplete="new-password"
            className={inputClass}
          />
        </label>
        <label className="flex items-start gap-2 text-sm text-white/70">
          <input
            type="checkbox"
            required
            checked={form.acceptTerms}
            onChange={(e) => setForm((f) => ({ ...f, acceptTerms: e.target.checked }))}
            className="mt-1"
          />
          <span>
            I accept the{' '}
            <Link to="/terms" className="text-brand-aqua-300 hover:underline">
              terms and conditions
            </Link>
            .
          </span>
        </label>
        {error && (
          <p role="alert" className="text-sm text-brand-neon-pink">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={register.isPending}
          className="rounded-full bg-brand-gradient px-6 py-3 font-display font-bold disabled:opacity-50"
        >
          {register.isPending ? 'Creating…' : 'Create account'}
        </button>
      </form>
      <p className="mt-4 text-sm text-white/60">
        Already registered?{' '}
        <Link to="/login" className="text-brand-aqua-300 hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
