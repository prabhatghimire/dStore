'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { listNotifications } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useCart } from '@/store/CartContext';
import { cx } from '@/lib/format';
import { AccountStatus } from './AccountStatus';
import { Icon } from './icons';
import type { IconName } from './icons';
import { Button, Spinner } from './ui';

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  match: (path: string) => boolean;
}

const NAV: NavItem[] = [
  { href: '/', label: 'Home', icon: 'storefront', match: (p) => p === '/' },
  { href: '/catalog', label: 'Catalog', icon: 'products', match: (p) => p.startsWith('/catalog') },
  { href: '/quick-order', label: 'Quick order', icon: 'keypad', match: (p) => p.startsWith('/quick-order') },
  { href: '/cart', label: 'Cart', icon: 'cart', match: (p) => p.startsWith('/cart') },
  { href: '/orders', label: 'Orders', icon: 'receipt', match: (p) => p.startsWith('/orders') },
  { href: '/khata', label: 'Khata', icon: 'book', match: (p) => p.startsWith('/khata') },
  { href: '/account', label: 'Account', icon: 'person', match: (p) => p.startsWith('/account') },
];

function titleFor(pathname: string): string {
  if (pathname === '/') return 'Home';
  if (pathname === '/catalog') return 'Catalog';
  if (pathname.startsWith('/quick-order')) return 'Quick order';
  if (pathname.startsWith('/products/')) return 'Product';
  if (pathname === '/cart') return 'Cart';
  if (pathname === '/checkout') return 'Checkout';
  if (pathname === '/orders') return 'Orders';
  if (/^\/orders\/[^/]+\/placed$/.test(pathname)) return 'Order placed';
  if (pathname.startsWith('/orders/')) return 'Order detail';
  if (pathname === '/khata') return 'Khata';
  if (pathname === '/account') return 'Account';
  if (pathname.startsWith('/notifications')) return 'Notifications';
  return 'dStore';
}

function BootSplash() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-navy px-6 text-center">
      <div className="flex h-[68px] w-[68px] items-center justify-center rounded-[20px] bg-white">
        <span className="text-[40px] font-extrabold leading-none text-navy">d</span>
      </div>
      <p className="mt-3 text-[28px] font-extrabold leading-[34px] text-white">dStore</p>
      <p className="mt-0.5 text-[13px] font-semibold text-[#C9D6EA]">Retailer ordering</p>
      <Spinner className="mt-10 h-6 w-6 text-white/80" />
      <p className="mt-3 text-xs text-[#B9C8E0]">Checking your session…</p>
    </div>
  );
}

