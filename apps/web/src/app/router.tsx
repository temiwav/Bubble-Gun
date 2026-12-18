import { createBrowserRouter, Navigate, Outlet } from 'react-router-dom';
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
import { AdminOrdersPage } from '@/pages/admin/AdminOrdersPage';
import { AdminOrderDetailPage } from '@/pages/admin/AdminOrderDetailPage';
import { WishlistPage } from '@/pages/WishlistPage';
import { LoginPage } from '@/pages/LoginPage';
import { RegisterPage } from '@/pages/RegisterPage';
import { AccountPage } from '@/pages/AccountPage';
import { OrdersPage } from '@/pages/OrdersPage';
import { AdminProductsPage } from '@/pages/admin/AdminProductsPage';
import { AdminProductEditPage } from '@/pages/admin/AdminProductEditPage';
import { AdminCategoriesPage } from '@/pages/admin/AdminCategoriesPage';
import { AdminDashboardPage } from '@/pages/admin/AdminDashboardPage';
import { AdminInventoryPage } from '@/pages/admin/AdminInventoryPage';
import { AdminCustomersPage, AdminCustomerDetailPage } from '@/pages/admin/AdminCustomersPage';
import { AdminPromotionsPage } from '@/pages/admin/AdminPromotionsPage';
import { AdminFinancePage } from '@/pages/admin/AdminFinancePage';
import { AdminRefundsPage } from '@/pages/admin/AdminRefundsPage';
import { AdminReportsPage } from '@/pages/admin/AdminReportsPage';
import { AdminStaffPage } from '@/pages/admin/AdminStaffPage';
import { AdminAuditLogsPage } from '@/pages/admin/AdminAuditLogsPage';
import { AdminSettingsPage, AdminDeliveryPage } from '@/pages/admin/AdminSettingsPage';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { useMe } from '@/features/auth/use-auth';

function RequireAuth() {
  const { data: me, isLoading } = useMe();
  if (isLoading) return <p className="py-24 text-center text-white/60">Loading…</p>;
  return me ? <Outlet /> : <Navigate to="/login" replace />;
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
            element: <AdminLayout />,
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
            ],
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
