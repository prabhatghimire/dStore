'use client';

import { useState } from 'react';
import { ProductImage } from '@/components/ProductImage';
import { QtyStepper } from '@/components/QtyStepper';
import { Icon } from '@/components/icons';
import { useToast } from '@/components/Toast';
import { Button, Card, EmptyState, Input, Notice, PageHeader, SectionHeader } from '@/components/ui';
import { capture } from '@/lib/analytics';
import { errorMessage, listProducts } from '@/lib/api';
import { formatNpr, pluralize } from '@/lib/format';
import { findExactProduct, mergeQuickLine, quickQty, type QuickLine } from '@/lib/quickOrder';
import { useCart } from '@/store/CartContext';

/** Builds a cart from product codes — fast for shops working from a supplier list. */
export default function QuickOrderPage() {
  const cart = useCart();
  const { toast } = useToast();
  const [code, setCode] = useState('');
  const [qtyText, setQtyText] = useState('');
  const [lines, setLines] = useState<QuickLine[]>([]);
  const [looking, setLooking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAdd = async () => {
    const clean = code.trim();
    if (!clean) {
      setError('Enter a product code.');
      return;
    }
    if (looking) return;
    setLooking(true);
    setError(null);
    try {
      const res = await listProducts({ search: clean, take: 20 });
      const product = findExactProduct(res.items, clean);
      if (!product) {
        setError(`No product found with code “${clean}”. Check the code on the product pack.`);
        return;
      }
      const check = quickQty(product, qtyText.trim() ? Number(qtyText) : product.moq);
      if (!check.ok) {
        setError(check.message ?? 'This product cannot be ordered right now.');
        return;
      }
      setLines((prev) => mergeQuickLine(prev, product, check.qty));
      if (check.message) toast(check.message, 'info');
      else toast(`Added ${product.name} to the list.`, 'success');
      setCode('');
      setQtyText('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLooking(false);
    }
  };

  const addAllToCart = () => {
    if (lines.length === 0) return;
    let added = 0;
    for (const line of lines) {
      const result = cart.addItem(line.product, line.qty);
      if (result.ok) added += 1;
      else toast(result.message ?? `Could not add ${line.product.name}.`, 'error');
    }
    if (added > 0) {
      capture('quick_order_added', { products: added });
      toast(`Added ${added} ${pluralize(added, 'product')} to your cart.`, 'success');
      setLines([]);
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Quick order" subtitle="Build a cart from product codes" />

      <Notice
        tone="info"
        icon="information"
        message="Type the code on the product pack, set a quantity and add it to the list. Add as many lines as you need, then send them all to the cart."
        className="mb-4"
      />

      <Card className="mb-4">
        <div className="space-y-3 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Product code"
              leftIcon="keypad"
              placeholder="e.g. SKU-001"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                if (error) setError(null);
              }}
              autoCapitalize="characters"
              autoCorrect="off"
              disabled={looking}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleAdd();
              }}
            />
            <Input
              label="Quantity"
              leftIcon="box"
              placeholder="Minimum order"
              value={qtyText}
              onChange={(e) => setQtyText(e.target.value)}
              inputMode="numeric"
              maxLength={6}
              disabled={looking}
              hint="Leave blank to use the minimum order quantity."
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleAdd();
              }}
            />
          </div>
          <Button
            icon="addCircle"
            loading={looking}
            disabled={looking}
            onClick={() => {
              void handleAdd();
            }}
          >
            {looking ? 'Looking up…' : 'Add to list'}
          </Button>
        </div>
      </Card>

      {error && <Notice tone="error" message={error} onDismiss={() => setError(null)} className="mb-4" />}

      <SectionHeader
        title={`Your list${lines.length ? ` (${lines.length})` : ''}`}
        subtitle="Nothing is ordered until you send the list to your cart"
      />

      {lines.length === 0 ? (
        <EmptyState
          icon="products"
          title="Nothing on the list yet"
          message="Enter a product code above to start a quick order."
        />
      ) : (
        <div className="mt-3 space-y-3">
          {lines.map((line) => (
            <Card key={line.product.id}>
              <div className="p-3">
                <div className="flex items-start gap-3">
                  <ProductImage uri={line.product.imageUrl} size={48} />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-semibold text-ink">{line.product.name}</p>
                    <p className="truncate text-xs text-muted">
                      {line.product.sku} · {formatNpr(line.product.price)} per {line.product.unit}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${line.product.name} from the list`}
                    onClick={() => setLines((prev) => prev.filter((l) => l.product.id !== line.product.id))}
                    className="rounded p-1 text-danger transition hover:bg-danger-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                  >
                    <Icon name="trash" className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
                  <QtyStepper
                    value={line.qty}
                    min={line.product.moq}
                    max={line.product.stockQty}
                    onChange={(next) => setLines((prev) => mergeQuickLine(prev, line.product, next))}
                    accessibilityLabel={`${line.product.name} quantity`}
                  />
                  <span className="num text-sm font-semibold text-ink">
                    {formatNpr(line.product.price * line.qty)}
                  </span>
                </div>
              </div>
            </Card>
          ))}

          <Button size="md" fullWidth icon="cart" onClick={addAllToCart}>
            Add {lines.length} {pluralize(lines.length, 'product')} to cart
          </Button>
        </div>
      )}
    </div>
  );
}
