import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { formatNaira } from '@bubblerush/shared';
import { useCustomers, useCustomer } from '@/features/admin/use-management';
import { Card, Empty, Loading, Pagination, Stat, inputCls } from '@/components/admin/ui';
import { OrderStatusBadge } from '@/components/OrderDetail';

export function AdminCustomersPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const { data, isLoading } = useCustomers({ page, search: search || undefined });

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-3xl font-extrabold">Customers</h1>
      <input
        className={`${inputCls} w-72`}
        placeholder="Search name, email or phone"
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setPage(1);
        }}
      />
      <Card>
        {isLoading || !data ? (
          <Loading />
        ) : data.items.length === 0 ? (
          <Empty text="No customers found." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="text-left text-xs uppercase text-white/50">
                <tr>
                  <th className="px-3 py-2">Customer</th>
                  <th>Contact</th>
                  <th>Type</th>
                  <th>Orders</th>
                  <th>Spent</th>
                  <th>Outstanding</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((c) => (
                  <tr key={c.id} className="border-t border-white/5">
                    <td className="px-3 py-2">
                      <Link
                        to={`/admin/customers/${c.id}`}
                        className="font-medium text-brand-aqua-300 hover:underline"
                      >
                        {c.name || c.email}
                      </Link>
                      <p className="text-xs text-white/40">
                        Joined {new Date(c.registeredAt).toLocaleDateString()}
                      </p>
                    </td>
                    <td>
                      <p>{c.email}</p>
                      <p className="text-xs text-white/50">{c.phone ?? '—'}</p>
                    </td>
                    <td>{c.customerType}</td>
                    <td className="text-center">{c.orderCount}</td>
                    <td>{formatNaira(c.totalSpent)}</td>
                    <td>{formatNaira(c.outstandingBalance)}</td>
                    <td>
                      {c.isActive ? 'Active' : <span className="text-rose-300">Disabled</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={data?.page ?? 1} totalPages={data?.totalPages ?? 1} onPage={setPage} />
      </Card>
    </div>
  );
}

export function AdminCustomerDetailPage() {
  const { id } = useParams();
  const { data: c, isLoading } = useCustomer(id!);
  if (isLoading || !c) return <Loading text="Loading customer…" />;
  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-3xl font-extrabold">
        {c.firstName} {c.lastName}
      </h1>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Orders" value={c.stats.orderCount} />
        <Stat label="Total spent" value={formatNaira(c.stats.totalSpent)} />
        <Stat label="Outstanding" value={formatNaira(c.stats.outstandingBalance)} />
        <Stat label="Status" value={c.isActive ? 'Active' : 'Disabled'} />
      </div>
      <Card title="Contact & account">
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-white/50">Email</dt>
            <dd>{c.email}</dd>
          </div>
          <div>
            <dt className="text-white/50">Phone</dt>
            <dd>{c.phone ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-white/50">Type</dt>
            <dd>
              {c.customerType}
              {c.businessName ? ` · ${c.businessName}` : ''}
            </dd>
          </div>
          <div>
            <dt className="text-white/50">Registered</dt>
            <dd>{new Date(c.createdAt).toLocaleString()}</dd>
          </div>
          <div>
            <dt className="text-white/50">Email verified</dt>
            <dd>{c.emailVerifiedAt ? 'Yes' : 'No'}</dd>
          </div>
          <div>
            <dt className="text-white/50">Last login</dt>
            <dd>{c.lastLoginAt ? new Date(c.lastLoginAt).toLocaleString() : '—'}</dd>
          </div>
        </dl>
      </Card>
      <Card title="Order history">
        {c.orders.length === 0 ? (
          <Empty text="No orders yet." />
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-white/50">
              <tr>
                <th className="py-2">Order</th>
                <th>Placed</th>
                <th>Total</th>
                <th>Outstanding</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {c.orders.map(
                (o: {
                  orderNumber: string;
                  placedAt: string;
                  total: string;
                  amountDueOnDelivery: string;
                  status: string;
                }) => (
                  <tr key={o.orderNumber} className="border-t border-white/5">
                    <td className="py-2">
                      <Link
                        to={`/admin/orders/${o.orderNumber}`}
                        className="font-mono text-brand-aqua-300 hover:underline"
                      >
                        {o.orderNumber}
                      </Link>
                    </td>
                    <td>{new Date(o.placedAt).toLocaleDateString()}</td>
                    <td>{formatNaira(o.total)}</td>
                    <td>{formatNaira(o.amountDueOnDelivery)}</td>
                    <td>
                      <OrderStatusBadge status={o.status} />
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        )}
      </Card>
      <Card title="Addresses">
        {c.addresses.length === 0 ? (
          <Empty text="No saved addresses." />
        ) : (
          <ul className="text-sm">
            {c.addresses.map(
              (a: {
                id: string;
                recipientName: string;
                phone: string;
                line1: string;
                city: string;
                state: string;
                isDefault: boolean;
              }) => (
                <li key={a.id} className="border-t border-white/5 py-2 first:border-0">
                  {a.recipientName} — {a.line1}, {a.city}, {a.state}{' '}
                  {a.isDefault && <span className="text-brand-aqua-300">(default)</span>}
                </li>
              ),
            )}
          </ul>
        )}
      </Card>
    </div>
  );
}