function OfflineGate() {
  const { error, retryBootstrap, signOut } = useAuth();
  const [retrying, setRetrying] = useState(false);

  const handleRetry = async () => {
    if (retrying) return;
    setRetrying(true);
    try {
      await retryBootstrap();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-6 py-10">
      <div className="w-full max-w-md text-center">
        <div className="mx-auto flex h-[84px] w-[84px] items-center justify-center rounded-full bg-navy-50 text-navy">
          <Icon name="cloudOffline" className="h-9 w-9" />
        </div>
        <h1 className="mt-6 text-[22px] font-bold leading-7 text-ink">Can&apos;t reach dStore</h1>
        <p className="mt-2 text-sm leading-5 text-muted">
          Check your internet connection and try again. Your cart is saved on this device and will be here when you are
          back online.
        </p>
        {error && (
          <p className="mt-4 rounded-xl bg-danger-50 px-3 py-2.5 text-xs leading-4 text-danger">{error}</p>
        )}
        <Button
          size="md"
          fullWidth
          icon="refresh"
          className="mt-8"
          loading={retrying}
          disabled={retrying}
          onClick={() => {
            void handleRetry();
          }}
        >
          {retrying ? 'Trying again…' : 'Try again'}
        </Button>
        <Button variant="ghost" size="md" fullWidth className="mt-2" disabled={retrying} onClick={() => signOut()}>
          Sign in with another number
        </Button>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { status, user, retailer, profile, signOut } = useAuth();
  const { lineCount } = useCart();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  const isAuthPath = pathname.startsWith('/login');

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (status === 'signedOut' && !isAuthPath) router.replace('/login');
    if (status === 'signedIn' && isAuthPath) router.replace('/');
  }, [status, isAuthPath, router]);

  // Refresh the notification badge on every route change.
  useEffect(() => {
    if (status !== 'signedIn') {
      setUnread(0);
      return;
    }
    listNotifications({ take: 1 })
      .then((res) => setUnread(res.unread))
      .catch(() => undefined);
  }, [status, pathname]);

  if (status === 'bootstrapping') return <BootSplash />;
  if (status === 'offline') return <OfflineGate />;
  if (status === 'pending' || status === 'suspended') return <AccountStatus />;

  if (status === 'signedOut') {
    if (!isAuthPath) return <BootSplash />;
    return (
      <div className="min-h-screen bg-canvas">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex h-16 w-full max-w-6xl items-center px-4 sm:px-6">
            <Link href="/login" className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-sm font-bold text-white shadow-sm">
                d
              </span>
              <span className="text-[15px] font-bold tracking-tight text-navy">dStore</span>
              <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-brand">
                Retailer app
              </span>
            </Link>
          </div>
        </header>
        <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">{children}</main>
      </div>
    );
  }

  const cartBadge = lineCount > 99 ? '99+' : String(lineCount);
  const shopName = profile?.shopName ?? retailer?.shopName ?? user?.name ?? 'your shop';
  const ownerName = user?.name ?? profile?.ownerName ?? retailer?.ownerName ?? '';
  const area = retailer?.area ?? profile?.area ?? '';

  const sidebar = (
    <div className="flex h-full flex-col bg-navy text-slate-200">
      <div className="flex h-16 items-center gap-2.5 px-5">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-sm font-bold text-white shadow-sm">
          d
        </span>
        <div className="leading-tight">
          <p className="text-[15px] font-bold tracking-tight text-white">dStore</p>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Retailer app</p>
        </div>
      </div>
      <nav className="flex-1 space-y-0.5 px-3 py-3" aria-label="Main navigation">
        {NAV.map((item) => {
          const active = item.match(pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cx(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white/50',
                active ? 'bg-white/12 text-white shadow-sm' : 'text-slate-300 hover:bg-white/8 hover:text-white',
              )}
            >
              <Icon name={item.icon} className="h-[18px] w-[18px]" />
              <span className="flex-1">{item.label}</span>
              {item.href === '/cart' && lineCount > 0 && (
                <span className="num rounded-full bg-brand px-1.5 py-0.5 text-[11px] font-bold leading-none text-white">
                  {cartBadge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-white/10 px-5 py-4 text-[11px] leading-relaxed text-slate-400">
        Phase 1 MVP
        <br />
        Catalog · Orders · Khata
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-canvas print:block print:min-h-0 print:bg-white">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 lg:block print:hidden">{sidebar}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden print:hidden">
          <div className="absolute inset-0 bg-navy/50" onClick={() => setMobileOpen(false)} aria-hidden="true" />
          <aside className="absolute inset-y-0 left-0 w-64 shadow-pop">{sidebar}</aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-60 print:pl-0">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6 print:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 lg:hidden"
            aria-label="Open navigation"
          >
            <Icon name={mobileOpen ? 'close' : 'menu'} className="h-5 w-5" />
          </button>
          <h1 className="truncate text-[15px] font-semibold text-ink">{titleFor(pathname)}</h1>

          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <Link
              href="/notifications"
              className="relative inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-500 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
              title="Notifications"
              aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
            >
              <Icon name="bell" className="h-4 w-4" />
              <span className="hidden sm:inline">Notifications</span>
              {unread > 0 && (
                <span className="num rounded-full bg-warn px-1.5 py-0.5 text-[11px] font-bold leading-none text-white">
                  {unread > 99 ? '99+' : unread}
                </span>
              )}
            </Link>

            <Link
              href="/cart"
              className="relative inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-500 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
              title="Cart"
            >
              <Icon name="cart" className="h-4 w-4" />
              <span className="hidden sm:inline">Cart</span>
              {lineCount > 0 && (
                <span className="num rounded-full bg-brand px-1.5 py-0.5 text-[11px] font-bold leading-none text-white">
                  {cartBadge}
                </span>
              )}
            </Link>

            <div className="hidden h-8 w-px bg-slate-200 sm:block" />

            <div className="hidden text-right leading-tight sm:block">
              <p className="max-w-[180px] truncate text-sm font-semibold text-ink">{shopName}</p>
              <p className="max-w-[180px] truncate text-[11px] font-medium uppercase tracking-wide text-muted">
                {[ownerName, area].filter(Boolean).join(' · ')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => signOut()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
              title="Sign out"
            >
              <Icon name="logout" className="h-4 w-4" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8 print:max-w-none print:px-0 print:py-0">{children}</main>
      </div>
    </div>
  );
}
