'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { OrderStatusBadge, PaymentMethodBadge } from '@/components/StatusBadge';
import { CallOfficeButton } from '@/components/CallOffice';
import { Icon } from '@/components/icons';
import { useReorder } from '@/hooks/useReorder';
import { Button, Card, ErrorState, KeyValue, LoadingState, Notice } from '@/components/ui';
import { errorMessage, getOrder, isApiError } from '@/lib/api';
import { formatDateOnly, formatDateTime, formatNpr } from '@/lib/format';
import { buildOrderTimeline, paymentHint, type TimelineStep } from '@/lib/orders';
import type { Order } from '@/lib/types';

const STEP_TONE: Record<TimelineStep['state'], { dot: string; text: string; line: string }> = {
  done: { dot: 'border-success bg-success', text: 'text-ink', line: 'bg-success' },
  current: { dot: 'border-brand bg-brand', text: 'text-ink', line: 'bg-brand' },
  pending: { dot: 'border-slate-300 bg-white', text: 'text-muted', line: 'bg-slate-200' },
  danger: { dot: 'border-danger bg-danger', text: 'text-danger', line: 'bg-danger' },
  warn: { dot: 'border-warn bg-warn', text: 'text-warn', line: 'bg-warn' },
};

function stepTimestamp(order: Order, key: string): string | null {
  const events = order.events ?? [];
  switch (key) {
    case 'PLACED':
      return order.createdAt;
    case 'APPROVED':
      return events.find((e) => e.toStatus === 'APPROVED')?.createdAt ?? null;
    case 'ON_HOLD':
      return events.find((e) => e.toStatus === 'ON_HOLD')?.createdAt ?? null;
    case 'DISPATCHED':
      return order.dispatchedAt ?? events.find((e) => e.toStatus === 'DISPATCHED')?.createdAt ?? null;
    case 'DELIVERED':
      return order.deliveredAt ?? events.find((e) => e.toStatus === 'DELIVERED')?.createdAt ?? null;
    case 'CANCELLED':
      return events.find((e) => e.toStatus === 'CANCELLED')?.createdAt ?? null;
    default:
      return null;
  }
}

function holdNote(order: Order): string | null {
  const events = order.events ?? [];
  return events.find((e) => e.toStatus === 'ON_HOLD')?.note ?? null;
}

