'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { OrderStatusBadge, PaymentMethodBadge } from '@/components/StatusBadge';
import { Icon } from '@/components/icons';
import { Button, ErrorState, LoadingState } from '@/components/ui';
import { errorMessage, getOrder, isApiError } from '@/lib/api';
import { formatDateOnly, formatDateTime, formatNpr } from '@/lib/format';
import { useSettings } from '@/store/SettingsContext';
import type { Order } from '@/lib/types';

/** Printable invoice/bill for one order. The app shell is hidden when printing. */
export default function InvoicePage() {
  const params = useParams<{ id: string }>();
  const orderId = String(params.id);
  const { settings } = useSettings();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      setOrder(await getOrder(orderId));
    } catch (err) {
      if (isApiError(err) && (err.status === 404 || err.status === 403)) setNotFound(true);
      else setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !order) return <LoadingState label="Loading invoice…" />;
  if (notFound) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <Icon name="receipt" className="mx-auto h-9 w-9 text-muted" />
        <h1 className="mt-3 text-base font-bold text-ink">Order not found</h1>
        <p className="mt-1 text-sm text-muted">This order may belong to another shop or is no longer available.</p>
        <Link href="/orders" className="mt-4 inline-block text-sm font-bold text-brand hover:underline">
          Back to orders
        </Link>
      </div>
    );
  }
  if (!order) return <ErrorState message={error ?? 'We could not load this order.'} onRetry={load} />;

  const items = order.items ?? [];
  const shop = order.retailer;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          href={`/orders/${order.id}`}
          className="inline-flex items-center gap-1 rounded text-sm font-medium text-slate-500 transition hover:text-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
        >
          <Icon name="back" className="h-4 w-4" />
          Back to order
        </Link>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" icon="refresh" loading={loading} onClick={() => void load()}>
            Refresh
          </Button>
          <Button size="sm" icon="document" onClick={() => window.print()}>
            Print invoice
          </Button>
        </div>
      </div>

      <article className="card print-sheet p-6 sm:p-8">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand text-lg font-bold text-white">
              d
            </span>
            <div>
              <p className="text-lg font-bold tracking-tight text-navy">dStore</p>
              <p className="text-xs text-muted">Nepal B2B supply · Wholesale distribution</p>
              {settings.officePhone && <p className="text-xs text-muted">Office: {settings.officePhone}</p>}
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-muted">Invoice</p>
            <p className="num mt-0.5 text-base font-bold text-ink">{order.orderNo}</p>
            <p className="mt-0.5 text-xs text-muted">{formatDateTime(order.createdAt)}</p>
            <div className="mt-1.5 flex justify-end gap-1.5">
              <OrderStatusBadge status={order.status} size="sm" />
              <PaymentMethodBadge method={order.paymentMethod} size="sm" short />
            </div>
          </div>
        </header>

        <section className="grid gap-5 py-5 sm:grid-cols-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.06em] text-muted">Billed to</p>
            <p className="mt-1 text-sm font-bold text-ink">{shop?.shopName ?? 'Retailer'}</p>
            <p className="text-sm text-muted">{shop?.ownerName}</p>
            <p className="text-sm text-muted">{shop?.area || '—'}</p>
            {shop?.phone && <p className="num text-sm text-muted">{shop.phone}</p>}
          </div>
          <div className="sm:text-right">
            <p className="text-xs font-bold uppercase tracking-[0.06em] text-muted">Delivery</p>
            <p className="mt-1 text-sm text-ink">
              Requested for{' '}
              <span className="font-semibold">
                {order.deliveryDate ? formatDateOnly(order.deliveryDate) : 'As soon as possible'}
              </span>
            </p>
            <p className="text-sm text-muted">
              Payment: {order.paymentMethod === 'COD' ? 'Cash on Delivery' : 'Credit (Khata)'}
            </p>
            {order.dispatchedAt && <p className="text-sm text-muted">Dispatched {formatDateTime(order.dispatchedAt)}</p>}
          </div>
        </section>

        <table className="table-base">
          <thead>
            <tr>
              <th>Item</th>
              <th className="text-right">Qty</th>
              <th className="text-right">Unit price</th>
              <th className="text-right">Line total</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td className="font-medium text-ink">{item.productName}</td>
                <td className="num text-right">
                  {item.qty} {item.unit}
                </td>
                <td className="num text-right">{formatNpr(item.unitPrice)}</td>
                <td className="num text-right font-semibold text-ink">{formatNpr(item.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-4 flex justify-end">
          <div className="w-full max-w-xs space-y-1">
            <div className="flex justify-between text-sm">
              <span className="text-muted">Subtotal</span>
              <span className="num text-ink">{formatNpr(order.subtotal)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted">Delivery charge</span>
              <span className="num text-ink">
                {order.deliveryCharge > 0 ? formatNpr(order.deliveryCharge) : 'Free'}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-1.5 text-base font-bold">
              <span>Total</span>
              <span className="num">{formatNpr(order.total)}</span>
            </div>
          </div>
        </div>

        {order.notes && (
          <div className="mt-5 rounded-lg bg-slate-50 p-3">
            <p className="text-xs font-bold text-ink">Order note</p>
            <p className="mt-0.5 text-sm text-muted">{order.notes}</p>
          </div>
        )}

        <footer className="mt-6 border-t border-slate-200 pt-4 text-center text-xs leading-5 text-muted">
          <p>Thank you for your order.</p>
          <p>
            Prices, stock and delivery charges are confirmed by the dStore office when the order is approved.
            Questions? Call the office{settings.officePhone ? ` at ${settings.officePhone}` : ''}.
          </p>
        </footer>
      </article>
    </div>
  );
}
