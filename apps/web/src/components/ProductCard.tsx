'use client';

import { formatNpr } from '@/lib/format';
import { stockInfo } from '@/lib/cart';
import { useCart } from '@/store/CartContext';
import type { Product } from '@/lib/types';
import { cx } from '@/lib/format';
import { ProductImage } from './ProductImage';
import { QtyStepper } from './QtyStepper';
import { Badge, Button } from './ui';

interface ProductCardProps {
  product: Product;
  onPress: () => void;
  /** Called when adding/changing quantity produces a message worth surfacing. */
  onNotice?: (message: string) => void;
}

/** Product row used in category lists and search results. */
export function ProductCard({ product, onPress, onNotice }: ProductCardProps) {
  const cart = useCart();
  const stock = stockInfo(product);
  const inCart = cart.qtyOf(product.id);
  const unavailable = !stock.orderable;

  const handleAdd = () => {
    const result = cart.addItem(product, product.moq);
    if (result.message) onNotice?.(result.message);
  };

  const meta = [product.brand, product.category?.name].filter(Boolean).join(' · ') || product.sku;

  return (
    <article
      className={cx(
        'card flex gap-3 p-4 transition hover:border-slate-300',
        unavailable && 'opacity-[0.82]',
      )}
    >
      <button
        type="button"
        onClick={onPress}
        aria-label={`View ${product.name}`}
        className="self-start rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
      >
        <ProductImage uri={product.imageUrl} size={68} />
      </button>

      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={onPress}
          className="block max-w-full rounded text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
        >
          <h3 className="line-clamp-2 text-[15px] font-semibold leading-5 text-ink hover:text-brand">
            {product.name}
          </h3>
        </button>
        <p className="mt-0.5 truncate text-xs leading-4 text-muted">{meta}</p>

        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="num truncate text-[15px] font-semibold leading-5 text-ink">
              {formatNpr(product.price)}
            </p>
            <p className="truncate text-xs leading-4 text-muted">
              per {product.unit}
              {product.moq > 1 ? ` · MOQ ${product.moq}` : ''}
            </p>
          </div>

          {inCart > 0 ? (
            <QtyStepper
              size="sm"
              value={inCart}
              min={product.moq}
              max={product.stockQty}
              onChange={(next) => {
                const result = cart.setQty(product.id, next);
                if (result.message) onNotice?.(result.message);
              }}
              accessibilityLabel={`${product.name} quantity`}
            />
          ) : (
            <Button
              size="sm"
              icon="plus"
              onClick={handleAdd}
              disabled={unavailable}
              aria-label={`Add ${product.name} to cart`}
              className="min-w-[76px]"
            >
              Add
            </Button>
          )}
        </div>

        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <Badge label={stock.label} bg={stock.bg} fg={stock.fg} size="sm" />
          {product.isFeatured && (
            <Badge label="Featured" bg="bg-navy-50" fg="text-navy" size="sm" icon="star" />
          )}
        </div>
      </div>
    </article>
  );
}
