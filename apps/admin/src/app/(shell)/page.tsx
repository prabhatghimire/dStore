'use client';

import Link from 'next/link';
import { KpiCard, KpiSkeleton } from '@/components/KpiCard';
import {
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  PaymentBadge,
  Skeleton,
  StatusBadge,
  TableSkeleton,
} from '@/components/ui';
import { api } from '@/lib/api';
import { formatDateTime, formatNPR, formatNumber } from '@/lib/format';
import { useResource } from '@/lib/hooks';
import type { Dashboard } from '@/lib/types';

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export default function DashboardPage() {
  const { data, loading, error, reload } = useResource<Dashboard>(
    () => api.get<Dashboard>('/admin/dashboard'),
    [],
  );

  if (error && !data) {
    return (
      <>
        <PageHeader title="Dashboard" subtitle="Today at a glance" />
        <div className="card">
          <ErrorState message={error} onRetry={reload} />
        </div>
      </>
    );
  }

  const k = data?.kpis;

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="What needs your attention today"
        actions={
          <button
            type="button"
            onClick={reload}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[13px] font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
          >
            Refresh
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {loading || !k ? (
          Array.from({ length: 8 }).map((_, i) => <KpiSkeleton key={i} />)
        ) : (
          <>
            <KpiCard
              label="Orders today"
              value={formatNumber(k.ordersToday)}
              hint="New orders placed today"
              href="/orders"
              icon="orders"
              tone="brand"
            />
            <KpiCard
              label="Pending orders"
              value={formatNumber(k.pendingOrders)}
              hint="Placed or on hold"
              href="/orders?status=PLACED"
              icon="alert"
              tone={k.pendingOrders > 0 ? 'warn' : 'default'}
            />
            <KpiCard
              label="Active retailers"
              value={formatNumber(k.activeRetailers)}
              hint="Approved accounts"
              href="/retailers?status=APPROVED"
              icon="retailers"
              tone="success"
            />
            <KpiCard
              label="Pending approvals"
              value={formatNumber(k.pendingApprovals)}
              hint="Waiting to be activated"
              href="/retailers?status=PENDING"
              icon="retailers"
              tone={k.pendingApprovals > 0 ? 'warn' : 'default'}
            />
            <KpiCard
              label="Low stock items"
              value={formatNumber(k.lowStockCount)}
              hint="At or below threshold"
              href="/products?lowStock=1"
              icon="products"
              tone={k.lowStockCount > 0 ? 'danger' : 'default'}
            />
            <KpiCard
              label="Total khata outstanding"
              value={formatNPR(k.totalOutstanding)}
              hint="Receivable from retailers"
              href="/retailers?status=APPROVED"
              icon="settings"
              tone={k.totalOutstanding > 0 ? 'warn' : 'default'}
            />
            <KpiCard
              label="Sales this month"
              value={formatNPR(k.monthSales)}
              hint="Dispatched + delivered"
              href="/orders"
              icon="dashboard"
              tone="brand"
            />
            <KpiCard
              label="Delivered this month"
              value={formatNumber(k.deliveredThisMonth)}
              hint="Completed orders"
              href="/orders?status=DELIVERED"
              icon="check"
              tone="success"
            />
          </>
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 xl:grid-cols-3">
        {/* Needs action */}
        <div className="xl:col-span-2">
          <Card
            title="Orders needing action"
            subtitle="Placed or on-hold orders, oldest first"
            actions={
              <Link href="/orders" className="link text-sm">
                View all orders
              </Link>
            }
            bodyClassName="min-h-[120px]"
          >
            {loading && !data ? (
              <TableSkeleton rows={4} cols={6} />
            ) : data!.actionOrders.length === 0 ? (
              <EmptyState
                icon="check"
                title="Nothing is waiting"
                description="Every new order has been reviewed. New orders will show up here automatically."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="table-base">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Retailer</th>
                      <th>Placed</th>
                      <th className="text-right">Items</th>
                      <th className="text-right">Total</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data!.actionOrders.map((o) => (
                      <tr key={o.id} className="cursor-pointer">
                        <td>
                          <Link href={`/orders/${o.id}`} className="link num">
                            {o.orderNo}
                          </Link>
                        </td>
                        <td>
                          <Link href={`/orders/${o.id}`} className="block">
                            <span className="font-medium text-ink">{o.retailer?.shopName ?? '—'}</span>
                            <span className="block text-xs text-muted">{o.retailer?.area ?? 'No area'}</span>
                          </Link>
                        </td>
                        <td className="whitespace-nowrap text-xs text-muted">
                          {timeAgo(o.createdAt)}
                          <span className="block">{formatDateTime(o.createdAt)}</span>
                        </td>
                        <td className="num text-right">{o.itemCount}</td>
                        <td className="num text-right font-semibold text-ink">
                          <span className="mr-1.5">
                            <PaymentBadge method={o.paymentMethod} />
                          </span>
                          {formatNPR(o.total)}
                        </td>
                        <td>
                          <StatusBadge status={o.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>

        {/* Top products */}
        <div>
          <Card title="Top products this month" subtitle="By dispatched + delivered sales">
            {loading && !data ? (
              <div className="space-y-3 p-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-9 w-full" />
                ))}
              </div>
            ) : data!.topProductsMonth.length === 0 ? (
              <EmptyState title="No sales yet this month" description="Dispatch or deliver orders to see your best sellers." />
            ) : (
              <ul className="divide-y divide-slate-100">
                {data!.topProductsMonth.map((p, i) => (
                  <li key={p.productId} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                    <span className="num flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">{p.name}</p>
                      <p className="num text-xs text-muted">
                        {formatNumber(p.qty)} {p.unit} sold
                      </p>
                    </div>
                    <span className="num shrink-0 text-sm font-semibold text-ink">{formatNPR(p.sales)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        {/* Low stock */}
        <div className="xl:col-span-2">
          <Card
            title="Low stock"
            subtitle="Active products at or below their low-stock threshold"
            actions={
              <Link href="/products?lowStock=1" className="link text-sm">
                View products
              </Link>
            }
          >
            {loading && !data ? (
              <TableSkeleton rows={4} cols={5} />
            ) : data!.lowStockProducts.length === 0 ? (
              <EmptyState icon="products" title="Stock levels look healthy" description="No active product is at or below its threshold." />
            ) : (
              <div className="overflow-x-auto">
                <table className="table-base">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Category</th>
                      <th className="text-right">In stock</th>
                      <th className="text-right">Threshold</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {data!.lowStockProducts.map((p) => (
                      <tr key={p.id}>
                        <td>
                          <Link href={`/products/${p.id}`} className="link">
                            {p.name}
                          </Link>
                          <span className="block text-xs text-muted">
                            {p.sku} · per {p.unit}
                          </span>
                        </td>
                        <td>{p.category?.name ?? '—'}</td>
                        <td className="num text-right">
                          <span
                            className={
                              p.stockQty <= 0
                                ? 'font-semibold text-danger'
                                : 'font-semibold text-warn'
                            }
                          >
                            {formatNumber(p.stockQty)}
                          </span>
                        </td>
                        <td className="num text-right text-muted">{formatNumber(p.lowStockThreshold)}</td>
                        <td className="text-right">
                          <Link href={`/products/${p.id}`} className="link text-xs">
                            Restock
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>

        {/* Recent orders */}
        <div>
          <Card title="Recent orders" subtitle="Latest activity from retailers">
            {loading && !data ? (
              <div className="space-y-3 p-4">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : data!.recentOrders.length === 0 ? (
              <EmptyState title="No orders yet" description="Orders placed in the retailer app appear here." />
            ) : (
              <ul className="divide-y divide-slate-100">
                {data!.recentOrders.map((o) => (
                  <li key={o.id}>
                    <Link
                      href={`/orders/${o.id}`}
                      className="flex items-center gap-3 px-4 py-2.5 transition hover:bg-slate-50 sm:px-5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-2 text-sm">
                          <span className="num font-semibold text-ink">{o.orderNo}</span>
                          <StatusBadge status={o.status} />
                        </p>
                        <p className="truncate text-xs text-muted">
                          {o.retailer?.shopName ?? '—'} · {formatDateTime(o.createdAt)}
                        </p>
                      </div>
                      <span className="num shrink-0 text-sm font-semibold text-ink">{formatNPR(o.total)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
