'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { OrderActionDialog, RecordCodDialog } from '@/components/OrderDialogs';
import { OrderTimeline } from '@/components/OrderTimeline';
import {
  Button,
  Card,
  ErrorState,
  PageHeader,
  PaymentBadge,
  Skeleton,
  StatusBadge,
} from '@/components/ui';
import { api } from '@/lib/api';
import {
  NEXT_ACTIONS,
  formatDay,
  formatDateTime,
  formatNPR,
  formatNumber,
  type OrderActionDef,
} from '@/lib/format';
import { useResource } from '@/lib/hooks';
import type { OrderDetail } from '@/lib/types';

function DetailSkeleton() {
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-7 w-52" />
          <Skeleton className="h-4 w-72" />
        </div>
        <Skeleton className="h-9 w-40 rounded-lg" />
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <div className="card space-y-3 p-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-6 w-full" />
            ))}
          </div>
          <div className="card space-y-3 p-5">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        </div>
        <div className="space-y-5">
          <div className="card h-40 p-5">
            <Skeleton className="h-full w-full" />
          </div>
          <div className="card h-36 p-5">
            <Skeleton className="h-full w-full" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function OrderDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? '';
  const { data: order, loading, error, reload, setData } = useResource<OrderDetail>(
    () => api.get<OrderDetail>(`/admin/orders/${id}`),
    [id],
  );
  const [pendingAction, setPendingAction] = useState<OrderActionDef | null>(null);
  const [codOpen, setCodOpen] = useState(false);

  if (loading && !order) return <DetailSkeleton />;

  if (error && !order) {
    return (
      <>
        <PageHeader title="Order detail" back={{ href: '/orders', label: 'Back to orders' }} />
        <div className="card">
          <ErrorState message={error} onRetry={reload} />
        </div>
      </>
    );
  }

  if (!order) return null;

  const actions = NEXT_ACTIONS[order.status];
  const canCollectCod =
    order.paymentMethod === 'COD' && order.status === 'DELIVERED' && !order.codCollectedAt;
  const codCollected = order.paymentMethod === 'COD' && Boolean(order.codCollectedAt);
  const codPending = order.paymentMethod === 'COD' && order.status === 'DELIVERED' && !order.codCollectedAt;

  return (
    <>
      <PageHeader
        back={{ href: '/orders', label: 'Back to orders' }}
        title={
          <span className="flex flex-wrap items-center gap-2.5">
            <span className="num">{order.orderNo}</span>
            <StatusBadge status={order.status} />
            <PaymentBadge method={order.paymentMethod} />
          </span>
        }
        subtitle={`Placed ${formatDateTime(order.createdAt)}${order.retailer ? ` · ${order.retailer.shopName}` : ''}`}
        actions={
          <>
            {actions.map((a) => (
              <Button
                key={a.status}
                variant={a.tone === 'primary' ? 'primary' : a.tone === 'danger' ? 'secondary' : 'warn'}
                size="sm"
                className={
                  a.tone === 'danger'
                    ? '!border-danger/30 !text-danger hover:!bg-danger-50'
                    : undefined
                }
                onClick={() => setPendingAction(a)}
              >
                {a.label}
              </Button>
            ))}
            {canCollectCod && (
              <Button size="sm" variant="primary" onClick={() => setCodOpen(true)}>
                Record COD payment
              </Button>
            )}
          </>
        }
      />

      {order.status === 'CANCELLED' && order.cancelReason && (
        <div className="mb-5 rounded-lg border border-danger/20 bg-danger-50 px-4 py-3 text-sm text-slate-700">
          <span className="font-semibold text-danger">Cancelled:</span> {order.cancelReason}
        </div>
      )}

      {codPending && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-warn-50 px-4 py-3 text-sm text-slate-700">
          <span>
            <span className="font-semibold text-warn">COD not collected yet.</span> The sale is posted to the
            retailer&apos;s khata as a receivable until you record the cash collection.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card title="Items" subtitle={`${formatNumber(order.itemCount)} line${order.itemCount === 1 ? '' : 's'}`}>
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th className="text-right">Qty</th>
                    <th className="text-right">Rate</th>
                    <th className="text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items?.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <span className="font-medium text-ink">{item.productName}</span>
                        <span className="block text-xs text-muted">per {item.unit}</span>
                      </td>
                      <td className="num text-right">{formatNumber(item.qty)}</td>
                      <td className="num text-right">{formatNPR(item.unitPrice)}</td>
                      <td className="num text-right font-semibold text-ink">{formatNPR(item.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="ml-auto w-full max-w-xs space-y-1.5 border-t border-slate-200 px-4 py-4 text-sm sm:px-5">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="num">{formatNPR(order.subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Delivery charge</span>
                <span className="num">
                  {order.deliveryCharge === 0 ? 'Free' : formatNPR(order.deliveryCharge)}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-ink">
                <span>Total</span>
                <span className="num">{formatNPR(order.total)}</span>
              </div>
            </div>
          </Card>

          <Card title="Timeline" subtitle="Every status change and payment update">
            <OrderTimeline events={order.events} />
          </Card>
        </div>

        <div className="space-y-5">
          <Card title="Retailer">
            {order.retailer ? (
              <div className="space-y-3 px-4 py-4 text-sm sm:px-5">
                <div>
                  <Link href={`/retailers/${order.retailer.id}`} className="link text-base font-semibold">
                    {order.retailer.shopName}
                  </Link>
                  <p className="text-xs text-muted">Owner: {order.retailer.ownerName}</p>
                </div>
                <dl className="grid grid-cols-2 gap-y-2 text-sm">
                  <dt className="text-muted">Phone</dt>
                  <dd className="num text-right font-medium text-ink">{order.retailer.phone ?? '—'}</dd>
                  <dt className="text-muted">Area</dt>
                  <dd className="text-right font-medium text-ink">{order.retailer.area ?? '—'}</dd>
                  <dt className="text-muted">Outstanding</dt>
                  <dd className="num text-right font-medium text-ink">
                    {order.retailer.outstanding != null ? formatNPR(order.retailer.outstanding) : '—'}
                  </dd>
                  <dt className="text-muted">Credit limit</dt>
                  <dd className="num text-right font-medium text-ink">
                    {order.retailer.creditLimit != null ? formatNPR(order.retailer.creditLimit) : '—'}
                  </dd>
                </dl>
                <Link
                  href={`/retailers/${order.retailer.id}`}
                  className="link inline-block text-xs"
                >
                  Open khata &amp; profile →
                </Link>
              </div>
            ) : (
              <p className="px-4 py-4 text-sm text-muted">Retailer information is unavailable.</p>
            )}
          </Card>

          <Card title="Payment">
            <dl className="space-y-2.5 px-4 py-4 text-sm sm:px-5">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Method</dt>
                <dd className="font-medium text-ink">
                  {order.paymentMethod === 'COD' ? 'Cash on delivery' : 'Khata credit'}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Order total</dt>
                <dd className="num font-semibold text-ink">{formatNPR(order.total)}</dd>
              </div>
              {order.paymentMethod === 'CREDIT' ? (
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600">
                  {order.dispatchedAt
                    ? `Posted to the retailer's khata as a credit sale on ${formatDateTime(order.dispatchedAt)}.`
                    : 'Will be posted to the retailer’s khata as a credit sale when the order is dispatched.'}
                </p>
              ) : order.status === 'DELIVERED' ? (
                <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600">
                  {order.codCollectedAt ? (
                    <>
                      <span className="font-semibold text-success">Cash collected</span> on{' '}
                      {formatDateTime(order.codCollectedAt)}. Sale and payment net to zero on the khata.
                    </>
                  ) : (
                    <>
                      Delivered on {formatDateTime(order.deliveredAt)}. Sale posted to khata; cash collection is
                      still pending.
                    </>
                  )}
                </div>
              ) : (
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600">
                  Cash is collected on delivery. No khata entry until the order is marked delivered.
                </p>
              )}
            </dl>
          </Card>

          <Card title="Delivery & notes">
            <dl className="space-y-2.5 px-4 py-4 text-sm sm:px-5">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Requested delivery</dt>
                <dd className="font-medium text-ink">{formatDay(order.deliveryDate)}</dd>
              </div>
              {order.dispatchedAt && (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Dispatched</dt>
                  <dd className="text-right text-ink">{formatDateTime(order.dispatchedAt)}</dd>
                </div>
              )}
              {order.deliveredAt && (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Delivered</dt>
                  <dd className="text-right text-ink">{formatDateTime(order.deliveredAt)}</dd>
                </div>
              )}
              <div>
                <dt className="mb-1 text-muted">Retailer notes</dt>
                <dd className="whitespace-pre-line rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
                  {order.notes || 'No notes from the retailer.'}
                </dd>
              </div>
            </dl>
          </Card>
        </div>
      </div>

      <OrderActionDialog
        open={pendingAction !== null}
        order={{ id: order.id, orderNo: order.orderNo }}
        action={pendingAction}
        onClose={() => setPendingAction(null)}
        onDone={(updated) => {
          setPendingAction(null);
          setData(updated);
        }}
      />

      <RecordCodDialog
        open={codOpen}
        order={{ id: order.id, orderNo: order.orderNo, total: order.total }}
        onClose={() => setCodOpen(false)}
        onDone={(updated) => {
          setCodOpen(false);
          setData(updated);
        }}
      />
    </>
  );
}
