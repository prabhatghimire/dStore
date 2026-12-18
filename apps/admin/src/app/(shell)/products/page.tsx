'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { Icon } from '@/components/icons';
import {
  ActivePill,
  Button,
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  StockBadge,
  TableSkeleton,
} from '@/components/ui';
import { api } from '@/lib/api';
import { cx, formatNPR, formatNumber } from '@/lib/format';
import { useDebounced, useResource } from '@/lib/hooks';
import type { CategoryList, Product, ProductList } from '@/lib/types';

const TAKE = 20;

function ProductsInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const lowStockOnly = searchParams.get('lowStock') === '1';

  const [searchInput, setSearchInput] = useState('');
  const search = useDebounced(searchInput.trim(), 300);
  const [categoryId, setCategoryId] = useState(searchParams.get('categoryId') ?? '');
  const [includeInactive, setIncludeInactive] = useState(false);
  const [skip, setSkip] = useState(0);

  useEffect(() => {
    setSkip(0);
  }, [search, categoryId, includeInactive]);

  const { data: categories } = useResource<CategoryList>(
    () => api.get<CategoryList>('/categories', { includeInactive: true }),
    [],
  );

  // The API has no low-stock filter, so the dashboard shortcut fetches a wide
  // slice and filters it client-side. Fine for the MVP catalogue size.
  const { data, loading, error, reload } = useResource<ProductList>(
    () =>
      api.get<ProductList>('/products', {
        search: search || undefined,
        categoryId: categoryId || undefined,
        includeInactive: includeInactive || undefined,
        take: lowStockOnly ? 100 : TAKE,
        skip: lowStockOnly ? 0 : skip,
      }),
    [search, categoryId, includeInactive, skip, lowStockOnly],
  );

  const items: Product[] = lowStockOnly
    ? (data?.items ?? []).filter((p) => p.stockQty <= p.lowStockThreshold)
    : (data?.items ?? []);

  return (
    <>
      <PageHeader
        title="Products"
        subtitle="Your wholesale catalogue, prices and stock levels"
        actions={
          <>
            <Link href="/categories" className="hidden sm:inline-flex">
              <Button variant="secondary" size="sm">
                Categories
              </Button>
            </Link>
            <Link href="/products/new">
              <Button size="sm">
                <Icon name="plus" className="h-4 w-4" />
                New product
              </Button>
            </Link>
          </>
        }
      />

      {lowStockOnly && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-warn-50 px-4 py-3 text-sm text-slate-700">
          <span>
            <span className="font-semibold text-warn">Low stock view.</span> Showing products at or below their
            alert level.
          </span>
          <Link href="/products" className="link text-sm">
            Show all products
          </Link>
        </div>
      )}

      <Card bodyClassName="">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-3 py-3 sm:px-4">
          <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
            <Icon
              name="search"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, SKU or brand"
              className="input pl-9"
              aria-label="Search products"
            />
          </div>

          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="input w-auto min-w-[170px]"
            aria-label="Filter by category"
          >
            <option value="">All categories</option>
            {categories?.items.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-600">
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={(e) => setIncludeInactive(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand/40"
            />
            Show inactive
          </label>

          {data && !lowStockOnly && (
            <span className="num ml-auto text-xs text-muted">
              {formatNumber(data.total)} product{data.total === 1 ? '' : 's'}
            </span>
          )}
        </div>

        {error && !data ? (
          <ErrorState message={error} onRetry={reload} />
        ) : loading && !data ? (
          <TableSkeleton rows={8} cols={6} />
        ) : items.length === 0 ? (
          <EmptyState
            icon="products"
            title={
              search || categoryId || lowStockOnly ? 'No products match these filters' : 'No products yet'
            }
            description={
              lowStockOnly
                ? 'Everything is above its low stock threshold right now.'
                : search || categoryId
                  ? 'Try a different search, category or include inactive products.'
                  : 'Add your first product to start taking retailer orders.'
            }
            action={
              search || categoryId ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSearchInput('');
                    setCategoryId('');
                  }}
                >
                  Clear filters
                </Button>
              ) : (
                <Link href="/products/new">
                  <Button size="sm">Add a product</Button>
                </Link>
              )
            }
          />
        ) : (
          <>
            <div className={cx('overflow-x-auto transition-opacity', loading && 'opacity-60')}>
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Category</th>
                    <th className="text-right">Price</th>
                    <th className="text-right">MOQ</th>
                    <th>Stock</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((p) => (
                    <tr key={p.id} className="cursor-pointer" onClick={() => router.push(`/products/${p.id}`)}>
                      <td>
                        <Link
                          href={`/products/${p.id}`}
                          className="link font-semibold"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {p.name}
                        </Link>
                        <span className="num block text-xs text-muted">
                          {p.sku}
                          {p.brand ? ` · ${p.brand}` : ''} · per {p.unit}
                        </span>
                      </td>
                      <td className="whitespace-nowrap text-sm text-slate-600">
                        {p.category?.name ?? '—'}
                      </td>
                      <td className="num whitespace-nowrap text-right font-semibold text-ink">
                        {formatNPR(p.price)}
                      </td>
                      <td className="num text-right text-slate-600">{formatNumber(p.moq)}</td>
                      <td>
                        <StockBadge stockQty={p.stockQty} threshold={p.lowStockThreshold} />
                      </td>
                      <td>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <ActivePill active={p.isActive} />
                          {p.isFeatured && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-600/20">
                              <Icon name="star" className="h-3 w-3" />
                              Featured
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!lowStockOnly && <Pagination total={data?.total ?? 0} take={TAKE} skip={skip} onChange={setSkip} />}
          </>
        )}
      </Card>
    </>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={8} cols={6} />}>
      <ProductsInner />
    </Suspense>
  );
}
