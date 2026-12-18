import { useState } from 'react';
import { useAuditLogs } from '@/features/admin/use-management';
import { Card, Empty, Loading, Pagination, inputCls } from '@/components/admin/ui';

export function AdminAuditLogsPage() {
  const [page, setPage] = useState(1);
  const [entityType, setEntityType] = useState('');
  const [action, setAction] = useState('');
  const { data, isLoading } = useAuditLogs({
    page,
    entityType: entityType || undefined,
    action: action || undefined,
  });
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-3xl font-extrabold">Audit log</h1>
      <div className="flex flex-wrap gap-3">
        <input
          className={`${inputCls} w-52`}
          placeholder="Entity type (e.g. Order)"
          value={entityType}
          onChange={(e) => {
            setEntityType(e.target.value);
            setPage(1);
          }}
        />
        <input
          className={`${inputCls} w-52`}
          placeholder="Action contains…"
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            setPage(1);
          }}
        />
      </div>
      <Card>
        {isLoading || !data ? (
          <Loading />
        ) : data.items.length === 0 ? (
          <Empty text="No audit entries." />
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-white/50">
              <tr>
                <th className="py-2">When</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Entity</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((l) => (
                <tr key={l.id} className="border-t border-white/5 align-top">
                  <td className="py-2 text-xs text-white/50">
                    {new Date(l.createdAt).toLocaleString()}
                  </td>
                  <td className="text-xs">
                    {l.actor ? `${l.actor.email}` : 'system'}
                    {l.actor && <span className="text-white/40"> ({l.actor.role})</span>}
                  </td>
                  <td className="font-mono text-xs">{l.action}</td>
                  <td className="font-mono text-xs">
                    {l.entityType}
                    {l.entityId ? `/${l.entityId.slice(0, 16)}` : ''}
                  </td>
                  <td>
                    {l.metadata ? (
                      <button
                        type="button"
                        className="text-xs text-brand-aqua-300"
                        onClick={() => setExpanded(expanded === l.id ? null : l.id)}
                      >
                        {expanded === l.id ? 'Hide' : 'Show'}
                      </button>
                    ) : (
                      '—'
                    )}
                    {expanded === l.id && (
                      <pre className="bg-night-900 mt-1 max-w-96 overflow-auto rounded p-2 text-xs text-white/70">
                        {JSON.stringify(l.metadata, null, 2)}
                      </pre>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pagination page={data?.page ?? 1} totalPages={data?.totalPages ?? 1} onPage={setPage} />
      </Card>
    </div>
  );
}
