'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ProductCard } from '@/components/ProductCard';
import { ProductImage } from '@/components/ProductImage';
import { Icon } from '@/components/icons';
import type { IconName } from '@/components/icons';
import { Button, EmptyState, ErrorState, LoadingState, Notice, SectionHeader } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { getKhata, listCategories, listProducts } from '@/lib/api';
import { formatDate, formatNpr } from '@/lib/format';
import { stockInfo } from '@/lib/cart';
import { useAuth } from '@/lib/auth';
import { useCart } from '@/store/CartContext';
import { useRecent } from '@/store/RecentContext';
import { useSettings } from '@/store/SettingsContext';
import type { Category, KhataStatement, Product } from '@/lib/types';

const CATEGORY_ICONS: IconName[] = ['tag', 'box', 'cart', 'cube', 'storefront', 'card', 'book', 'receipt'];

export default function HomePage() {
  const router = useRouter();
  const { retailer } = useAuth();
  const { settings } = useSettings();
  const cart = useCart();
  const recent = useRecent();
  const { toast } = useToast();

  const [categories, setCategories] = useState<Category[]>([]);
  const [featured, setFeatured] = useState<Product[]>([]);
  const [khata, setKhata] = useState<KhataStatement | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [search, setSearch] = useState('');

  const load = useCallback(async (mode: 'initial' | 'refresh') => {
    if (mode === 'initial') setLoading(true);
    else setRefreshing(true);
    try {
      const [cats, prods, khataRes] = await Promise.all([
        listCategories(),
        listProducts({ featured: true, take: 8 }),
        getKhata({ take: 1 }).catch(() => null),
      ]);
      setCategories(cats.items);
      setFeatured(prods.items);
      setKhata(khataRes);
      cart.syncProducts(prods.items);
      setError(null);
      setLoadedOnce(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
    // Cart helpers are stable; this runs on mount and on explicit refresh only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void load('initial');
  }, [load]);

  const openCatalog = (query: Record<string, string> = {}) => {
    const qs = new URLSearchParams(query).toString();
    router.push(qs ? `/catalog?${qs}` : '/catalog');
  };

  if (loading && !loadedOnce) {
    return <LoadingState label="Loading your store…" />;
  }

  if (error && !loadedOnce) {
    return <ErrorState title="Couldn't load the store" message={error} onRetry={() => load('initial')} />;
  }

  const lowStock = featured.filter((p) => stockInfo(p).level === 'low');
  const available = khata
    ? khata.availableCredit
    : retailer
      ? Math.max(0, retailer.creditLimit - retailer.outstanding)
      : 0;
  const balance = khata ? khata.balance : (retailer?.outstanding ?? 0);
  const shopName = retailer?.shopName ?? 'your shop';
  const catalogEmpty = categories.length === 0 && featured.length === 0;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-[0.06em] text-brand">Retailer store</p>
          <h1 className="truncate text-[22px] font-bold leading-7 text-ink">{shopName}</h1>
          <p className="truncate text-xs text-muted">{formatDate(new Date())}</p>
        </div>
        <Link
          href="/khata"
          aria-label="Open khata"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-navy-50 px-3 text-navy transition hover:bg-navy-50/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
        >
          <Icon name="book" className="h-4 w-4" />
          <span className="leading-tight">
            <span className="block text-[10px] font-medium">Khata due</span>
            <span className="num block text-[13px] font-bold">{formatNpr(Math.max(0, balance))}</span>
          </span>
        </Link>
        <button
          type="button"
          onClick={() => {
            void load('refresh');
          }}
          disabled={refreshing}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-60"
        >
          <Icon name="refresh" className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">{refreshing ? 'Refreshing…' : 'Refresh'}</span>
        </button>
      </div>

      {error && (
        <Notice
          tone="error"
          message={error}
          actionLabel="Retry"
          onAction={() => {
            void load('refresh');
          }}
          onDismiss={() => setError(null)}
          className="mt-4"
        />
      )}

      {settings.storeNotice.trim() && (
        <Notice
          tone="warn"
          icon="megaphone"
          title="Notice from the office"
          message={settings.storeNotice.trim()}
          className="mt-4"
        />
      )}

      <form
        className="mt-4 flex min-h-[48px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 shadow-sm transition focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/25"
        onSubmit={(e) => {
          e.preventDefault();
          openCatalog(search.trim() ? { search: search.trim() } : {});
        }}
      >
        <Icon name="search" className="h-5 w-5 shrink-0 text-muted" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search products, brands…"
          aria-label="Search products"
          className="min-w-0 flex-1 bg-transparent py-2.5 text-sm text-ink placeholder:text-slate-400 focus:outline-none"
        />
        <button
          type="submit"
          className="rounded p-1 text-muted hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
          aria-label="Search"
        >
          <Icon name="chevronRight" className="h-[18px] w-[18px]" />
        </button>
      </form>

      <Link
        href="/khata"
        aria-label="Khata credit summary"
        className="mt-4 block rounded-xl border border-navy bg-navy p-4 text-white shadow-card transition hover:bg-navy-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-white/15">
            <Icon name="card" className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#C9D6EA]">Credit available</p>
            <p className="num mt-0.5 truncate text-[22px] font-bold leading-7">{formatNpr(Math.max(0, available))}</p>
          </div>
          <Icon name="chevronRight" className="h-[18px] w-[18px] text-[#B9C7DE]" />
        </div>
        <div className="mt-3 flex justify-between gap-3 border-t border-white/20 pt-2 text-xs font-medium text-[#C9D6EA]">
          <span>Limit {formatNpr(khata ? khata.creditLimit : (retailer?.creditLimit ?? 0))}</span>
          <span>
            {khata && khata.pendingCredit > 0
              ? `${formatNpr(khata.pendingCredit)} pending dispatch`
              : `Due ${formatNpr(Math.max(0, balance))}`}
          </span>
        </div>
      </Link>

      {catalogEmpty ? (
        <EmptyState
          icon="storefront"
          title="Catalogue is being stocked"
          message="Products will appear here as soon as the office publishes them. Refresh to check again."
          className="mt-6"
        />
      ) : (
        <div className="mt-6">
          {lowStock.length > 0 && (
            <Notice
              tone="warn"
              icon="hourglass"
              message={`Running low: ${lowStock
                .slice(0, 3)
                .map((p) => p.name)
                .join(', ')}${lowStock.length > 3 ? ' and more' : ''}. Order soon while stock lasts.`}
              className="mb-5"
            />
          )}

          {categories.length > 0 && (
            <section className="mb-5">
              <SectionHeader title="Shop by category" actionLabel="See all" onAction={() => openCatalog()} />
              <div className="-mx-1 flex gap-3 overflow-x-auto pb-2">
                {categories.map((cat, index) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => openCatalog({ categoryId: cat.id })}
                    aria-label={`${cat.name}, ${cat.productCount} products`}
                    className="card flex w-[118px] shrink-0 flex-col items-center px-2 py-3 text-center transition hover:border-slate-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                  >
                    <span className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand">
                      <Icon name={CATEGORY_ICONS[index % CATEGORY_ICONS.length]} className="h-[22px] w-[22px]" />
                    </span>
                    <span className="line-clamp-2 text-[13px] font-semibold leading-[18px] text-ink">{cat.name}</span>
                    <span className="mt-0.5 text-xs text-muted">{cat.productCount} items</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {recent.items.length > 0 && (
            <section className="mb-5">
              <SectionHeader title="Recently viewed" subtitle="Pick up where you left off" />
              <div className="-mx-1 flex gap-3 overflow-x-auto pb-2">
                {recent.items.map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => router.push(`/products/${product.id}`)}
                    aria-label={`View ${product.name}`}
                    className="card w-[120px] shrink-0 p-2 text-left transition hover:border-slate-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                  >
                    <ProductImage uri={product.imageUrl} size={56} />
                    <span className="mt-2 line-clamp-2 min-h-[34px] text-[13px] font-semibold leading-[17px] text-ink">
                      {product.name}
                    </span>
                    <span className="num mt-0.5 block truncate text-xs font-bold text-ink">
                      {formatNpr(product.price)}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {featured.length > 0 ? (
            <section>
              <SectionHeader title="Featured for your shop" subtitle="Popular picks from the office" />
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {featured.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onPress={() => router.push(`/products/${product.id}`)}
                    onNotice={(message) => toast(message, 'info')}
                  />
                ))}
              </div>
            </section>
          ) : (
            <EmptyState
              icon="tag"
              title="Browse the full catalogue"
              message="See every product the office has available right now."
              actionLabel="Open catalogue"
              onAction={() => openCatalog()}
            />
          )}

          {cart.lineCount > 0 && (
            <Button
              variant="secondary"
              size="md"
              fullWidth
              icon="cart"
              className="mt-4"
              onClick={() => router.push('/cart')}
            >
              View cart · {cart.lineCount} {cart.lineCount === 1 ? 'product' : 'products'}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
