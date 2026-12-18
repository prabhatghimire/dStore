'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ProductForm } from '@/components/ProductForm';
import { useToast } from '@/components/Toast';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  InlineError,
  PageHeader,
  Skeleton,
  StockBadge,
  TableSkeleton,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { MOVEMENT_LABEL, cx, formatDateTime, formatNumber } from '@/lib/format';
import { useResource } from '@/lib/hooks';
import type { MovementList, Product } from '@/lib/types';

interface AdjustResponse {
  product: Product;
  movement: { id: string; type: string; qtyChange: number; note: string | null; createdAt: string };
}

function DetailSkeleton() {
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-4 w-80" />
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="card space-y-3 p-5 lg:col-span-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))}
        </div>
        <div className="card h-52 p-5">
          <Skeleton className="h-full w-full" />
        </div>
      </div>
    </div>
  );
}

export default function ProductDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? '';
  const { success } = useToast();
  const { data: product, loading, error, reload, setData } = useResource<Product>(
    () => api.get<Product>(`/products/${id}`),
    [id],
  );
  const { data: movements, loading: movementsLoading, reload: reloadMovements } =
    useResource<MovementList>(() => api.get<MovementList>(`/products/${id}/movements`), [id]);

  const [qtyChange, setQtyChange] = useState('');
  const [note, setNote] = useState('');
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [adjusting, setAdjusting] = useState(false);
  const [deactivating, setDeactivating] = useState(false);
  const [deactivateError, setDeactivateError] = useState<string | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);

  // Reset the adjustment form when navigating between products.
  useEffect(() => {
    setQtyChange('');
    setNote('');
    setAdjustError(null);
    setConfirmDeactivate(false);
  }, [id]);

  if (loading && !product) return <DetailSkeleton />;

  if (error && !product) {
    return (
      <>
        <PageHeader title="Product" back={{ href: '/products', label: 'Back to products' }} />
        <div className="card">
          <ErrorState message={error} onRetry={reload} />
        </div>
      </>
    );
  }

  if (!product) return null;
  const prod = product;

  const deltaRaw = Number(qtyChange);
  const deltaValid = qtyChange.trim() !== '' && Number.isInteger(deltaRaw) && deltaRaw !== 0;
  const previewQty = deltaValid ? product.stockQty + deltaRaw : product.stockQty;
  const wouldGoNegative = deltaValid && previewQty < 0;

  async function submitAdjustment(e: React.FormEvent) {
    e.preventDefault();
    if (adjusting) return;
    if (!deltaValid) {
      setAdjustError('Enter a whole number to add (e.g. 24) or remove (e.g. -5).');
      return;
    }
    if (wouldGoNegative) {
      setAdjustError(`Cannot remove ${Math.abs(deltaRaw)} — only ${prod.stockQty} in stock.`);
      return;
    }
    setAdjusting(true);
    setAdjustError(null);
    try {
      const res = await api.post<AdjustResponse>(`/products/${prod.id}/stock`, {
        qtyChange: deltaRaw,
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      setData((current) => (current ? { ...current, ...res.product } : res.product));
      success(
        `Stock ${deltaRaw > 0 ? 'increased' : 'reduced'} by ${formatNumber(Math.abs(deltaRaw))}. New stock: ${formatNumber(res.product.stockQty)}.`,
      );
      setQtyChange('');
      setNote('');
      reloadMovements();
    } catch (err) {
      setAdjustError(errorMessage(err));
    } finally {
      setAdjusting(false);
    }
  }

  async function deactivate() {
    if (deactivating) return;
    setDeactivating(true);
    setDeactivateError(null);
    try {
      const updated = await api.delete<Product>(`/products/${prod.id}`);
      setData((current) => (current ? { ...current, ...updated } : updated));
      success(`${prod.name} is now inactive and hidden from retailers.`);
      setConfirmDeactivate(false);
    } catch (err) {
      setDeactivateError(errorMessage(err));
    } finally {
      setDeactivating(false);
    }
  }

  return (
    <>
      <PageHeader
        back={{ href: '/products', label: 'Back to products' }}
        title={
          <span className="flex flex-wrap items-center gap-2.5">
            {product.name}
            <StockBadge stockQty={product.stockQty} threshold={product.lowStockThreshold} />
            {!product.isActive && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500 ring-1 ring-inset ring-slate-300">
                Inactive
              </span>
            )}
          </span>
        }
        subtitle={
          <span className="num">
            {product.sku}
            {product.category ? ` · ${product.category.name}` : ''} · per {product.unit}
          </span>
        }
      />

      <ProductForm key={product.id} product={product} />

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card title="Adjust stock" subtitle="Stock corrections are logged with a reason">
          <form onSubmit={submitAdjustment} className="space-y-4 px-4 py-4 sm:px-5" noValidate>
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3.5 py-3 text-sm">
              <span className="text-muted">Current stock</span>
              <span className="num text-lg font-bold text-ink">{formatNumber(product.stockQty)}</span>
            </div>

            <Field
              label="Quantity change"
              required
              hint="Positive to add stock, negative to remove. e.g. 24 or -5"
            >
              <input
                type="number"
                step="1"
                inputMode="numeric"
                value={qtyChange}
                onChange={(e) => {
                  setQtyChange(e.target.value);
                  setAdjustError(null);
                }}
                className={cx('input num', wouldGoNegative && 'input-error')}
                placeholder="e.g. 24"
                disabled={adjusting}
              />
            </Field>

            <Field label="Reason / note" hint="e.g. Purchase from supplier, damaged goods, stock count">
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={200}
                className="input"
                placeholder="Optional note"
                disabled={adjusting}
              />
            </Field>

            {qtyChange.trim() !== '' && Number.isInteger(deltaRaw) && deltaRaw !== 0 && (
              <div
                className={cx(
                  'rounded-lg px-3.5 py-2.5 text-sm',
                  wouldGoNegative
                    ? 'border border-danger/25 bg-danger-50 text-danger'
                    : 'border border-brand/15 bg-brand-50 text-slate-700',
                )}
              >
                {wouldGoNegative ? (
                  <>Not enough stock to remove {formatNumber(Math.abs(deltaRaw))}.</>
                ) : (
                  <>
                    New stock will be{' '}
                    <strong className="num">{formatNumber(previewQty)}</strong>.
                  </>
                )}
              </div>
            )}

            <InlineError message={adjustError} />

            <Button type="submit" loading={adjusting} className="w-full">
              Apply stock adjustment
            </Button>
          </form>
        </Card>

        <Card
          title="Stock movements"
          subtitle="Latest adjustments and order dispatches"
          className="lg:col-span-2"
          bodyClassName=""
        >
          {movementsLoading && !movements ? (
            <TableSkeleton rows={4} cols={4} />
          ) : !movements || movements.items.length === 0 ? (
            <EmptyState
              icon="products"
              title="No stock movements yet"
              description="Adjustments, opening stock and dispatched orders will be listed here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Type</th>
                    <th className="text-right">Change</th>
                    <th>Note</th>
                  </tr>
                </thead>
                <tbody>
                  {movements.items.map((m) => (
                    <tr key={m.id}>
                      <td className="whitespace-nowrap text-xs text-slate-600">
                        {formatDateTime(m.createdAt)}
                      </td>
                      <td className="whitespace-nowrap text-sm font-medium text-slate-700">
                        {MOVEMENT_LABEL[m.type] ?? m.type}
                      </td>
                      <td
                        className={cx(
                          'num whitespace-nowrap text-right font-semibold',
                          m.qtyChange > 0 ? 'text-success' : 'text-danger',
                        )}
                      >
                        {m.qtyChange > 0 ? '+' : ''}
                        {formatNumber(m.qtyChange)}
                      </td>
                      <td className="text-sm text-slate-600">{m.note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      {product.isActive && (
        <Card title="Danger zone" className="mt-5">
          <div className="space-y-3 px-4 py-4 sm:px-5">
            {!confirmDeactivate ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="max-w-xl text-sm text-muted">
                  Deactivating hides this product from retailers. Existing orders and stock history are kept.
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="!border-danger/30 !text-danger hover:!bg-danger-50"
                  onClick={() => setConfirmDeactivate(true)}
                >
                  Deactivate product
                </Button>
              </div>
            ) : (
              <>
                <p className="text-sm text-slate-700">
                  Deactivate <strong>{product.name}</strong>? Retailers will no longer see it in the app and it
                  will be removed from the featured list.
                </p>
                <InlineError message={deactivateError} />
                <div className="flex flex-wrap gap-2">
                  <Button variant="danger" size="sm" loading={deactivating} onClick={deactivate}>
                    Yes, deactivate
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={deactivating}
                    onClick={() => {
                      setConfirmDeactivate(false);
                      setDeactivateError(null);
                    }}
                  >
                    Keep active
                  </Button>
                </div>
              </>
            )}
          </div>
        </Card>
      )}
    </>
  );
}
