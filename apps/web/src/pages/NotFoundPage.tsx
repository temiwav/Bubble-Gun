import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="font-display text-4xl font-extrabold">Page not found</h1>
      <p className="text-white/70">That bubble popped.</p>
      <Link
        to="/"
        className="rounded-full bg-brand-gradient px-5 py-2 font-medium shadow-glow-purple"
      >
        Back home
      </Link>
    </main>
  );
}
