'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { OrderStatusBadge, PaymentMethodBadge } from '@/components/StatusBadge';
import { Icon } from '@/components/icons';
import { useToast } from '@/components/Toast';
import { Button, EmptyState, ErrorState, Input, LoadingState } from '@/components/ui';
import { useReorder } from '@/hooks/useReorder';
import { errorMessage, listOrders } from '@/lib/api';
import { ordersToCsv } from '@/lib/csv';
import { useDebounced } from '@/lib/hooks';
import { toYmd } from '@/lib/format';
import { formatDate, formatNpr } from '@/lib/format';
import { ORDER_FILTERS, orderSummaryLine, type OrderFilterKey } from '@/lib/orders';
import type { Order, OrderCounts } from '@/lib/types';

const PAGE_SIZE = 15;

const FILTER_EMPTY_COPY: Record<OrderFilterKey, { title: string; message: string }> = {
  ALL: { title: 'No orders yet', message: 'When you place your first order it will show up here.' },
  PLACED: { title: 'No new orders', message: 'Orders waiting for confirmation will appear here.' },
  APPROVED: { title: 'No approved orders', message: 'Orders the office has confirmed will appear here.' },
  ON_HOLD: { title: 'Nothing on hold', message: 'Orders our team is reviewing will appear here.' },
  DISPATCHED: { title: 'Nothing on the way', message: 'Orders out for delivery will appear here.' },
  DELIVERED: { title: 'No delivered orders', message: 'Completed orders will appear here once delivered.' },
  CANCELLED: { title: 'No cancelled orders', message: 'Cancelled orders will appear here for your records.' },
};

