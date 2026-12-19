import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useMe } from '@/features/auth/use-auth';
import { usePageMeta } from '@/lib/use-page-meta';

const NAV = [
  { to: '/admin', label: 'Dashboard', end: true },
  { to: '/admin/orders', label: 'Orders' },
  { to: '/admin/products', label: 'Products' },
  { to: '/admin/categories', label: 'Categories' },
  { to: '/admin/inventory', label: 'Inventory' },
  { to: '/admin/customers', label: 'Customers' },
  { to: '/admin/promotions', label: 'Promotions' },
  { to: '/admin/finance', label: 'Finance' },
  { to: '/admin/refunds', label: 'Refunds' },
  { to: '/admin/reports', label: 'Reports' },
  { to: '/admin/settings/delivery', label: 'Delivery' },
  { to: '/admin/staff', label: 'Staff & roles' },
  { to: '/admin/audit-logs', label: 'Audit log' },
  { to: '/admin/settings', label: 'Settings' },
  { to: '/admin/integrations', label: 'Integrations' },
];

function Links({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="flex flex-col gap-1 px-3">
      {NAV.map((n) => (
        <NavLink
          key={n.to}
          to={n.to}
          end={n.end}
          onClick={onNavigate}
          className={({ isActive }) =>
            `rounded-lg px-3 py-2 text-sm transition ${
              isActive
                ? 'bg-brand-gradient font-semibold text-white'
                : 'text-white/70 hover:bg-white/10 hover:text-white'
            }`
          }
        >
          {n.label}
        </NavLink>
      ))}
    </nav>
  );
}

/** Shared admin shell: sidebar on desktop, collapsible top bar on mobile. */
export function AdminLayout() {
  usePageMeta('Admin', undefined, true);
  const [open, setOpen] = useState(false);
  const { data: me } = useMe();
  return (
    <div className="mx-auto flex w-full max-w-[1600px] items-start gap-0 px-0 py-0 lg:gap-6 lg:px-6 lg:py-8">
      <aside className="bg-night-900/60 sticky top-0 hidden h-screen w-56 shrink-0 border-r border-white/10 py-6 lg:block">
        <p className="px-6 pb-4 font-display text-xs font-bold uppercase tracking-widest text-brand-aqua-300">
          BubbleRush Admin
        </p>
        <Links />
      </aside>
      <div className="min-w-0 flex-1 px-4 py-6 lg:px-0">
        <div className="mb-4 flex items-center justify-between lg:hidden">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="rounded-lg border border-white/15 px-3 py-2 text-sm"
          >
            ☰ Menu
          </button>
          <span className="text-xs text-white/50">{me?.role}</span>
        </div>
        {open && (
          <div className="bg-night-800 mb-4 rounded-xl border border-white/10 py-2 lg:hidden">
            <Links onNavigate={() => setOpen(false)} />
          </div>
        )}
        <Outlet />
      </div>
    </div>
  );
}
