'use client';

import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@/components/icons';
import { ProductImage } from '@/components/ProductImage';
import { QtyStepper } from '@/components/QtyStepper';
import { useToast } from '@/components/Toast';
import { Badge, Button, Card, ErrorState, KeyValue, LoadingState, Notice, SectionHeader } from '@/components/ui';
import { capture } from '@/lib/analytics';
import { getProduct, isApiError } from '@/lib/api';
import { maxQtyFor, minQtyFor, stockInfo } from '@/lib/cart';
import { formatNpr } from '@/lib/format';
import { useCart } from '@/store/CartContext';
import { useRecent } from '@/store/RecentContext';
import { useSaved } from '@/store/SavedContext';
import type { Product } from '@/lib/types';

export default function ProductDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const productId = String(params.id);
  const cart = useCart();
  const savedList = useSaved();
  const { remember: rememberProduct } = useRecent();
  const { toast } = useToast();

  const [product, setProduct] = useState<Product | null>(null);
  const [qty, setQty] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      const fresh = await getProduct(productId);
      setProduct(fresh);
      cart.syncProducts([fresh]);
      rememberProduct(fresh);
      capture('product_viewed', {
        product_id: fresh.id,
        category_id: fresh.categoryId,
        price: fresh.price,
        in_stock: fresh.stockQty >= fresh.moq,
      });
      const min = minQtyFor(fresh);
      const max = maxQtyFor(fresh);
      setQty(fresh.stockQty >= min ? min : Math.max(1, Math.min(min, max)));
    } catch (err) {
      if (isApiError(err) && err.status === 404) {
        setNotFound(true);
      } else {
        setError(err instanceof Error ? err.message : 'Something went wrong.');
      }
    } finally {
      setLoading(false);
    }
    // Cart helpers are stable; productId is the only trigger we want.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <LoadingState label="Loading product…" />;

  if (notFound) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
        <Icon name="cube" className="h-10 w-10 text-muted" />
        <h1 className="mt-3 text-base font-bold text-ink">This product is no longer available</h1>
        <p className="mt-1 text-sm leading-5 text-muted">
          It may have been removed from the catalogue. Go back to see what is in stock.
        </p>
        <Button variant="secondary" className="mt-4 min-w-[160px]" icon="back" onClick={() => router.back()}>
          Go back
        </Button>
      </div>
    );
  }

  if (error || !product) {
    return <ErrorState title="Couldn't load this product" message={error ?? 'Something went wrong.'} onRetry={load} />;
  }

  const stock = stockInfo(product);
  const min = minQtyFor(product);
  const max = maxQtyFor(product);
  const inCart = cart.qtyOf(product.id);
  const saved = savedList.isSaved(product.id);
  const orderable = stock.orderable;
  const unit = product.unit;
  const lineTotal = product.price * qty;
  const hasDiscount = product.mrp != null && product.mrp > product.price;

  const handleAdd = () => {
    const result = cart.addItem(product, qty);
    if (!result.ok) {
      toast(result.message ?? 'Could not add this product to the cart.', 'error');
      return;
    }
    if (result.message) toast(result.message, 'info');
    else toast(`Added ${qty} ${unit} of ${product.name} to cart.`, 'success');
  };

  return (
    <div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:items-start">
        <div className="lg:sticky lg:top-20">
          <ProductImage uri={product.imageUrl} width="100%" height={300} rounded={12} iconSize={72} className="lg:h-[380px]" />
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge label={stock.label} bg={stock.bg} fg={stock.fg} size="sm" />
            {product.isFeatured && <Badge label="Featured" bg="bg-brand-50" fg="text-brand" size="sm" icon="star" />}
          </div>

          <h1 className="mt-3 text-[22px] font-bold leading-tight text-ink">{product.name}</h1>
          <p className="mt-0.5 text-sm text-muted">
            {[product.brand, product.category?.name].filter(Boolean).join(' · ') || 'dStore catalogue'}
          </p>

          <div className="mt-3 flex flex-wrap items-baseline gap-2">
            <span className="num text-2xl font-extrabold text-ink">{formatNpr(product.price)}</span>
            <span className="text-sm text-muted">per {unit}</span>
            {hasDiscount && (
              <span className="num text-sm text-muted line-through">{formatNpr(product.mrp as number)}</span>
            )}
          </div>
          {hasDiscount && (
            <p className="mt-0.5 text-xs font-semibold text-success">
              You save {formatNpr((product.mrp as number) - product.price)} per {unit}
            </p>
          )}

          {!orderable ? (
            <Notice
              tone="error"
              icon="alertCircle"
              message={
                product.stockQty <= 0
                  ? 'This product is out of stock. Check back after the next supply arrives.'
                  : `Only ${product.stockQty} ${unit} left — below the minimum order of ${product.moq}. It cannot be ordered right now.`
              }
              className="mt-4"
            />
          ) : stock.level === 'low' ? (
            <Notice
              tone="warn"
              icon="hourglass"
              title="Low stock"
              message={`Only ${product.stockQty} ${unit} left with the office. Order soon to secure your stock.`}
              className="mt-4"
            />
          ) : null}

          <Card className="mt-4">
            <div className="p-4">
              <SectionHeader title="Order quantity" subtitle={`Minimum order ${product.moq} ${unit}`} />
              {orderable ? (
                <div className="flex flex-wrap items-center gap-4">
                  <QtyStepper
                    value={qty}
                    min={min}
                    max={max}
                    onChange={setQty}
                    accessibilityLabel={`${product.name} quantity`}
                  />
                  <div className="ml-auto text-right">
                    <p className="text-xs text-muted">Line total</p>
                    <p className="num mt-0.5 text-base font-bold text-ink">{formatNpr(lineTotal)}</p>
                    <p className="text-xs text-muted">
                      {qty} {unit} × {formatNpr(product.price)}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted">Ordering is disabled while this product is unavailable.</p>
              )}
              {orderable && (
                <p className="mt-3 text-xs text-muted">
                  {product.stockQty} {unit} available at the office
                  {max > min ? ` · up to ${max} per order` : ''}
                </p>
              )}
            </div>
          </Card>

          <Card className="mt-3">
            <div className="p-4">
              <SectionHeader title="Product details" />
              <KeyValue label="Unit" value={product.unit} />
              <KeyValue label="Minimum order" value={`${product.moq} ${product.unit}`} />
              <KeyValue label="Code" value={product.sku} />
              {product.brand && <KeyValue label="Brand" value={product.brand} />}
              {product.category && <KeyValue label="Category" value={product.category.name} />}
            </div>
          </Card>

          {product.description && (
            <Card className="mt-3">
              <div className="p-4">
                <SectionHeader title="Description" />
                <p className="text-sm leading-[21px] text-ink">{product.description}</p>
              </div>
            </Card>
          )}

          <div className="mt-5 border-t border-slate-200 pt-4">
            {inCart > 0 && (
              <div className="mb-2 flex items-center justify-center gap-1.5">
                <Icon name="cart" className="h-4 w-4 text-success" />
                <p className="text-xs font-bold text-success">
                  {inCart} {unit} already in your cart
                </p>
              </div>
            )}
            <Button
              size="md"
              fullWidth
              icon={orderable ? 'cart' : undefined}
              disabled={!orderable}
              onClick={handleAdd}
            >
              {!orderable
                ? product.stockQty <= 0
                  ? 'Out of stock'
                  : 'Not orderable right now'
                : `Add to cart · ${formatNpr(lineTotal)}`}
            </Button>
            {inCart > 0 && (
              <Button variant="secondary" size="md" fullWidth className="mt-2" icon="cart" onClick={() => router.push('/cart')}>
                Go to cart
              </Button>
            )}
            <Button
              variant="secondary"
              size="md"
              fullWidth
              className="mt-2"
              icon="heart"
              onClick={() => {
                savedList.toggle(product);
                capture('saved_item_toggled', { product_id: product.id, saved: !saved });
                toast(saved ? `Removed ${product.name} from saved items.` : `Saved ${product.name} for later.`, 'info');
              }}
            >
              {saved ? 'Saved for later' : 'Save for later'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
