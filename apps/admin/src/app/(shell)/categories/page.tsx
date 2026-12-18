'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useToast } from '@/components/Toast';
import {
  ActivePill,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  InlineError,
  Modal,
  PageHeader,
  TableSkeleton,
  Toggle,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatNumber } from '@/lib/format';
import { useResource } from '@/lib/hooks';
import type { Category, CategoryList } from '@/lib/types';

export default function CategoriesPage() {
  const { success } = useToast();
  const { data, loading, error, reload } = useResource<CategoryList>(
    () => api.get<CategoryList>('/categories', { includeInactive: true }),
    [],
  );

  // Create form
  const [name, setName] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [sortOrder, setSortOrder] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Edit modal
  const [editing, setEditing] = useState<Category | null>(null);
  const [editName, setEditName] = useState('');
  const [editImageUrl, setEditImageUrl] = useState('');
  const [editSortOrder, setEditSortOrder] = useState('');
  const [editActive, setEditActive] = useState(true);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Deactivate confirm
  const [deactivating, setDeactivating] = useState<Category | null>(null);
  const [deactivateError, setDeactivateError] = useState<string | null>(null);
  const [busyDeactivate, setBusyDeactivate] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  async function createCategory(e: React.FormEvent) {
    e.preventDefault();
    if (creating) return;
    if (!name.trim()) {
      setCreateError('Category name is required.');
      return;
    }
    if (sortOrder.trim() && (!Number.isInteger(Number(sortOrder)) || Number(sortOrder) < 0)) {
      setCreateError('Sort order must be zero or a positive whole number.');
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      const created = await api.post<Category>('/categories', {
        name: name.trim(),
        ...(imageUrl.trim() ? { imageUrl: imageUrl.trim() } : {}),
        ...(sortOrder.trim() ? { sortOrder: Number(sortOrder) } : {}),
      });
      success(`Category "${created.name}" was created.`);
      setName('');
      setImageUrl('');
      setSortOrder('');
      reload();
    } catch (err) {
      setCreateError(errorMessage(err));
    } finally {
      setCreating(false);
    }
  }

  function openEdit(c: Category) {
    setEditing(c);
    setEditName(c.name);
    setEditImageUrl(c.imageUrl ?? '');
    setEditSortOrder(String(c.sortOrder));
    setEditActive(c.isActive);
    setEditError(null);
    setSavingEdit(false);
  }

  async function saveEdit(e?: React.FormEvent) {
    e?.preventDefault();
    if (!editing || savingEdit) return;
    if (!editName.trim()) {
      setEditError('Category name is required.');
      return;
    }
    if (!Number.isInteger(Number(editSortOrder)) || Number(editSortOrder) < 0) {
      setEditError('Sort order must be zero or a positive whole number.');
      return;
    }
    setSavingEdit(true);
    setEditError(null);
    try {
      await api.patch<Category>(`/categories/${editing.id}`, {
        name: editName.trim(),
        imageUrl: editImageUrl.trim(),
        sortOrder: Number(editSortOrder),
        isActive: editActive,
      });
      success(`Category "${editName.trim()}" was saved.`);
      setEditing(null);
      reload();
    } catch (err) {
      setEditError(errorMessage(err));
      setSavingEdit(false);
    }
  }

  async function toggleActive(c: Category) {
    if (togglingId) return;
    setTogglingId(c.id);
    try {
      if (c.isActive) {
        setDeactivateError(null);
        setDeactivating(c);
      } else {
        await api.patch<Category>(`/categories/${c.id}`, { isActive: true });
        success(`Category "${c.name}" was activated.`);
        reload();
      }
    } catch (err) {
      setDeactivateError(errorMessage(err));
      setDeactivating(c);
    } finally {
      setTogglingId(null);
    }
  }

  async function confirmDeactivate() {
    if (!deactivating || busyDeactivate) return;
    setBusyDeactivate(true);
    setDeactivateError(null);
    try {
      await api.delete<Category>(`/categories/${deactivating.id}`);
      success(`Category "${deactivating.name}" was deactivated.`);
      setDeactivating(null);
      reload();
    } catch (err) {
      setDeactivateError(errorMessage(err));
    } finally {
      setBusyDeactivate(false);
    }
  }

  return (
    <>
      <PageHeader
        back={{ href: '/products', label: 'Back to products' }}
        title="Categories"
        subtitle="Group products so retailers can browse the catalogue easily"
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card title="Add a category" subtitle="New categories appear in the app right away">
          <form onSubmit={createCategory} className="space-y-4 px-4 py-4 sm:px-5" noValidate>
            <Field label="Category name" required>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setCreateError(null);
                }}
                maxLength={80}
                className="input"
                placeholder="e.g. Cooking Oil"
                disabled={creating}
              />
            </Field>

            <Field label="Image URL" hint="Optional — shown as the category tile image">
              <input
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                maxLength={500}
                className="input"
                placeholder="https://…"
                disabled={creating}
              />
            </Field>

            <Field label="Sort order" hint="Lower numbers appear first (default 0)">
              <input
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="input num"
                placeholder="0"
                disabled={creating}
              />
            </Field>

            <InlineError message={createError} />

            <Button type="submit" loading={creating} className="w-full">
              Add category
            </Button>
          </form>
        </Card>

        <Card
          title="All categories"
          subtitle={data ? `${formatNumber(data.total)} categor${data.total === 1 ? 'y' : 'ies'}` : undefined}
          className="lg:col-span-2"
          bodyClassName=""
        >
          {error && !data ? (
            <ErrorState message={error} onRetry={reload} />
          ) : loading && !data ? (
            <TableSkeleton rows={5} cols={5} />
          ) : !data || data.items.length === 0 ? (
            <EmptyState
              icon="categories"
              title="No categories yet"
              description="Create your first category using the form on the left."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Category</th>
                    <th className="text-right">Order</th>
                    <th className="text-right">Products</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          {c.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={c.imageUrl}
                              alt=""
                              className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 object-cover"
                            />
                          ) : (
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold uppercase text-slate-500">
                              {c.name.slice(0, 2)}
                            </span>
                          )}
                          <div>
                            <span className="block font-semibold text-ink">{c.name}</span>
                            <span className="num block text-xs text-muted">/{c.slug}</span>
                          </div>
                        </div>
                      </td>
                      <td className="num text-right text-slate-600">{c.sortOrder}</td>
                      <td className="num text-right">
                        <Link
                          href={`/products?categoryId=${c.id}`}
                          className="link text-sm"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {formatNumber(c.productCount)}
                        </Link>
                      </td>
                      <td>
                        <ActivePill active={c.isActive} />
                      </td>
                      <td>
                        <div className="flex items-center justify-end gap-1.5">
                          <Button size="xs" variant="secondary" onClick={() => openEdit(c)}>
                            Edit
                          </Button>
                          <Button
                            size="xs"
                            variant="secondary"
                            loading={togglingId === c.id}
                            className={
                              c.isActive
                                ? '!border-danger/30 !text-danger hover:!bg-danger-50'
                                : '!border-success/30 !text-success hover:!bg-success-50'
                            }
                            onClick={() => toggleActive(c)}
                          >
                            {c.isActive ? 'Deactivate' : 'Activate'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={editing !== null}
        title={`Edit category${editing ? ` — ${editing.name}` : ''}`}
        onClose={() => {
          if (!savingEdit) setEditing(null);
        }}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)} disabled={savingEdit}>
              Cancel
            </Button>
            <Button loading={savingEdit} onClick={() => saveEdit()} disabled={!editing}>
              Save changes
            </Button>
          </>
        }
      >
        <form onSubmit={saveEdit} className="space-y-4" noValidate>
          <Field label="Category name" required>
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              maxLength={80}
              className="input"
              disabled={savingEdit}
              autoFocus
            />
          </Field>
          <Field label="Image URL">
            <input
              type="url"
              value={editImageUrl}
              onChange={(e) => setEditImageUrl(e.target.value)}
              maxLength={500}
              className="input"
              placeholder="https://…"
              disabled={savingEdit}
            />
          </Field>
          <Field label="Sort order" hint="Lower numbers appear first">
            <input
              type="number"
              min="0"
              step="1"
              inputMode="numeric"
              value={editSortOrder}
              onChange={(e) => setEditSortOrder(e.target.value)}
              className="input num"
              disabled={savingEdit}
            />
          </Field>
          <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3.5 py-3">
            <div>
              <p className="text-sm font-medium text-ink">Active</p>
              <p className="text-xs text-muted">Inactive categories are hidden from retailers.</p>
            </div>
            <Toggle
              checked={editActive}
              onChange={setEditActive}
              disabled={savingEdit}
              label="Category active"
            />
          </div>
          <InlineError message={editError} />
        </form>
      </Modal>

      <Modal
        open={deactivating !== null}
        title={`Deactivate ${deactivating?.name ?? 'category'}?`}
        onClose={() => {
          if (!busyDeactivate) setDeactivating(null);
        }}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setDeactivating(null);
                setDeactivateError(null);
              }}
              disabled={busyDeactivate}
            >
              Keep active
            </Button>
            <Button variant="danger" loading={busyDeactivate} onClick={confirmDeactivate}>
              Deactivate category
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-slate-700">
          <p>
            Retailers will no longer see this category. Products in the category keep their records and can be
            moved to another category later.
          </p>
          <p className="rounded-lg border border-amber-200 bg-warn-50 px-3.5 py-2.5 text-sm text-slate-700">
            A category that still has active products cannot be deactivated. Move or deactivate those products
            first.
          </p>
          <InlineError message={deactivateError} />
        </div>
      </Modal>
    </>
  );
}
