'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cx } from '@/lib/format';
import type { OrderList } from '@/lib/types';
import { Icon } from './icons';
import type { IconName } from './icons';
import { Spinner } from './ui';

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  match: (path: string) => boolean;
}

const NAV: NavItem[] = [
  { href: '/', label: 'Dashboard', icon: 'dashboard', match: (p) => p === '/' },
  { href: '/orders', label: 'Orders', icon: 'orders', match: (p) => p.startsWith('/orders') },
  { href: '/products', label: 'Products', icon: 'products', match: (p) => p.startsWith('/products') },
  { href: '/categories', label: 'Categories', icon: 'categories', match: (p) => p.startsWith('/categories') },
  { href: '/retailers', label: 'Retailers', icon: 'retailers', match: (p) => p.startsWith('/retailers') },
  { href: '/settings', label: 'Settings', icon: 'settings', match: (p) => p.startsWith('/settings') },
];

function titleFor(pathname: string): string {
  if (pathname === '/') return 'Dashboard';
  if (pathname === '/orders') return 'Orders';
  if (pathname.startsWith('/orders/')) return 'Order detail';
  if (pathname === '/products') return 'Products';
  if (pathname === '/products/new') return 'New product';
  if (pathname.startsWith('/products/')) return 'Edit product';
  if (pathname === '/categories') return 'Categories';
  if (pathname === '/retailers') return 'Retailers';
  if (pathname.startsWith('/retailers/')) return 'Retailer detail';
  if (pathname === '/settings') return 'Settings';
  return 'dStore';
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, ready, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pendingCount, setPendingCount] = useState<number | null>(null);

  const loadBadge = useCallback(() => {
    api
      .get<OrderList>('/admin/orders', { take: 1 })
      .then((res) => {
        const c = res.counts ?? {};
        setPendingCount((c.PLACED ?? 0) + (c.ON_HOLD ?? 0));
      })
      .catch(() => {
        /* badge is best-effort */
      });
  }, []);

  useEffect(() => {
    if (ready && !user) router.replace('/login');
  }, [ready, user, router]);

  useEffect(() => {
    if (!user) return;
    loadBadge();
    const timer = window.setInterval(loadBadge, 30000);
    return () => window.clearInterval(timer);
  }, [user, pathname, loadBadge]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  if (!ready || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-slate-500">
        <Spinner className="h-6 w-6" />
        <span className="ml-2 text-sm">Loading workspace…</span>
      </div>
    );
  }

  const sidebar = (
    <div className="flex h-full flex-col bg-navy text-slate-200">
      <div className="flex h-16 items-center gap-2.5 px-5">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-sm font-bold text-white shadow-sm">
          d
        </span>
        <div className="leading-tight">
          <p className="text-[15px] font-bold tracking-tight text-white">dStore</p>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Wholesale admin</p>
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
              {item.href === '/orders' && pendingCount !== null && pendingCount > 0 && (
                <span className="num rounded-full bg-amber-400 px-1.5 py-0.5 text-[11px] font-bold leading-none text-navy">
                  {pendingCount}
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
    <div className="flex min-h-screen bg-canvas">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 lg:block">{sidebar}</aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-navy/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="absolute inset-y-0 left-0 w-64 shadow-pop">{sidebar}</aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-60">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6">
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
              href="/orders"
              className={cx(
                'relative inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40',
                pendingCount && pendingCount > 0
                  ? 'bg-warn-50 text-warn hover:bg-warn/15'
                  : 'text-slate-500 hover:bg-slate-100',
              )}
              title="Orders awaiting approval or on hold"
            >
              <Icon name="orders" className="h-4 w-4" />
              <span className="hidden sm:inline">Pending orders</span>
              <span className="num rounded-full bg-white px-1.5 py-0.5 text-[11px] font-bold leading-none ring-1 ring-current/20">
                {pendingCount ?? '–'}
              </span>
            </Link>

            <div className="hidden h-8 w-px bg-slate-200 sm:block" />

            <div className="hidden text-right leading-tight sm:block">
              <p className="max-w-[160px] truncate text-sm font-semibold text-ink">{user.name}</p>
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{user.role}</p>
            </div>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
              title="Sign out"
            >
              <Icon name="logout" className="h-4 w-4" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
