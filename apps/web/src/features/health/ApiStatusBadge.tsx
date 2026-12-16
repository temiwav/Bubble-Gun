import { useApiHealth } from './use-api-health';

export function ApiStatusBadge() {
  const { data, isPending, isError } = useApiHealth();

  const state = isPending ? 'checking' : isError ? 'offline' : data.status;
  const styles: Record<string, string> = {
    checking: 'bg-white/10 text-white/70',
    ok: 'bg-brand-aqua-400/15 text-brand-aqua-300 ring-1 ring-brand-aqua-400/40',
    degraded: 'bg-brand-neon-yellow/15 text-brand-neon-yellow',
    offline: 'bg-brand-neon-pink/15 text-brand-neon-pink',
  };
  const label: Record<string, string> = {
    checking: 'Checking API…',
    ok: 'API online',
    degraded: 'API degraded',
    offline: 'API offline',
  };

  return (
    <span
      role="status"
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium ${styles[state]}`}
    >
      <span className="h-2 w-2 rounded-full bg-current" aria-hidden />
      {label[state]}
    </span>
  );
}
