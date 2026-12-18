import type { ReactNode } from 'react';

export const inputCls =
  'rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-white/40 focus:border-brand-aqua-400 focus:outline-none';
export const btnPrimary =
  'rounded-full bg-brand-gradient px-5 py-2 text-sm font-semibold text-white shadow-glow-purple disabled:opacity-50';
export const btnGhost =
  'rounded-full border border-white/20 px-4 py-2 text-sm text-white/80 hover:bg-white/10 disabled:opacity-50';
export const btnDanger =
  'rounded-full border border-rose-400/40 px-4 py-2 text-sm text-rose-300 hover:bg-rose-500/10 disabled:opacity-50';

export function Card({
  title,
  children,
  action,
}: {
  title?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="bg-night-800/60 rounded-2xl border border-white/10 p-5">
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between">
          {title && <h2 className="font-display text-lg font-bold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) {
  return (
    <div className="bg-night-800/60 rounded-2xl border border-white/10 p-4">
      <p className="text-xs uppercase tracking-wide text-white/50">{label}</p>
      <p className="mt-1 font-display text-2xl font-extrabold">{value}</p>
      {sub && <p className="mt-1 text-xs text-white/50">{sub}</p>}
    </div>
  );
}

export function Pagination({
  page,
  totalPages,
  onPage,
}: {
  page: number;
  totalPages: number;
  onPage: (p: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="mt-4 flex items-center gap-2 text-sm">
      <button
        type="button"
        className={btnGhost}
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
      >
        ← Prev
      </button>
      <span className="text-white/60">
        Page {page} of {totalPages}
      </span>
      <button
        type="button"
        className={btnGhost}
        disabled={page >= totalPages}
        onClick={() => onPage(page + 1)}
      >
        Next →
      </button>
    </div>
  );
}

export function Empty({ text }: { text: string }) {
  return <p className="py-10 text-center text-white/50">{text}</p>;
}

export function Loading({ text = 'Loading…' }: { text?: string }) {
  return <p className="py-10 text-center text-white/50">{text}</p>;
}

export function ConfirmButton({
  label,
  confirmLabel = 'Confirm',
  onConfirm,
  className = btnDanger,
  disabled,
}: {
  label: string;
  confirmLabel?: string;
  onConfirm: () => void;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={className}
      disabled={disabled}
      onClick={() => {
        if (
          window.confirm(
            confirmLabel === 'Confirm' ? `Really ${label.toLowerCase()}?` : confirmLabel,
          )
        )
          onConfirm();
      }}
    >
      {label}
    </button>
  );
}
