import { BRAND } from '@bubblerush/shared';
import { Bubbles } from '@/components/Bubbles';
import { Logo } from '@/components/Logo';
import { ApiStatusBadge } from '@/features/health/ApiStatusBadge';

/** Iteration 1 foundation page. The storefront is built in later iterations. */
export function HomePage() {
  return (
    <div className="relative isolate flex min-h-screen flex-col overflow-hidden">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_left,rgba(26,92,245,0.45),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(124,51,245,0.45),transparent_55%)]" />
      <Bubbles />

      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6">
        <Logo />
        <ApiStatusBadge />
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col items-start justify-center px-6 pb-24">
        <p className="mb-4 rounded-full bg-brand-purple-500/20 px-4 py-1 text-sm font-medium text-brand-purple-200 ring-1 ring-brand-purple-400/40">
          Bubble guns · Bubble blasters · Bubble machines · Party packs
        </p>
        <h1 className="max-w-3xl font-display text-5xl font-extrabold leading-tight sm:text-7xl">
          <span className="bg-gradient-to-r from-brand-aqua-300 via-brand-blue-300 to-brand-purple-300 bg-clip-text text-transparent">
            {BRAND.tagline}
          </span>
        </h1>
        <p className="mt-6 max-w-xl text-lg text-white/75">
          Stock up on bubble fun for parties, events and retail shelves. Bulk pricing for vendors,
          easy ordering for everyone.
        </p>
        <p className="mt-10 inline-flex items-center gap-2 rounded-2xl border border-brand-aqua-400/30 bg-white/5 px-5 py-3 text-sm text-brand-aqua-200 shadow-glow">
          Our store is being built. Check back soon.
        </p>
      </main>
    </div>
  );
}