export default function OrderDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const orderId = String(params.id);
  const { reorder, reorderingId } = useReorder();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      const res = await getOrder(orderId);
      setOrder(res);
    } catch (err) {
      if (isApiError(err) && (err.status === 404 || err.status === 403)) {
        setNotFound(true);
      } else {
        setError(errorMessage(err));
      }
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void load();
  }, [load, reloadKey]);

  if (loading && !order) return <LoadingState label="Loading order…" />;

  if (notFound) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
        <div className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-slate-100 text-navy">
          <Icon name="receipt" className="h-8 w-8" />
        </div>
        <h1 className="mt-4 text-base font-bold text-ink">Order not found</h1>
        <p className="mt-1 text-sm leading-5 text-muted">
          This order may belong to another shop or is no longer available.
        </p>
        <Button variant="secondary" className="mt-6 min-w-[160px]" icon="back" onClick={() => router.push('/orders')}>
          Go back
        </Button>
      </div>
    );
  }

  if (!order) {
    return <ErrorState message={error ?? 'We could not load this order.'} onRetry={() => setReloadKey((k) => k + 1)} />;
  }

  const items = order.items ?? [];
  const timeline = buildOrderTimeline(order);
  const hold = order.status === 'ON_HOLD' ? holdNote(order) : null;
  const canCancel = order.status !== 'DELIVERED' && order.status !== 'CANCELLED';

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h1 className="truncate text-[22px] font-bold leading-7 text-ink">{order.orderNo}</h1>
        <div className="flex items-center gap-2">
          <Link
            href={`/orders/${order.id}/invoice`}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
          >
            <Icon name="document" className="h-4 w-4" />
            Invoice
          </Link>
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            disabled={loading}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-60"
          >
            <Icon name="refresh" className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && <Notice tone="error" message={`Could not refresh: ${error}`} className="mb-3" />}

      <Card>
        <div className="p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="num text-lg font-bold leading-6 text-navy">{order.orderNo}</p>
              <p className="mt-0.5 text-xs text-muted">Placed on {formatDateTime(order.createdAt)}</p>
            </div>
            <OrderStatusBadge status={order.status} />
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <PaymentMethodBadge method={order.paymentMethod} size="sm" />
          </div>
        </div>
      </Card>

      {order.status === 'PLACED' && (
        <Notice
          tone="info"
          icon="clock"
          title="Waiting for confirmation"
          message="Our office will call you to confirm this order and the delivery date."
          className="mt-3"
        />
      )}

      {order.status === 'ON_HOLD' && (
        <Notice
          tone="warn"
          icon="pauseCircle"
          title="Order on hold"
          message={hold || 'Our team is reviewing this order and will contact you shortly.'}
          className="mt-3"
        />
      )}

      {order.status === 'CANCELLED' && (
        <Notice
          tone="error"
          icon="closeCircle"
          title="Order cancelled"
          message={order.cancelReason || 'This order was cancelled by our office.'}
          className="mt-3"
        />
      )}

      {order.status !== 'CANCELLED' && (
        <Notice
          tone="info"
          icon={order.paymentMethod === 'COD' ? 'cash' : 'card'}
          message={paymentHint(order)}
          className="mt-3"
        />
      )}

      <Card className="mt-4">
        <div className="p-4">
          <h2 className="text-base font-bold text-ink">Status</h2>
          <div className="mt-3">
            {timeline.map((step, index) => {
              const tone = STEP_TONE[step.state];
              const time = stepTimestamp(order, step.key);
              const captionParts: string[] = [];
              if (step.caption) captionParts.push(step.caption);
              if (time && step.state !== 'pending') captionParts.push(formatDateTime(time));
              const next = timeline[index + 1];
              return (
                <div key={step.key} className="flex">
                  <div className="flex w-6 flex-col items-center">
                    <span
                      className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-2 ${tone.dot} ${
                        step.state === 'current' ? 'ring-2 ring-brand/25' : ''
                      }`}
                    >
                      {step.state === 'done' && <Icon name="check" className="h-2.5 w-2.5 text-white" />}
                      {step.state === 'danger' && <Icon name="close" className="h-2.5 w-2.5 text-white" />}
                    </span>
                    {index < timeline.length - 1 && (
                      <span className={`my-1 w-0.5 flex-1 ${next.state === 'pending' ? 'bg-slate-200' : tone.line}`} />
                    )}
                  </div>
                  <div className="flex-1 pb-4 pl-3">
                    <p className={`text-sm font-semibold ${tone.text}`}>{step.label}</p>
                    {captionParts.length > 0 && (
                      <p className="mt-0.5 text-xs text-muted">{captionParts.join(' · ')}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </Card>

      <Card className="mt-4">
        <div className="p-4">
          <h2 className="text-base font-bold text-ink">Items ({order.totalQty ?? order.itemCount})</h2>
          <div className="mt-2">
            {items.map((item, index) => (
              <div
                key={item.id}
                className={`flex items-start gap-3 py-3 ${index === 0 ? '' : 'border-t border-slate-200'}`}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink">{item.productName}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {item.qty} {item.unit} × {formatNpr(item.unitPrice)}
                  </p>
                </div>
                <p className="num shrink-0 text-sm font-semibold text-ink">{formatNpr(item.lineTotal)}</p>
              </div>
            ))}
          </div>
          {items.length > 0 && (
            <Button
              variant="secondary"
              size="md"
              fullWidth
              icon="cart"
              className="mt-2"
              loading={reorderingId === order.id}
              disabled={reorderingId !== null}
              onClick={() => {
                void reorder(order.id);
              }}
            >
              {reorderingId === order.id ? 'Adding to cart…' : 'Reorder these items'}
            </Button>
          )}
          <div className="mt-2 border-t border-slate-200 pt-2">
            <KeyValue label="Subtotal" value={formatNpr(order.subtotal)} />
            <KeyValue
              label="Delivery charge"
              value={order.deliveryCharge > 0 ? formatNpr(order.deliveryCharge) : 'Free'}
            />
            <hr className="my-1 border-slate-200" />
            <KeyValue label="Total" value={formatNpr(order.total)} strong />
          </div>
        </div>
      </Card>

      <Card className="mt-4">
        <div className="p-4">
          <h2 className="text-base font-bold text-ink">Delivery</h2>
          <div className="mt-2">
            <KeyValue
              label="Requested date"
              value={order.deliveryDate ? formatDateOnly(order.deliveryDate) : 'As soon as possible'}
            />
            {order.dispatchedAt && <KeyValue label="Dispatched" value={formatDateTime(order.dispatchedAt)} />}
            {order.deliveredAt && <KeyValue label="Delivered" value={formatDateTime(order.deliveredAt)} />}
            {order.codCollectedAt && <KeyValue label="Cash collected" value={formatDateTime(order.codCollectedAt)} />}
          </div>
          {order.notes && (
            <div className="mt-3 rounded-lg bg-slate-50 p-3">
              <p className="text-xs font-bold text-ink">Your note</p>
              <p className="mt-0.5 text-sm text-ink">{order.notes}</p>
            </div>
          )}
        </div>
      </Card>

      {canCancel && (
        <Card className="mt-4">
          <div className="p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy-50 text-navy">
                <Icon name="call" className="h-[18px] w-[18px]" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink">Need to change or cancel this order?</p>
                <p className="mt-0.5 text-xs leading-4 text-muted">
                  {order.status === 'DISPATCHED'
                    ? 'This order has already been dispatched. Call the office as soon as possible so we can help.'
                    : 'Call the office as soon as possible. Orders can only be cancelled before they are dispatched.'}
                </p>
              </div>
            </div>
            <CallOfficeButton className="mt-3" />
          </div>
        </Card>
      )}
    </div>
  );
}
