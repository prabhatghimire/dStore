'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { OrderActionDialog } from '@/components/OrderDialogs';
import { Icon } from '@/components/icons';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  PaymentBadge,
  StatusBadge,
  TabBar,
  TableSkeleton,
} from '@/components/ui';
import { api } from '@/lib/api';
import {
  NEXT_ACTIONS,
  ORDER_TABS,
  cx,
  formatDateTime,
  formatNPR,
  formatNumber,
  type OrderActionDef,
} from '@/lib/format';
import { useDebounced, useResource } from '@/lib/hooks';
import type { OrderList, OrderStatus, OrderSummary } from '@/lib/types';

const TAKE = 20;
type TabKey = 'ALL' | OrderStatus;

function itemsSummary(order: OrderSummary): string {
  const items = order.items ?? [];
  if (items.length === 0) return `${order.itemCount} item${order.itemCount === 1 ? '' : 's'}`;
  const first = items[0];
  const more = items.length - 1;
  return `${first.productName} × ${first.qty}${more > 0 ? ` +${more} more` : ''}`;
}

function OrdersInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialStatus = searchParams.get('status');
  const [tab, setTab] = useState<TabKey>(
    initialStatus && ORDER_TABS.some((t) => t.key === initialStatus) ? (initialStatus as TabKey) : 'ALL',
  );
  const [searchInput, setSearchInput] = useState(searchParams.get('search') ?? '');
  const search = useDebounced(searchInput.trim(), 300);
  const [skip, setSkip] = useState(0);
  const [dialog, setDialog] = useState<{ order: OrderSummary; action: OrderActionDef } | null>(null);

  // Keep tab in sync if the URL changes from a dashboard link.
  useEffect(() => {
    const s = searchParams.get('status');
    if (s && ORDER_TABS.some((t) => t.key === s)) setTab(s as TabKey);
  }, [searchParams]);

  useEffect(() => {
    setSkip(0);
  }, [tab, search]);

  const { data, loading, error, reload } = useResource<OrderList>(
    () =>
      api.get<OrderList>('/admin/orders', {
        status: tab === 'ALL' ? undefined : tab,
        search: search || undefined,
        take: TAKE,
        skip,
      }),
    [tab, search, skip],
  );

  const counts = data?.counts;

  return (
    <>
      <PageHeader
        title="Orders"
        subtitle="Review, approve and dispatch retailer orders"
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
              placeholder="Search order no., shop, owner or phone"
              className="input pl-9"
              aria-label="Search orders"
            />
          </div>
          {search && (
            <button
              type="button"
              onClick={() => setSearchInput('')}
              className="text-sm font-medium text-brand hover:underline"
            >
              Clear search
            </button>
          )}
          {data && (
            <span className="num ml-auto text-xs text-muted">
              {formatNumber(data.total)} order{data.total === 1 ? '' : 's'}
            </span>
          )}
        </div>

        <TabBar
          tabs={ORDER_TABS}
          value={tab}
          onChange={(k) => {
            setTab(k);
            router.replace(k === 'ALL' ? '/orders' : `/orders?status=${k}`, { scroll: false });
          }}
          counts={counts}
        />

        {error && !data ? (
          <ErrorState message={error} onRetry={reload} />
        ) : loading && !data ? (
          <TableSkeleton rows={6} cols={7} />
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            icon="orders"
            title={search ? 'No orders match your search' : tab === 'ALL' ? 'No orders yet' : `No ${tab.toLowerCase()} orders`}
            description={
              search
                ? 'Try a different order number, shop name or phone number.'
                : 'Orders placed by retailers in the app will appear here for approval.'
            }
            action={
              search ? (
                <Button variant="secondary" size="sm" onClick={() => setSearchInput('')}>
                  Clear search
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className={cx('overflow-x-auto transition-opacity', loading && 'opacity-60')}>
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Date</th>
                    <th>Retailer</th>
                    <th>Items</th>
                    <th>Payment</th>
                    <th className="text-right">Total</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((o) => (
                    <tr
                      key={o.id}
                      className="cursor-pointer"
                      onClick={() => router.push(`/orders/${o.id}`)}
                    >
                      <td>
                        <Link
                          href={`/orders/${o.id}`}
                          className="link num font-semibold"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {o.orderNo}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap text-xs text-slate-600">{formatDateTime(o.createdAt)}</td>
                      <td>
                        <span className="block font-medium text-ink">{o.retailer?.shopName ?? '—'}</span>
                        <span className="block text-xs text-muted">
                          {o.retailer?.area ?? 'No area'}
                          {o.retailer?.phone ? ` · ${o.retailer.phone}` : ''}
                        </span>
                      </td>
                      <td className="max-w-[220px]">
                        <span className="block truncate text-sm text-slate-700">{itemsSummary(o)}</span>
                        <span className="num block text-xs text-muted">
                          {formatNumber(o.itemCount)} line{o.itemCount === 1 ? '' : 's'}
                          {o.totalQty != null ? ` · ${formatNumber(o.totalQty)} qty` : ''}
                        </span>
                      </td>
                      <td>
                        <PaymentBadge method={o.paymentMethod} />
                      </td>
                      <td className="num whitespace-nowrap text-right font-semibold text-ink">
                        {formatNPR(o.total)}
                      </td>
                      <td>
                        <StatusBadge status={o.status} />
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        {NEXT_ACTIONS[o.status].length === 0 ? (
                          <span className="block text-right text-xs text-slate-400">—</span>
                        ) : (
                          <div className="flex items-center justify-end gap-1">
                            {NEXT_ACTIONS[o.status].map((a) => (
                              <Button
                                key={a.status}
                                size="xs"
                                variant={
                                  a.tone === 'primary'
                                    ? 'primary'
                                    : a.tone === 'danger'
                                      ? 'secondary'
                                      : 'secondary'
                                }
                                className={
                                  a.tone === 'danger'
                                    ? '!border-danger/30 !text-danger hover:!bg-danger-50'
                                    : a.tone === 'warn'
                                      ? '!border-amber-300 !bg-amber-50 !text-amber-900 hover:!bg-amber-100'
                                      : undefined
                                }
                                onClick={() => setDialog({ order: o, action: a })}
                              >
                                {a.status === 'CANCELLED' ? 'Cancel' : a.label}
                              </Button>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination total={data.total} take={TAKE} skip={skip} onChange={setSkip} />
          </>
        )}
      </Card>

      <OrderActionDialog
        open={dialog !== null}
        order={dialog ? { id: dialog.order.id, orderNo: dialog.order.orderNo } : null}
        action={dialog?.action ?? null}
        onClose={() => setDialog(null)}
        onDone={() => {
          setDialog(null);
          reload();
        }}
      />
    </>
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={8} cols={6} />}>
      <OrdersInner />
    </Suspense>
  );
}
