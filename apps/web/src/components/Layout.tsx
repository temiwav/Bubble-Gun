import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { BRAND } from '@bubblerush/shared';
import { Bubbles } from '@/components/Bubbles';
import { Logo } from '@/components/Logo';
import { ApiStatusBadge } from '@/features/health/ApiStatusBadge';
import { useCart } from '@/features/cart/use-cart';
import { useWishlist } from '@/features/wishlist/use-wishlist';
import { useLogout, useMe } from '@/features/auth/use-auth';
import { usePublicSettings } from '@/features/settings/use-public-settings';

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
    isActive ? 'bg-white/15 text-white' : 'text-white/70 hover:bg-white/10 hover:text-white'
  }`;

export function Layout() {
  const { data: me } = useMe();
  const { data: cart } = useCart();
  const { data: wishlist } = useWishlist();
  const { data: settings } = usePublicSettings();
  const logout = useLogout();
  const navigate = useNavigate();

  return (
    <div className="relative isolate flex min-h-screen flex-col">
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_left,rgba(26,92,245,0.35),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(124,51,245,0.35),transparent_55%)]" />
      <Bubbles />

      <header className="sticky top-0 z-40 border-b border-white/10 bg-brand-ink/80 backdrop-blur">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <Link to="/" aria-label="BubbleRush home">
            <Logo />
          </Link>
          <nav
            aria-label="Main"
            className="order-3 flex w-full items-center gap-1 overflow-x-auto sm:order-none sm:w-auto sm:flex-1"
          >
            <NavLink to="/" end className={navLinkClass}>
              Home
            </NavLink>
            <NavLink to="/products" className={navLinkClass}>
              All products
            </NavLink>
            <NavLink to="/wishlist" className={navLinkClass}>
              Wishlist{wishlist && wishlist.length > 0 ? ` (${wishlist.length})` : ''}
            </NavLink>
            <NavLink to="/cart" className={navLinkClass}>
              Cart{cart && cart.itemCount > 0 ? ` (${cart.itemCount})` : ''}
            </NavLink>
            {(me?.role === 'ADMIN' || me?.role === 'STAFF') && (
              <NavLink to="/admin/products" className={navLinkClass}>
                Admin
              </NavLink>
            )}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <ApiStatusBadge />
            {me ? (
              <>
                <NavLink to="/account" className={navLinkClass}>
                  {me.firstName}
                </NavLink>
                <button
                  type="button"
                  onClick={() => logout.mutate(undefined, { onSuccess: () => navigate('/') })}
                  className="rounded-full border border-white/20 px-3 py-1.5 text-sm text-white/80 hover:bg-white/10"
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <NavLink to="/login" className={navLinkClass}>
                  Sign in
                </NavLink>
                <Link
                  to="/register"
                  className="rounded-full bg-brand-gradient px-4 py-1.5 text-sm font-semibold text-white shadow-glow-purple hover:opacity-90"
                >
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <Outlet />
      </main>

      <footer className="border-t border-white/10 py-8 text-center text-sm text-white/50">
        <p>
          {settings?.storeName ?? BRAND.name} — {settings?.tagline ?? BRAND.tagline}
        </p>
        <p className="mt-1">
          {settings?.storeDescription ?? 'Wholesale bubble guns, machines & party packs.'}
        </p>
        {(settings?.supportEmail || settings?.supportPhone || settings?.whatsappNumber) && (
          <p className="mt-1">
            {settings.supportEmail && (
              <a href={`mailto:${settings.supportEmail}`} className="hover:text-white">
                {settings.supportEmail}
              </a>
            )}
            {settings.supportPhone && ` · ${settings.supportPhone}`}
            {settings.whatsappNumber && ` · WhatsApp ${settings.whatsappNumber}`}
          </p>
        )}
        {settings?.supportHours && <p className="mt-1">{settings.supportHours}</p>}
        {(settings?.instagramUrl ||
          settings?.facebookUrl ||
          settings?.tiktokUrl ||
          settings?.xUrl ||
          settings?.youtubeUrl) && (
          <p className="mt-2 flex justify-center gap-3">
            {settings.instagramUrl && (
              <a href={settings.instagramUrl} target="_blank" rel="noreferrer" className="hover:text-white">Instagram</a>
            )}
            {settings.facebookUrl && (
              <a href={settings.facebookUrl} target="_blank" rel="noreferrer" className="hover:text-white">Facebook</a>
            )}
            {settings.tiktokUrl && (
              <a href={settings.tiktokUrl} target="_blank" rel="noreferrer" className="hover:text-white">TikTok</a>
            )}
            {settings.xUrl && (
              <a href={settings.xUrl} target="_blank" rel="noreferrer" className="hover:text-white">X</a>
            )}
            {settings.youtubeUrl && (
              <a href={settings.youtubeUrl} target="_blank" rel="noreferrer" className="hover:text-white">YouTube</a>
            )}
          </p>
        )}
        {settings?.maintenanceMode && (
          <p className="mt-3 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
            The store is temporarily in maintenance mode.
          </p>
        )}
      </footer>
    </div>
  );
}
