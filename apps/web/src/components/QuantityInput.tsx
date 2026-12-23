import { useEffect, useRef, useState } from 'react';

type Props = {
  /** Last committed quantity — the source of truth while the field is not being edited. */
  value: number;
  /** Called once with a validated integer when editing commits (blur, Enter, or ±). */
  onCommit: (quantity: number) => void;
  /** Hard floor for the input itself (business minimums stay a separate warning). */
  min?: number;
  /** Stock cap; committing above it clamps and reports. */
  max?: number;
  disabled?: boolean;
  /** Accessible name for the text input, e.g. `Quantity for ${product.name}`. */
  label: string;
  /** Error/hint text managed by the parent (e.g. a stock warning). */
  hint?: string | null;
  compact?: boolean;
};

/**
 * Quantity stepper: type directly, clear and retype freely, or use ±.
 * The field keeps a free-text draft while focused — an empty field is only
 * resolved on blur/Enter, never forced back mid-typing.
 */
export function QuantityInput({
  value,
  onCommit,
  min = 1,
  max,
  disabled,
  label,
  hint,
  compact,
}: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // If the committed value changes elsewhere (e.g. a server cart refresh),
  // drop any stale draft/error so the input shows the truth.
  useEffect(() => {
    setDraft(null);
    setError(null);
  }, [value]);

  const clamp = (n: number) => Math.min(Math.max(n, min), max ?? Number.MAX_SAFE_INTEGER);

  const commit = (raw: string | null) => {
    const parsed = raw === null || raw === '' ? NaN : Number(raw);
    if (!Number.isFinite(parsed)) {
      // Empty or unparseable — restore the last good value rather than forcing 1.
      setDraft(null);
      setError(null);
      return;
    }
    const next = clamp(Math.trunc(parsed));
    if (parsed > (max ?? Number.MAX_SAFE_INTEGER)) {
      setError(`Only ${max} in stock`);
    } else if (parsed < min) {
      setError(`Minimum quantity is ${min}`);
    } else {
      setError(null);
    }
    setDraft(null);
    if (next !== value) onCommit(next);
  };

  const step = (delta: number) => {
    if (disabled) return;
    setDraft(null);
    setError(null);
    onCommit(clamp(value + delta));
  };

  const shown = draft ?? String(value);
  const pad = compact ? 'px-1 py-1' : 'px-1 py-2';
  const btn = compact ? 'h-8 w-8 text-base' : 'h-10 w-10 text-lg';
  const field = compact ? 'w-12 text-sm' : 'w-16';

  return (
    <div className="flex flex-col gap-1">
      <div className="inline-flex items-stretch overflow-hidden rounded-xl border border-white/15 bg-white/5">
        <button
          type="button"
          aria-label="Decrease quantity"
          disabled={disabled || value <= min}
          onClick={() => step(-1)}
          className={`${btn} shrink-0 text-white/80 transition hover:bg-white/10 disabled:opacity-30`}
        >
          −
        </button>
        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          aria-label={label}
          aria-invalid={Boolean(error) || undefined}
          disabled={disabled}
          value={shown}
          onFocus={(e) => {
            setDraft(String(value));
            e.target.select();
          }}
          onChange={(e) => {
            setError(null);
            setDraft(e.target.value.replace(/[^0-9]/g, ''));
          }}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commit(draft);
              inputRef.current?.blur();
            }
          }}
          className={`${field} ${pad} border-x border-white/15 bg-transparent text-center font-semibold text-white outline-none focus:bg-white/10`}
        />
        <button
          type="button"
          aria-label="Increase quantity"
          disabled={disabled || (max !== undefined && value >= max)}
          onClick={() => step(1)}
          className={`${btn} shrink-0 text-white/80 transition hover:bg-white/10 disabled:opacity-30`}
        >
          +
        </button>
      </div>
      {(error || hint) && (
        <p role="status" className="text-xs text-brand-neon-yellow">
          {error ?? hint}
        </p>
      )}
    </div>
  );
}
