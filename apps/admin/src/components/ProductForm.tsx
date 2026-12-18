'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { useResource } from '@/lib/hooks';
import type { CategoryList, Product } from '@/lib/types';
import { useToast } from './Toast';
import { Button, Card, Field, InlineError, Toggle } from './ui';

interface FormState {
  sku: string;
  name: string;
  categoryId: string;
  brand: string;
  unit: string;
  price: string;
  mrp: string;
  moq: string;
  stockQty: string;
  lowStockThreshold: string;
  description: string;
  imageUrl: string;
  isFeatured: boolean;
  isActive: boolean;
}

function initialState(product?: Product): FormState {
  return {
    sku: product?.sku ?? '',
    name: product?.name ?? '',
    categoryId: product?.categoryId ?? '',
    brand: product?.brand ?? '',
    unit: product?.unit ?? '',
    price: product ? String(product.price) : '',
    mrp: product?.mrp != null ? String(product.mrp) : '',
    moq: product ? String(product.moq) : '1',
    stockQty: product ? String(product.stockQty) : '0',
    lowStockThreshold: product ? String(product.lowStockThreshold) : '5',
    description: product?.description ?? '',
    imageUrl: product?.imageUrl ?? '',
    isFeatured: product?.isFeatured ?? false,
    isActive: product?.isActive ?? true,
  };
}

function validate(form: FormState, isCreate: boolean): string | null {
  if (!form.sku.trim()) return 'SKU is required.';
  if (!form.name.trim()) return 'Product name is required.';
  if (!form.categoryId) return 'Choose a category.';
  if (!form.unit.trim()) return 'Selling unit is required (e.g. bag 25kg).';
  const price = Number(form.price);
  if (!Number.isFinite(price) || price <= 0) return 'Price must be greater than zero.';
  if (form.mrp.trim()) {
    const mrp = Number(form.mrp);
    if (!Number.isFinite(mrp) || mrp < 0) return 'MRP must be a valid amount.';
    if (mrp > 0 && mrp < price) return 'MRP should not be lower than the selling price.';
  }
  const moq = Number(form.moq);
  if (!Number.isInteger(moq) || moq < 1) return 'Minimum order quantity must be at least 1.';
  if (isCreate) {
    const stock = Number(form.stockQty);
    if (!Number.isInteger(stock) || stock < 0) return 'Opening stock must be zero or more.';
  }
  const threshold = Number(form.lowStockThreshold);
  if (!Number.isInteger(threshold) || threshold < 0) return 'Low stock threshold must be zero or more.';
  return null;
}

