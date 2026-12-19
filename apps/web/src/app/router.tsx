import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate, Outlet, useLocation } from 'react-router-dom';
import { Layout } from '@/components/Layout';
import { HomePage } from '@/pages/HomePage';
import { ProductsPage } from '@/pages/ProductsPage';
import { ProductPage } from '@/pages/ProductPage';
import { CartPage } from '@/pages/CartPage';
import { CheckoutPage } from '@/pages/CheckoutPage';
import { PaymentResultPage } from '@/pages/PaymentResultPage';
import { PaymentSimulatorPage } from '@/pages/PaymentSimulatorPage';
import { OrderDetailPage } from '@/pages/OrderDetailPage';
import { TrackOrderPage } from '@/pages/TrackOrderPage';
const AdminOrdersPage = lazy(() =>
  import('@/pages/admin/AdminOrdersPage').then((m) => ({ default: m.AdminOrdersPage })),
);
const AdminOrderDetailPage = lazy(() =>
  import('@/pages/admin/AdminOrderDetailPage').then((m) => ({ default: m.AdminOrderDetailPage })),
);
import { WishlistPage } from '@/pages/WishlistPage';
import { LoginPage } from '@/pages/LoginPage';
import { RegisterPage } from '@/pages/RegisterPage';
import { ForgotPasswordPage } from '@/pages/ForgotPasswordPage';
import { ResetPasswordPage } from '@/pages/ResetPasswordPage';
import { VerifyEmailPage } from '@/pages/VerifyEmailPage';
import { AccountPage } from '@/pages/AccountPage';
import { OrdersPage } from '@/pages/OrdersPage';
const AdminProductsPage = lazy(() =>
  import('@/pages/admin/AdminProductsPage').then((m) => ({ default: m.AdminProductsPage })),
);
const AdminProductEditPage = lazy(() =>
  import('@/pages/admin/AdminProductEditPage').then((m) => ({ default: m.AdminProductEditPage })),
);
const AdminCategoriesPage = lazy(() =>
  import('@/pages/admin/AdminCategoriesPage').then((m) => ({ default: m.AdminCategoriesPage })),
);
const AdminDashboardPage = lazy(() =>
  import('@/pages/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })),
);
const AdminInventoryPage = lazy(() =>
  import('@/pages/admin/AdminInventoryPage').then((m) => ({ default: m.AdminInventoryPage })),
);
const AdminCustomersPage = lazy(() =>
  import('@/pages/admin/AdminCustomersPage').then((m) => ({ default: m.AdminCustomersPage })),
);
const AdminCustomerDetailPage = lazy(() =>
  import('@/pages/admin/AdminCustomersPage').then((m) => ({ default: m.AdminCustomerDetailPage })),
);
const AdminPromotionsPage = lazy(() =>
  import('@/pages/admin/AdminPromotionsPage').then((m) => ({ default: m.AdminPromotionsPage })),
);
const AdminFinancePage = lazy(() =>
  import('@/pages/admin/AdminFinancePage').then((m) => ({ default: m.AdminFinancePage })),
);
const AdminRefundsPage = lazy(() =>
  import('@/pages/admin/AdminRefundsPage').then((m) => ({ default: m.AdminRefundsPage })),
);
const AdminReportsPage = lazy(() =>
  import('@/pages/admin/AdminReportsPage').then((m) => ({ default: m.AdminReportsPage })),
);
const AdminStaffPage = lazy(() =>
  import('@/pages/admin/AdminStaffPage').then((m) => ({ default: m.AdminStaffPage })),
);
const AdminAuditLogsPage = lazy(() =>
  import('@/pages/admin/AdminAuditLogsPage').then((m) => ({ default: m.AdminAuditLogsPage })),
);
const AdminSettingsPage = lazy(() =>
  import('@/pages/admin/AdminSettingsPage').then((m) => ({ default: m.AdminSettingsPage })),
);
const AdminDeliveryPage = lazy(() =>
  import('@/pages/admin/AdminSettingsPage').then((m) => ({ default: m.AdminDeliveryPage })),
);
const AdminIntegrationsPage = lazy(() =>
  import('@/pages/admin/AdminIntegrationsPage').then((m) => ({ default: m.AdminIntegrationsPage })),
);
import { AdminLayout } from '@/components/admin/AdminLayout';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { useMe } from '@/features/auth/use-auth';

function RequireAuth() {
  const { data: me, isLoading } = useMe();
  const location = useLocation();
  if (isLoading) return <p className="py-24 text-center text-white/60">Loading…</p>;
  if (!me) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  return <Outlet />;
}

function RequireStaff() {
  const { data: me, isLoading } = useMe();
  if (isLoading) return <p className="py-24 text-center text-white/60">Loading…</p>;
  return me && me.role !== 'CUSTOMER' ? <Outlet /> : <Navigate to="/" replace />;
}

export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/products', element: <ProductsPage /> },
      { path: '/products/:slug', element: <ProductPage /> },
      { path: '/cart', element: <CartPage /> },
      { path: '/checkout', element: <CheckoutPage /> },
      { path: '/payment/result', element: <PaymentResultPage /> },
      { path: '/payment/simulator', element: <PaymentSimulatorPage /> },
      { path: '/track-order', element: <TrackOrderPage /> },
      { path: '/wishlist', element: <WishlistPage /> },
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
      { path: '/verify-email', element: <VerifyEmailPage /> },
      {
        element: <RequireAuth />,
        children: [
          { path: '/account', element: <AccountPage /> },
          { path: '/orders', element: <OrdersPage /> },
          { path: '/orders/:orderNumber', element: <OrderDetailPage /> },
        ],
      },
      {
        element: <RequireStaff />,
        children: [
          {
            element: (
              <Suspense fallback={<p className="py-24 text-center text-white/60">Loading…</p>}>
                <AdminLayout />
              </Suspense>
            ),
            children: [
              { path: '/admin', element: <AdminDashboardPage /> },
              { path: '/admin/products', element: <AdminProductsPage /> },
              { path: '/admin/products/:id', element: <AdminProductEditPage /> },
              { path: '/admin/categories', element: <AdminCategoriesPage /> },
              { path: '/admin/orders', element: <AdminOrdersPage /> },
              { path: '/admin/orders/:id', element: <AdminOrderDetailPage /> },
              { path: '/admin/inventory', element: <AdminInventoryPage /> },
              { path: '/admin/customers', element: <AdminCustomersPage /> },
              { path: '/admin/customers/:id', element: <AdminCustomerDetailPage /> },
              { path: '/admin/promotions', element: <AdminPromotionsPage /> },
              { path: '/admin/finance', element: <AdminFinancePage /> },
              { path: '/admin/refunds', element: <AdminRefundsPage /> },
              { path: '/admin/reports', element: <AdminReportsPage /> },
              { path: '/admin/staff', element: <AdminStaffPage /> },
              { path: '/admin/audit-logs', element: <AdminAuditLogsPage /> },
              { path: '/admin/settings', element: <AdminSettingsPage /> },
              { path: '/admin/settings/delivery', element: <AdminDeliveryPage /> },
              { path: '/admin/integrations', element: <Navigate to="/admin/integrations/supabase" replace /> },
              { path: '/admin/integrations/:provider', element: <AdminIntegrationsPage /> },
            ],
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
