'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ProductCard } from '@/components/ProductCard';
import { Icon } from '@/components/icons';
import { useToast } from '@/components/Toast';
import { Button, EmptyState, ErrorState, Input, LoadingState, Notice } from '@/components/ui';
import { errorMessage, listCategories, listProducts } from '@/lib/api';
import { useDebounced } from '@/lib/hooks';
import { useSearchHistory } from '@/hooks/useSearchHistory';
import { useCart } from '@/store/CartContext';
import type { Category, Product } from '@/lib/types';

const PAGE_SIZE = 20;

export default function CatalogPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading products…" />}>
      <CatalogContent />
    </Suspense>
  );
}

function CatalogContent() {
  const router = useRouter();
  const params = useSearchParams();
  const paramKey = params.toString();
  const { toast } = useToast();
  const { syncProducts } = useCart();
  const searchHistory = useSearchHistory();

  const featured = params.get('featured') === '1' || params.get('featured') === 'true';
  const paramTitle = params.get('title');

  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState<string | undefined>(params.get('categoryId') ?? undefined);
  const [searchInput, setSearchInput] = useState(params.get('search') ?? '');
  const query = useDebounced(searchInput.trim(), 350);
  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [moreError, setMoreError] = useState<string | null>(null);
  const requestId = useRef(0);

  useEffect(() => {
    setCategoryId(params.get('categoryId') ?? undefined);
    setSearchInput(params.get('search') ?? '');
    // Only react to external navigation (e.g. from Home), not local chip clicks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramKey]);

  useEffect(() => {
    let cancelled = false;
    listCategories()
      .then((res) => {
        if (!cancelled) setCategories(res.items);
      })
      .catch(() => {
        // Chips are an optional shortcut; the product list still works without them.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Remember a search once the shopkeeper stops typing for a while.
  useEffect(() => {
    if (!query) return;
    const timer = window.setTimeout(() => searchHistory.remember(query), 2000);
    return () => window.clearTimeout(timer);
    // remember is stable; the history value itself must not re-trigger this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const fetchFirst = useCallback(
    async (mode: 'initial' | 'refresh') => {
      const id = ++requestId.current;
      if (mode === 'refresh') setRefreshing(true);
      else setLoading(true);
      setError(null);
      setMoreError(null);
      try {
        const res = await listProducts({
          search: query || undefined,
          categoryId,
          featured: featured || undefined,
          take: PAGE_SIZE,
          skip: 0,
        });
        if (id !== requestId.current) return;
        setProducts(res.items);
        setTotal(res.total);
        syncProducts(res.items).forEach((message) => toast(message, 'info'));
      } catch (err) {
        if (id !== requestId.current) return;
        setError(errorMessage(err));
        if (mode !== 'refresh') {
          setProducts([]);
          setTotal(0);
        }
      } finally {
        if (id === requestId.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [query, categoryId, featured, syncProducts, toast],
  );

  useEffect(() => {
    void fetchFirst('initial');
  }, [fetchFirst]);

  const handleRefresh = async () => {
    try {
      const res = await listCategories();
      setCategories(res.items);
    } catch {
      // Keep the old chips on refresh failure.
    }
    await fetchFirst('refresh');
  };

  const handleLoadMore = async () => {
    if (loadingMore || loading) return;
    setLoadingMore(true);
    setMoreError(null);
    const id = requestId.current;
    try {
      const res = await listProducts({
        search: query || undefined,
        categoryId,
        featured: featured || undefined,
        take: PAGE_SIZE,
        skip: products.length,
      });
      if (id !== requestId.current) return;
      setProducts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...res.items.filter((p) => !seen.has(p.id))];
      });
      setTotal(res.total);
      syncProducts(res.items).forEach((message) => toast(message, 'info'));
    } catch (err) {
      if (id === requestId.current) setMoreError(errorMessage(err));
    } finally {
      setLoadingMore(false);
    }
  };

  const selectCategory = (next: string | undefined) => {
    if (next === categoryId) return;
    setCategoryId(next);
    setProducts([]);
  };

  const clearSearch = () => {
    setSearchInput('');
  };

  const activeCategory = categories.find((c) => c.id === categoryId) ?? null;
  const heading = query
    ? 'Search results'
    : activeCategory
      ? activeCategory.name
      : paramTitle
        ? paramTitle
        : featured
          ? 'Featured products'
          : 'Catalog';

  const visible = products.filter((p) => p.isActive !== false);
  const hasMore = products.length < total;
  const canReset = !!query || !!categoryId;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold leading-7 text-ink">{heading}</h1>
          <p className="mt-0.5 text-xs text-muted">Browse what the office has in stock right now.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            void handleRefresh();
          }}
          disabled={refreshing}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-60"
        >
          <Icon name="refresh" className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      <div className="mt-4">
        <Input
          leftIcon="search"
          placeholder="Search products or brands"
          aria-label="Search products or brands"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          autoCapitalize="none"
          autoCorrect="off"
          right={
            searchInput.length > 0 ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={clearSearch}
                className="rounded p-1 text-slate-400 hover:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
              >
                <Icon name="closeCircle" className="h-5 w-5" />
              </button>
            ) : undefined
          }
        />
      </div>

      {searchInput.length === 0 && searchHistory.history.length > 0 && (
        <div className="mt-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-ink">Recent searches</p>
            <button
              type="button"
              onClick={searchHistory.clear}
              className="rounded px-1 py-0.5 text-xs font-bold text-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
            >
              Clear
            </button>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {searchHistory.history.map((term) => (
              <span
                key={term}
                className="inline-flex min-h-[32px] items-center rounded-full border border-slate-200 bg-white pl-3 pr-1 text-xs text-ink"
              >
                <button
                  type="button"
                  onClick={() => setSearchInput(term)}
                  aria-label={`Search ${term}`}
                  className="max-w-[160px] truncate rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                >
                  {term}
                </button>
                <button
                  type="button"
                  onClick={() => searchHistory.remove(term)}
                  aria-label={`Remove ${term} from recent searches`}
                  className="ml-1 rounded p-1 text-slate-400 transition hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                >
                  <Icon name="close" className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      {!featured && categories.length > 0 && (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-2">
          <CategoryChip label="All" active={!categoryId} onPress={() => selectCategory(undefined)} />
          {categories.map((cat) => (
            <CategoryChip
              key={cat.id}
              label={cat.name}
              count={cat.productCount}
              active={categoryId === cat.id}
              onPress={() => selectCategory(cat.id)}
            />
          ))}
        </div>
      )}

      <div className="mt-2">
        {featured && !query && !categoryId && (
          <p className="mb-3 text-xs text-muted">Hand-picked products from the office.</p>
        )}

        {loading ? (
          <LoadingState label="Loading products…" />
        ) : error ? (
          <ErrorState
            title="Couldn't load products"
            message={error}
            onRetry={() => {
              void fetchFirst('initial');
            }}
            compact
          />
        ) : visible.length === 0 ? (
          query ? (
            <EmptyState
              icon="search"
              title="No products found"
              message={`Nothing matches “${query}”${categoryId ? ' in this category' : ''}. Try a different word or category.`}
              actionLabel={canReset ? 'Clear filters' : undefined}
              onAction={
                canReset
                  ? () => {
                      setSearchInput('');
                      setCategoryId(undefined);
                      router.replace('/catalog');
                    }
                  : undefined
              }
            />
          ) : (
            <EmptyState
              icon="tag"
              title="No products here yet"
              message="The office has not added products to this category. Refresh to check again or browse all products."
              actionLabel={categoryId ? 'Show all products' : undefined}
              onAction={categoryId ? () => selectCategory(undefined) : undefined}
            />
          )
        ) : (
          <>
            <p className="mb-2 text-xs text-muted">
              {total} {total === 1 ? 'product' : 'products'}
              {query ? ` for “${query}”` : ''}
            </p>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {visible.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onPress={() => router.push(`/products/${product.id}`)}
                  onNotice={(message) => toast(message, 'info')}
                />
              ))}
            </div>

            {moreError && (
              <Notice
                tone="error"
                message={moreError}
                actionLabel="Try again"
                onAction={() => {
                  void handleLoadMore();
                }}
                className="mt-3"
              />
            )}

            {hasMore ? (
              <Button
                variant="secondary"
                size="md"
                fullWidth
                className="mt-4"
                loading={loadingMore}
                disabled={loadingMore}
                onClick={() => {
                  void handleLoadMore();
                }}
              >
                {loadingMore ? 'Loading…' : `Load more (${total - products.length} left)`}
              </Button>
            ) : visible.length > 5 ? (
              <p className="mt-4 text-center text-xs text-muted">You have reached the end.</p>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

function CategoryChip({
  label,
  count,
  active,
  onPress,
}: {
  label: string;
  count?: number;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onPress}
      aria-pressed={active}
      aria-label={count !== undefined ? `${label}, ${count} products` : label}
      className={`inline-flex min-h-[36px] shrink-0 items-center rounded-full border px-3 text-[13px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
        active
          ? 'border-navy bg-navy text-white'
          : 'border-slate-300 bg-white text-ink hover:border-slate-400'
      }`}
    >
      {label}
      {count !== undefined ? ` (${count})` : ''}
    </button>
  );
}
