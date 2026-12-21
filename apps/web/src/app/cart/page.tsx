'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ProductImage } from '@/components/ProductImage';
import { QtyStepper } from '@/components/QtyStepper';
import { Icon } from '@/components/icons';
import { useToast } from '@/components/Toast';
import { Button, Card, EmptyState, KeyValue, LoadingState, Notice, ScreenTitle, SectionHeader } from '@/components/ui';
import { getKhata } from '@/lib/api';
import { formatNpr, pluralize, roundMoney } from '@/lib/format';
import { useAuth } from '@/lib/auth';
import { useCart, type CartLine } from '@/store/CartContext';
import { useSaved } from '@/store/SavedContext';
import { useSettings } from '@/store/SettingsContext';
import type { KhataStatement } from '@/lib/types';

export default function CartPage() {
  const router = useRouter();
  const cart = useCart();
  const { retailer } = useAuth();
  const { settings } = useSettings();
  const { toast } = useToast();
  const [refreshing, setRefreshing] = useState(false);
  const [khata, setKhata] = useState<KhataStatement | null>(null);
  const [syncing, setSyncing] = useState(false);

  const refreshAll = useCallback(
    async (mode: 'focus' | 'manual') => {
      if (!cart.hydrated) return;
      if (mode === 'manual') setRefreshing(true);
      else setSyncing(true);
      try {
        const [notices, khataRes] = await Promise.all([
          cart.refreshFromServer(),
          getKhata({ take: 1 }).catch(() => null),
        ]);
        setKhata(khataRes);
        if (notices.length) {
          toast(notices[0], 'info');
          if (notices.length > 1) {
            toast(`${notices.length - 1} more cart ${pluralize(notices.length - 1, 'change')} applied.`, 'info');
          }
        }
      } finally {
        setRefreshing(false);
        setSyncing(false);
      }
    },
    // Refresh only depends on stable helpers from the cart context.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cart.hydrated, cart.refreshFromServer, toast],
  );

  useEffect(() => {
    void refreshAll('focus');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSetQty = (line: CartLine, next: number) => {
    const result = cart.setQty(line.product.id, next);
    if (result.message) toast(result.message, 'info');
  };

  const handleRemove = (line: CartLine) => {
    cart.removeItem(line.product.id);
    toast(`Removed ${line.product.name} from cart.`, 'info');
  };

  if (!cart.hydrated) return <LoadingState label="Loading your cart…" />;

  if (cart.lines.length === 0) {
    return (
      <div>
        <ScreenTitle title="Cart" />
        <EmptyState
          icon="cart"
          title="Your cart is empty"
          message="Browse the catalogue and add products you need for your shop. Your cart is saved on this device."
          actionLabel="Browse products"
          onAction={() => router.push('/catalog')}
        />
        <SavedForLater />
      </div>
    );
  }

  const subtotal = cart.subtotal;
  const deliveryCharge = subtotal >= settings.freeDeliveryAbove ? 0 : settings.deliveryCharge;
  const total = roundMoney(subtotal + deliveryCharge);
  const belowMinimum = subtotal < settings.minOrderValue;
  const shortfall = roundMoney(Math.max(0, settings.minOrderValue - subtotal));

  const availableCredit = khata
    ? khata.availableCredit
    : retailer
      ? roundMoney(Math.max(0, retailer.creditLimit - retailer.outstanding))
      : 0;
  const creditLimit = khata ? khata.creditLimit : (retailer?.creditLimit ?? 0);
  const creditShort = total > availableCredit;

  const invalidLine = cart.lines.find((l) => l.product.stockQty < l.product.moq);
  const canCheckout = !belowMinimum && !invalidLine;
  const missingForFree = roundMoney(Math.max(0, settings.freeDeliveryAbove - subtotal));

  return (
    <div className="mx-auto max-w-3xl">
      <ScreenTitle
        title="Cart"
        subtitle={`${cart.lineCount} ${pluralize(cart.lineCount, 'product')} · ${cart.totalQty} ${pluralize(cart.totalQty, 'unit')}`}
        right={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void refreshAll('manual');
              }}
              disabled={refreshing}
              aria-label="Refresh cart"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[13px] font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-60"
            >
              <Icon name="refresh" className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{refreshing ? 'Refreshing…' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                cart.clear();
                toast('Cart cleared.', 'info');
              }}
              className="rounded px-1 py-1 text-[13px] font-bold text-danger transition hover:text-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
            >
              Clear
            </button>
          </div>
        }
      />

      {syncing && <p className="mb-2 text-xs text-muted">Checking latest stock…</p>}

      {invalidLine && (
        <Notice
          tone="error"
          title="Some items can no longer be ordered"
          message={`${invalidLine.product.name} is below its minimum order quantity. Remove it to continue.`}
          className="mb-3"
        />
      )}

      <div className="space-y-3">
        {cart.lines.map((line) => {
          const { product } = line;
          const lineTotal = roundMoney(product.price * line.qty);
          const low = product.stockQty <= product.lowStockThreshold;
          return (
            <Card key={product.id}>
              <div className="p-4">
                <div className="flex items-start gap-3">
                  <Link href={`/products/${product.id}`} aria-label={`View ${product.name}`} className="rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40">
                    <ProductImage uri={product.imageUrl} size={64} />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link href={`/products/${product.id}`} className="block rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40">
                      <h2 className="line-clamp-2 text-[15px] font-semibold leading-5 text-ink hover:text-brand">
                        {product.name}
                      </h2>
                    </Link>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {formatNpr(product.price)} per {product.unit}
                      {product.moq > 1 ? ` · MOQ ${product.moq}` : ''}
                    </p>
                    {low && (
                      <p className="mt-0.5 text-xs font-semibold text-warn">
                        Only {product.stockQty} {product.unit} left
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${product.name}`}
                    onClick={() => handleRemove(line)}
                    className="-mr-1 -mt-1 rounded-lg p-2 text-danger transition hover:bg-danger-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                  >
                    <Icon name="trash" className="h-5 w-5" />
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
                  <QtyStepper
                    value={line.qty}
                    min={product.moq}
                    max={product.stockQty}
                    onChange={(next) => handleSetQty(line, next)}
                    accessibilityLabel={`${product.name} quantity`}
                  />
                  <div className="text-right">
                    <p className="text-xs text-muted">Line total</p>
                    <p className="num text-base font-bold text-ink">{formatNpr(lineTotal)}</p>
                  </div>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      <div className="mt-3 space-y-3">
        {belowMinimum ? (
          <Notice
            tone="warn"
            icon="information"
            title="Minimum order not met"
            message={`Minimum order value is ${formatNpr(settings.minOrderValue)}. Add ${formatNpr(shortfall)} more to place the order.`}
          />
        ) : null}

        {creditShort ? (
          <Notice
            tone="warn"
            icon="card"
            title="Credit may not cover this order"
            message={`You can order up to ${formatNpr(availableCredit)} on credit. This order is ${formatNpr(total)} — choose Cash on Delivery at checkout, or pay your khata first.`}
          />
        ) : (
          <Notice
            tone="info"
            icon="card"
            message={`Khata credit: ${formatNpr(availableCredit)} available of ${formatNpr(creditLimit)} limit.`}
          />
        )}

        <Card>
          <div className="p-4">
            <SectionHeader title="Order summary" />
            <KeyValue label="Subtotal" value={formatNpr(subtotal)} />
            <KeyValue
              label="Delivery estimate"
              value={deliveryCharge === 0 ? 'FREE' : formatNpr(deliveryCharge)}
              tone={deliveryCharge === 0 ? 'text-success' : undefined}
            />
            {deliveryCharge > 0 && (
              <p className="mb-1 mt-1 text-xs text-muted">
                Add {formatNpr(missingForFree)} more for free delivery (orders above {formatNpr(settings.freeDeliveryAbove)}).
              </p>
            )}
            <hr className="my-2 border-slate-200" />
            <KeyValue label="Total (estimated)" value={formatNpr(total)} strong />
            <p className="mt-1 text-xs leading-4 text-muted">
              Delivery is confirmed when the office approves your order. Final totals are rechecked on the server.
            </p>
          </div>
        </Card>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm text-ink">Total</span>
            <span className="num text-base font-bold text-ink">{formatNpr(total)}</span>
          </div>
          <Button
            size="md"
            fullWidth
            disabled={!canCheckout}
            iconRight={canCheckout ? 'arrowForward' : undefined}
            onClick={() => router.push('/checkout')}
          >
            {belowMinimum ? `Add ${formatNpr(shortfall)} more to order` : 'Proceed to checkout'}
          </Button>
        </div>

        <SavedForLater />
      </div>
    </div>
  );
}

/** Products kept for later from the product page; independent of the current cart. */
function SavedForLater() {
  const saved = useSaved();
  const cart = useCart();
  const { toast } = useToast();

  if (!saved.hydrated || saved.items.length === 0) return null;

  return (
    <div className="mt-6">
      <SectionHeader title="Saved for later" subtitle="Kept for your next order" />
      <div className="mt-3 space-y-3">
        {saved.items.map((product) => {
          const out = product.stockQty < product.moq;
          return (
            <Card key={product.id}>
              <div className="flex items-start gap-3 p-3">
                <ProductImage uri={product.imageUrl} size={48} />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-semibold text-ink">{product.name}</p>
                  <p className="truncate text-xs text-muted">
                    {formatNpr(product.price)} per {product.unit}
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={out ? undefined : 'cart'}
                    className="mt-2"
                    disabled={out}
                    onClick={() => {
                      const result = cart.addItem(product, product.moq);
                      if (result.ok) saved.remove(product.id);
                      toast(
                        result.ok
                          ? `Moved ${product.name} to your cart.`
                          : result.message ?? 'Could not add this product to the cart.',
                        result.ok ? 'success' : 'error',
                      );
                    }}
                  >
                    {out ? 'Out of stock' : 'Move to cart'}
                  </Button>
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${product.name} from saved items`}
                  onClick={() => {
                    saved.remove(product.id);
                    toast('Removed from saved items.', 'info');
                  }}
                  className="rounded p-1 text-slate-400 transition hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                >
                  <Icon name="close" className="h-4 w-4" />
                </button>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
