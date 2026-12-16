import { createBrowserRouter, Navigate, Outlet } from 'react-router-dom';
import { Layout } from '@/components/Layout';
import { HomePage } from '@/pages/HomePage';
import { ProductsPage } from '@/pages/ProductsPage';
import { ProductPage } from '@/pages/ProductPage';
import { CartPage } from '@/pages/CartPage';
import { WishlistPage } from '@/pages/WishlistPage';
import { LoginPage } from '@/pages/LoginPage';
import { RegisterPage } from '@/pages/RegisterPage';
import { AccountPage } from '@/pages/AccountPage';
import { OrdersPage } from '@/pages/OrdersPage';
import { AdminProductsPage } from '@/pages/admin/AdminProductsPage';
import { AdminProductEditPage } from '@/pages/admin/AdminProductEditPage';
import { AdminCategoriesPage } from '@/pages/admin/AdminCategoriesPage';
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
  return me && (me.role === 'ADMIN' || me.role === 'STAFF') ? (
    <Outlet />
  ) : (
    <Navigate to="/" replace />
  );
}

export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/products', element: <ProductsPage /> },
      { path: '/products/:slug', element: <ProductPage /> },
      { path: '/cart', element: <CartPage /> },
      { path: '/wishlist', element: <WishlistPage /> },
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
      {
        element: <RequireAuth />,
        children: [
          { path: '/account', element: <AccountPage /> },
          { path: '/orders', element: <OrdersPage /> },
        ],
      },
      {
        element: <RequireStaff />,
        children: [
          { path: '/admin/products', element: <AdminProductsPage /> },
          { path: '/admin/products/:id', element: <AdminProductEditPage /> },
          { path: '/admin/categories', element: <AdminCategoriesPage /> },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
