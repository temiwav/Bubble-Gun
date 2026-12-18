import { useState } from 'react';
import { reportUrl } from '@/features/admin/use-management';
import { Card, inputCls } from '@/components/admin/ui';

const REPORTS = [
  { id: 'sales', label: 'Daily sales', desc: 'Orders and revenue per day' },
  { id: 'payments', label: 'Payments', desc: 'Every transaction with status and refunds' },
  {
    id: 'cod-collections',
    label: 'COD collections',
    desc: 'Delivery balance payments recorded by staff',
  },
  {
    id: 'outstanding-balances',
    label: 'Outstanding balances',
    desc: 'COD orders with money still owed',
  },
  { id: 'refunds', label: 'Refunds', desc: 'Refund requests, decisions and outcomes' },
  { id: 'best-sellers', label: 'Best sellers', desc: 'Top products by units sold' },
  { id: 'low-stock', label: 'Low stock', desc: 'Variants at or below their threshold' },
  { id: 'customer-growth', label: 'Customer growth', desc: 'New registrations per month' },
  { id: 'fulfilment', label: 'Fulfilment', desc: 'Orders by status + average delivery time' },
];

export function AdminReportsPage() {
  const [range, setRange] = useState('30d');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-3xl font-extrabold">Reports</h1>
      <div className="flex flex-wrap items-center gap-2">
        <select className={inputCls} value={range} onChange={(e) => setRange(e.target.value)}>
          <option value="today">Today</option>
          <option value="7d">Last 7 days</option>
          <option value="30d">Last 30 days</option>
          <option value="month">This month</option>
          <option value="custom">Custom…</option>
        </select>
        {range === 'custom' && (
          <>
            <input
              type="date"
              className={inputCls}
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
            <input
              type="date"
              className={inputCls}
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {REPORTS.map((r) => (
          <Card key={r.id} title={r.label}>
            <p className="mb-3 text-sm text-white/60">{r.desc}</p>
            <a
              className="text-sm text-brand-aqua-300 hover:underline"
              href={reportUrl(
                r.id,
                range,
                range === 'custom' ? from : undefined,
                range === 'custom' ? to : undefined,
              )}
              target="_blank"
              rel="noreferrer"
            >
              Download CSV →
            </a>
          </Card>
        ))}
      </div>
    </div>
  );
}
