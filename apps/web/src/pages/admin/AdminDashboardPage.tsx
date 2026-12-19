import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatNaira } from '@bubblerush/shared';
import { useDashboard } from '@/features/admin/use-management';
import { Card, Empty, Loading, Stat, inputCls } from '@/components/admin/ui';
import { OrderStatusBadge } from '@/components/OrderDetail';

export function AdminDashboardPage() {
  const [range, setRange] = useState('30d');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const { data, isLoading } = useDashboard(
    range,
    range === 'custom' ? from : undefined,
    range === 'custom' ? to : undefined,
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-extrabold">Dashboard</h1>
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
      </div>

      {isLoading || !data ? (
        <Loading text="Loading dashboard…" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            <Stat label="Gross sales" value={formatNaira(data.totals.grossSales)} />
            <Stat label="Collected" value={formatNaira(data.totals.collectedPayments)} />
            <Stat label="COD outstanding" value={formatNaira(data.totals.outstandingCodBalances)} />
            <Stat label="Refunded" value={formatNaira(data.totals.refundedAmount)} />
            <Stat label="Orders" value={data.totals.totalOrders} />
            <Stat label="Customers" value={data.totals.totalCustomers} />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            <Stat label="Pending" value={data.ordersByStatus.pending} />
            <Stat label="Confirmed" value={data.ordersByStatus.confirmed} />
            <Stat label="Processing" value={data.ordersByStatus.processing} />
            <Stat label="Delivered" value={data.ordersByStatus.delivered} />
            <Stat label="Cancelled" value={data.ordersByStatus.cancelled} />
            <Stat label="Collected today" value={formatNaira(data.totals.collectedToday)} />
            <Stat label="Pending refunds" value={data.totals.pendingRefunds} />
            <Stat label="Low stock" value={data.totals.lowStockCount} />
            <Stat label="Out of stock" value={data.totals.outOfStockCount} />
          </div>

          <Card title="Sales trend">
            {data.salesTrend.length === 0 ? (
              <Empty text="No sales in this range." />
            ) : (
              <div className="flex h-40 items-end gap-1">
                {data.salesTrend.map((d) => {
                  const max = Math.max(...data.salesTrend.map((x) => Number(x.revenue)), 1);
                  const h = Math.max(4, Math.round((Number(d.revenue) / max) * 150));
                  return (
                    <div key={d.day} className="group flex h-full flex-1 items-end">
                      <div
                        className="w-full rounded-t bg-brand-gradient opacity-70 transition group-hover:opacity-100"
                        style={{ height: `${h}px` }}
                        title={`${new Date(d.day).toLocaleDateString()}: ${formatNaira(d.revenue)} (${d.orders} orders)`}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card
              title="Recent orders"
              action={
                <Link to="/admin/orders" className="text-sm text-brand-aqua-300">
                  View all →
                </Link>
              }
            >
              {data.recentOrders.length === 0 ? (
                <Empty text="No orders yet." />
              ) : (
                <ul className="divide-y divide-white/5 text-sm">
                  {data.recentOrders.map((o) => (
                    <li
                      key={o.orderNumber}
                      className="flex items-center justify-between gap-3 py-2"
                    >
                      <Link
                        to={`/admin/orders/${o.orderNumber}`}
                        className="font-mono text-brand-aqua-300 hover:underline"
                      >
                        {o.orderNumber}
                      </Link>
                      <span className="truncate text-white/60">{o.email}</span>
                      <span>{formatNaira(o.total)}</span>
                      <OrderStatusBadge status={o.status} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card title="Recent transactions">
              {data.recentPayments.length === 0 ? (
                <Empty text="No payments yet." />
              ) : (
                <ul className="divide-y divide-white/5 text-sm">
                  {data.recentPayments.map((p) => (
                    <li key={p.reference} className="flex items-center justify-between gap-3 py-2">
                      <span className="font-mono text-white/80">{p.reference}</span>
                      <span className="text-white/50">{p.provider}</span>
                      <span
                        className={
                          p.status === 'SUCCEEDED'
                            ? 'text-brand-aqua-300'
                            : p.status === 'FAILED'
                              ? 'text-rose-300'
                              : 'text-amber-300'
                        }
                      >
                        {p.status}
                      </span>
                      <span>{formatNaira(p.amount)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card title="Best sellers">
            {data.bestSellers.length === 0 ? (
              <Empty text="No sales in this range." />
            ) : (
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase text-white/50">
                  <tr>
                    <th className="py-2">Product</th>
                    <th>Units</th>
                    <th className="text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {data.bestSellers.map((b) => (
                    <tr key={b.productId} className="border-t border-white/5">
                      <td className="py-2">{b.productName}</td>
                      <td className="text-center">{b.quantity}</td>
                      <td className="text-right">{formatNaira(b.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
