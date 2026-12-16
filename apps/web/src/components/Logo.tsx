import { BRAND } from '@bubblerush/shared';

export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display font-extrabold ${className}`}>
      <span
        aria-hidden
        className="relative inline-block h-8 w-8 rounded-full bg-brand-gradient shadow-glow"
      >
        <span className="absolute left-1.5 top-1.5 h-2 w-2 rounded-full bg-white/70" />
      </span>
      <span className="bg-gradient-to-r from-brand-aqua-300 via-white to-brand-purple-300 bg-clip-text text-2xl tracking-tight text-transparent">
        {BRAND.name}
      </span>
    </span>
  );
}