export function ProductForm({ product }: { product?: Product }) {
  const router = useRouter();
  const { success } = useToast();
  const isCreate = !product;
  const [form, setForm] = useState<FormState>(() => initialState(product));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const { data: categories, loading: categoriesLoading } = useResource<CategoryList>(
    () => api.get<CategoryList>('/categories', { includeInactive: true }),
    [],
  );

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    const problem = validate(form, isCreate);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError(null);

    const base = {
      sku: form.sku.trim(),
      name: form.name.trim(),
      categoryId: form.categoryId,
      unit: form.unit.trim(),
      price: Number(form.price),
      moq: Number(form.moq),
      lowStockThreshold: Number(form.lowStockThreshold),
      isFeatured: form.isFeatured,
      ...(form.brand.trim() ? { brand: form.brand.trim() } : {}),
      ...(form.description.trim() ? { description: form.description.trim() } : {}),
      ...(form.imageUrl.trim() ? { imageUrl: form.imageUrl.trim() } : {}),
    };

    try {
      if (isCreate) {
        const created = await api.post<Product>('/products', {
          ...base,
          stockQty: Number(form.stockQty),
          ...(form.mrp.trim() ? { mrp: Number(form.mrp) } : {}),
        });
        success(`${created.name} was added to the catalog.`);
        router.push(`/products/${created.id}`);
      } else {
        const updated = await api.patch<Product>(`/products/${product.id}`, {
          ...base,
          mrp: form.mrp.trim() ? Number(form.mrp) : null,
          isActive: form.isActive,
        });
        success(`${updated.name} was saved.`);
        router.push('/products');
        router.refresh();
      }
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card title="Product details">
            <div className="grid grid-cols-1 gap-4 px-4 py-4 sm:grid-cols-2 sm:px-5">
              <Field label="SKU" required hint="Unique code used on invoices, e.g. RICE-25">
                <input
                  type="text"
                  value={form.sku}
                  onChange={(e) => set('sku', e.target.value)}
                  maxLength={40}
                  className="input font-mono text-[13px]"
                  disabled={saving}
                  placeholder="RICE-25"
                />
              </Field>

              <Field label="Category" required>
                <select
                  value={form.categoryId}
                  onChange={(e) => set('categoryId', e.target.value)}
                  className="input"
                  disabled={saving || categoriesLoading}
                >
                  <option value="">{categoriesLoading ? 'Loading…' : 'Choose a category'}</option>
                  {categories?.items.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.isActive ? '' : ' (inactive)'}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Product name" required className="sm:col-span-2">
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => set('name', e.target.value)}
                  maxLength={160}
                  className="input"
                  disabled={saving}
                  placeholder="e.g. Basmati Rice — Sona Mansuli"
                />
              </Field>

              <Field label="Brand">
                <input
                  type="text"
                  value={form.brand}
                  onChange={(e) => set('brand', e.target.value)}
                  maxLength={80}
                  className="input"
                  disabled={saving}
                  placeholder="Optional"
                />
              </Field>

              <Field label="Selling unit" required hint="How retailers buy it, e.g. bag 25kg, ctn 30 pcs">
                <input
                  type="text"
                  value={form.unit}
                  onChange={(e) => set('unit', e.target.value)}
                  maxLength={40}
                  className="input"
                  disabled={saving}
                  placeholder="bag 25kg"
                />
              </Field>

              <Field label="Description" className="sm:col-span-2">
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => set('description', e.target.value)}
                  maxLength={1000}
                  className="input resize-none"
                  disabled={saving}
                  placeholder="Optional details shown to retailers in the app"
                />
              </Field>

              <Field label="Image URL" className="sm:col-span-2" hint="Optional — paste a hosted image link">
                <input
                  type="url"
                  value={form.imageUrl}
                  onChange={(e) => set('imageUrl', e.target.value)}
                  maxLength={500}
                  className="input"
                  disabled={saving}
                  placeholder="https://…"
                />
              </Field>
            </div>
          </Card>

          <Card title="Pricing & ordering">
            <div className="grid grid-cols-1 gap-4 px-4 py-4 sm:grid-cols-2 sm:px-5">
              <Field label="Selling price (NPR)" required>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={form.price}
                  onChange={(e) => set('price', e.target.value)}
                  className="input num"
                  disabled={saving}
                  placeholder="0.00"
                />
              </Field>

              <Field label="MRP (NPR)" hint="Optional printed maximum retail price">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={form.mrp}
                  onChange={(e) => set('mrp', e.target.value)}
                  className="input num"
                  disabled={saving}
                  placeholder="Optional"
                />
              </Field>

              <Field label="Minimum order quantity" required hint="Smallest quantity a retailer can order">
                <input
                  type="number"
                  min="1"
                  step="1"
                  inputMode="numeric"
                  value={form.moq}
                  onChange={(e) => set('moq', e.target.value)}
                  className="input num"
                  disabled={saving}
                />
              </Field>

              <Field label="Low stock alert at" required hint="Show a warning when stock reaches this level">
                <input
                  type="number"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  value={form.lowStockThreshold}
                  onChange={(e) => set('lowStockThreshold', e.target.value)}
                  className="input num"
                  disabled={saving}
                />
              </Field>

              {isCreate && (
                <Field label="Opening stock" hint="Recorded as a purchase-in movement">
                  <input
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    value={form.stockQty}
                    onChange={(e) => set('stockQty', e.target.value)}
                    className="input num"
                    disabled={saving}
                  />
                </Field>
              )}
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <Card title="Visibility">
            <div className="space-y-4 px-4 py-4 sm:px-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-ink">Featured product</p>
                  <p className="text-xs text-muted">Highlight this product on the retailer home screen.</p>
                </div>
                <Toggle
                  checked={form.isFeatured}
                  onChange={(v) => set('isFeatured', v)}
                  disabled={saving}
                  label="Featured product"
                />
              </div>

              {!isCreate && (
                <div className="flex items-start justify-between gap-3 border-t border-slate-100 pt-4">
                  <div>
                    <p className="text-sm font-medium text-ink">Active</p>
                    <p className="text-xs text-muted">
                      Inactive products are hidden from retailers but keep their history.
                    </p>
                  </div>
                  <Toggle
                    checked={form.isActive}
                    onChange={(v) => set('isActive', v)}
                    disabled={saving}
                    label="Product active"
                  />
                </div>
              )}
            </div>
          </Card>

          <Card title="Save">
            <div className="space-y-3 px-4 py-4 sm:px-5">
              <InlineError message={error} />
              <Button type="submit" loading={saving} className="w-full">
                {isCreate ? 'Create product' : 'Save changes'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                disabled={saving}
                onClick={() => router.push(isCreate ? '/products' : `/products/${product.id}`)}
              >
                Cancel
              </Button>
              {isCreate && (
                <p className="text-xs leading-relaxed text-muted">
                  After creating the product you can adjust stock and review its movement history.
                </p>
              )}
            </div>
          </Card>
        </div>
      </div>
    </form>
  );
}