export default function OrdersPage() {
  const router = useRouter();
  const [filter, setFilter] = useState<OrderFilterKey>('ALL');
  const [searchInput, setSearchInput] = useState('');
  const search = useDebounced(searchInput.trim(), 350);
  const [orders, setOrders] = useState<Order[]>([]);
  const [counts, setCounts] = useState<OrderCounts | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const { toast } = useToast();
  const { reorder, reorderingId } = useReorder();
  const seq = useRef(0);

  const loadFirst = useCallback(async (f: OrderFilterKey) => {
    const id = ++seq.current;
    setLoading(true);
    setError(null);
    try {
      const res = await listOrders({ status: f, search: search || undefined, take: PAGE_SIZE, skip: 0 });
      if (id !== seq.current) return;
      setOrders(res.items);
      setCounts(res.counts);
      setTotal(res.total);
    } catch (err) {
      if (id !== seq.current) return;
      setError(errorMessage(err));
      setOrders([]);
      setCounts(null);
      setTotal(0);
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void loadFirst(filter);
  }, [filter, loadFirst]);

  const loadMore = async () => {
    if (loadingMore) return;
    const id = ++seq.current;
    setLoadingMore(true);
    setError(null);
    try {
      const res = await listOrders({ status: filter, search: search || undefined, take: PAGE_SIZE, skip: orders.length });
      if (id !== seq.current) return;
      setOrders((prev) => {
        const seen = new Set(prev.map((o) => o.id));
        return [...prev, ...res.items.filter((o) => !seen.has(o.id))];
      });
      setCounts(res.counts);
      setTotal(res.total);
    } catch (err) {
      if (id === seq.current) setError(errorMessage(err));
    } finally {
      if (id === seq.current) setLoadingMore(false);
    }
  };

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const res = await listOrders({ status: filter, search: search || undefined, take: 100, skip: 0 });
      if (res.items.length === 0) {
        toast('No orders to export.', 'info');
        return;
      }
      const blob = new Blob([ordersToCsv(res.items)], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `dstore-orders-${toYmd(new Date())}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast(`Exported ${res.items.length} ${res.items.length === 1 ? 'order' : 'orders'}.`, 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold leading-7 text-ink">My orders</h1>
          <p className="mt-0.5 text-xs text-muted">Track what you ordered and where it is now</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              void handleExport();
            }}
            disabled={exporting || loading}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-60"
          >
            <Icon name="document" className="h-4 w-4" />
            {exporting ? 'Exporting…' : 'Export CSV'}
          </button>
          <button
            type="button"
            onClick={() => {
              void loadFirst(filter);
            }}
            disabled={loading}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-60"
          >
            <Icon name="refresh" className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      <div className="mt-4 max-w-md">
        <Input
          leftIcon="search"
          placeholder="Search by order number"
          aria-label="Search orders by order number"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          right={
            searchInput.length > 0 ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchInput('')}
                className="rounded p-1 text-slate-400 hover:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
              >
                <Icon name="closeCircle" className="h-5 w-5" />
              </button>
            ) : undefined
          }
        />
      </div>

      <div className="mt-3 flex gap-2 overflow-x-auto pb-2">
        {ORDER_FILTERS.map((f) => {
          const active = f.key === filter;
          const count = counts?.[f.key as keyof OrderCounts] ?? 0;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              aria-pressed={active}
              aria-label={`${f.label} orders, ${count}`}
              className={`inline-flex min-h-[38px] shrink-0 items-center rounded-full border px-3 text-[13px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
                active ? 'border-navy bg-navy text-white' : 'border-slate-200 bg-white text-ink hover:border-slate-400'
              }`}
            >
              {f.label}
              {(count > 0 || active) && (
                <span
                  className={`num ml-1.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1 text-[11px] font-bold leading-none ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-2">
        {loading && orders.length === 0 ? (
          <LoadingState label="Loading your orders…" />
        ) : error && orders.length === 0 ? (
          <ErrorState
            message={error}
            onRetry={() => {
              void loadFirst(filter);
            }}
          />
        ) : orders.length === 0 ? (
          search ? (
            <EmptyState
              icon="search"
              title="No matching orders"
              message={`No orders match “${search}”. Try a different order number.`}
              actionLabel="Clear search"
              onAction={() => setSearchInput('')}
            />
          ) : (
            <EmptyState
              icon="receipt"
              title={FILTER_EMPTY_COPY[filter].title}
              message={FILTER_EMPTY_COPY[filter].message}
              actionLabel={filter === 'ALL' ? 'Browse products' : undefined}
              onAction={filter === 'ALL' ? () => router.push('/catalog') : undefined}
            />
          )
        ) : (
          <>
            {error && (
              <button
                type="button"
                onClick={() => {
                  void loadFirst(filter);
                }}
                className="mb-3 w-full rounded-xl bg-danger-50 px-3 py-2.5 text-left text-xs font-semibold text-danger focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
              >
                {error} Tap to retry.
              </button>
            )}

            <div className="space-y-3">
              {orders.map((order) => {
                const busy = reorderingId === order.id;
                return (
                  <div key={order.id} className="card p-4">
                    <Link
                      href={`/orders/${order.id}`}
                      aria-label={`Order ${order.orderNo}`}
                      className="block rounded transition hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="num text-[15px] font-bold leading-5 text-navy">{order.orderNo}</p>
                        <OrderStatusBadge status={order.status} size="sm" />
                      </div>
                      <p className="mt-2 text-sm text-ink">{orderSummaryLine(order)}</p>
                      <p className="mt-0.5 text-xs text-muted">Placed on {formatDate(order.createdAt)}</p>
                    </Link>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
                      <PaymentMethodBadge method={order.paymentMethod} size="sm" short />
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/orders/${order.id}`}
                          aria-label={`View order ${order.orderNo}`}
                          className="flex items-center gap-1 rounded px-1 py-1 text-muted transition hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                        >
                          <span className="num text-[15px] font-semibold text-ink">{formatNpr(order.total)}</span>
                          <Icon name="chevronRight" className="h-4 w-4" />
                        </Link>
                        <Button
                          variant="secondary"
                          size="sm"
                          icon="refresh"
                          loading={busy}
                          disabled={reorderingId !== null}
                          onClick={() => {
                            void reorder(order.id);
                          }}
                        >
                          {busy ? 'Adding…' : 'Buy again'}
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {orders.length < total ? (
              <Button
                variant="secondary"
                size="md"
                fullWidth
                className="mt-3"
                loading={loadingMore}
                disabled={loadingMore}
                onClick={() => {
                  void loadMore();
                }}
              >
                {loadingMore ? 'Loading…' : `Load more (${orders.length} of ${total})`}
              </Button>
            ) : (
              <p className="mt-4 text-center text-xs text-muted">
                {total === 1 ? 'That is your only order.' : `That is all ${total} orders.`}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
