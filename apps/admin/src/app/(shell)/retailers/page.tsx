'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { Icon } from '@/components/icons';
import { useToast } from '@/components/Toast';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  InlineError,
  Modal,
  PageHeader,
  Pagination,
  RetailerStatusBadge,
  TabBar,
  TableSkeleton,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { cx, formatNPR, formatNumber } from '@/lib/format';
import { useDebounced, useResource } from '@/lib/hooks';
import type { Retailer, RetailerList, RetailerStatus } from '@/lib/types';

const TAKE = 20;
type TabKey = 'ALL' | RetailerStatus;
const TABS: { key: TabKey; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'PENDING', label: 'Pending' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'SUSPENDED', label: 'Suspended' },
];

function RetailersInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { success } = useToast();

  const initialStatus = searchParams.get('status');
  const [tab, setTab] = useState<TabKey>(
    initialStatus && TABS.some((t) => t.key === initialStatus) ? (initialStatus as TabKey) : 'ALL',
  );
  const [searchInput, setSearchInput] = useState('');
  const search = useDebounced(searchInput.trim(), 300);
  const [skip, setSkip] = useState(0);

  useEffect(() => {
    const s = searchParams.get('status');
    if (s && TABS.some((t) => t.key === s)) setTab(s as TabKey);
  }, [searchParams]);

  useEffect(() => {
    setSkip(0);
  }, [tab, search]);

  const { data, loading, error, reload } = useResource<RetailerList>(
    () =>
      api.get<RetailerList>('/admin/retailers', {
        status: tab === 'ALL' ? undefined : tab,
        search: search || undefined,
        take: TAKE,
        skip,
      }),
    [tab, search, skip],
  );

  // ------------------------------------------------------------ add retailer
  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState({
    phone: '',
    name: '',
    shopName: '',
    area: '',
    address: '',
    panVat: '',
    creditLimit: '',
  });
  const [addError, setAddError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  function openAdd() {
    setAddForm({ phone: '', name: '', shopName: '', area: '', address: '', panVat: '', creditLimit: '' });
    setAddError(null);
    setAdding(false);
    setAddOpen(true);
  }

  function setAdd<K extends keyof typeof addForm>(key: K, value: (typeof addForm)[K]) {
    setAddForm((f) => ({ ...f, [key]: value }));
  }

  async function submitAdd(e?: React.FormEvent) {
    e?.preventDefault();
    if (adding) return;
    const digits = addForm.phone.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 13) {
      setAddError('Enter a valid 10-digit mobile number.');
      return;
    }
    if (addForm.name.trim().length < 2) {
      setAddError('Enter the owner name.');
      return;
    }
    if (!addForm.shopName.trim()) {
      setAddError('Enter the shop name.');
      return;
    }
    const limit = addForm.creditLimit.trim() === '' ? 0 : Number(addForm.creditLimit);
    if (!Number.isFinite(limit) || limit < 0) {
      setAddError('Credit limit must be zero or more.');
      return;
    }
    setAdding(true);
    setAddError(null);
    try {
      const created = await api.post<Retailer>('/admin/retailers', {
        phone: addForm.phone.trim(),
        name: addForm.name.trim(),
        shopName: addForm.shopName.trim(),
        ...(addForm.area.trim() ? { area: addForm.area.trim() } : {}),
        ...(addForm.address.trim() ? { address: addForm.address.trim() } : {}),
        ...(addForm.panVat.trim() ? { panVat: addForm.panVat.trim() } : {}),
        creditLimit: limit,
      });
      success(`${created.shopName} was added and approved.`);
      setAddOpen(false);
      reload();
    } catch (err) {
      setAddError(errorMessage(err));
      setAdding(false);
    }
  }

  // ------------------------------------------------------------ approve
  const [approving, setApproving] = useState<Retailer | null>(null);
  const [approveLimit, setApproveLimit] = useState('');
  const [approveError, setApproveError] = useState<string | null>(null);
  const [savingApprove, setSavingApprove] = useState(false);

  function openApprove(r: Retailer) {
    setApproving(r);
    setApproveLimit(String(r.creditLimit));
    setApproveError(null);
    setSavingApprove(false);
  }

  async function submitApprove(e?: React.FormEvent) {
    e?.preventDefault();
    if (!approving || savingApprove) return;
    const limit = Number(approveLimit);
    if (approveLimit.trim() === '' || !Number.isFinite(limit) || limit < 0) {
      setApproveError('Enter a credit limit of zero or more.');
      return;
    }
    setSavingApprove(true);
    setApproveError(null);
    try {
      const updated = await api.post<Retailer>(`/admin/retailers/${approving.id}/approve`, {
        creditLimit: limit,
      });
      success(
        approving.status === 'PENDING'
          ? `${updated.shopName} is approved and can now order.`
          : `${updated.shopName} was re-activated.`,
      );
      setApproving(null);
      reload();
    } catch (err) {
      setApproveError(errorMessage(err));
      setSavingApprove(false);
    }
  }

  // ------------------------------------------------------------ suspend
  const [suspending, setSuspending] = useState<Retailer | null>(null);
  const [suspendError, setSuspendError] = useState<string | null>(null);
  const [busySuspend, setBusySuspend] = useState(false);

  function openSuspend(r: Retailer) {
    setSuspending(r);
    setSuspendError(null);
    setBusySuspend(false);
  }

  async function confirmSuspend() {
    if (!suspending || busySuspend) return;
    setBusySuspend(true);
    setSuspendError(null);
    try {
      const updated = await api.post<Retailer>(`/admin/retailers/${suspending.id}/suspend`);
      success(`${updated.shopName} was suspended and can no longer sign in or order.`);
      setSuspending(null);
      reload();
    } catch (err) {
      setSuspendError(errorMessage(err));
      setBusySuspend(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Retailers"
        subtitle="Approve shop accounts, set credit limits and track khata balances"
        actions={
          <Button size="sm" onClick={openAdd}>
            <Icon name="plus" className="h-4 w-4" />
            Add retailer
          </Button>
        }
      />

      <Card bodyClassName="">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-3 py-3 sm:px-4">
          <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
            <Icon
              name="search"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search shop, owner, phone, area or PAN"
              className="input pl-9"
              aria-label="Search retailers"
            />
          </div>
          {search && (
            <button
              type="button"
              onClick={() => setSearchInput('')}
              className="text-sm font-medium text-brand hover:underline"
            >
              Clear search
            </button>
          )}
          {data && (
            <span className="num ml-auto text-xs text-muted">
              {formatNumber(data.total)} retailer{data.total === 1 ? '' : 's'}
            </span>
          )}
        </div>

        <TabBar
          tabs={TABS}
          value={tab}
          onChange={(k) => {
            setTab(k);
            router.replace(k === 'ALL' ? '/retailers' : `/retailers?status=${k}`, { scroll: false });
          }}
          counts={data?.counts}
        />

        {error && !data ? (
          <ErrorState message={error} onRetry={reload} />
        ) : loading && !data ? (
          <TableSkeleton rows={6} cols={7} />
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            icon="retailers"
            title={
              search
                ? 'No retailers match your search'
                : tab === 'ALL'
                  ? 'No retailers yet'
                  : `No ${tab.toLowerCase()} retailers`
            }
            description={
              search
                ? 'Try a different shop name, phone number or area.'
                : tab === 'PENDING'
                  ? 'New shop sign-ups from the mobile app appear here for approval.'
                  : 'Add a retailer or wait for shops to register in the app.'
            }
            action={
              search ? (
                <Button variant="secondary" size="sm" onClick={() => setSearchInput('')}>
                  Clear search
                </Button>
              ) : (
                <Button size="sm" onClick={openAdd}>
                  Add retailer
                </Button>
              )
            }
          />
        ) : (
          <>
            <div className={cx('overflow-x-auto transition-opacity', loading && 'opacity-60')}>
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Shop</th>
                    <th>Contact</th>
                    <th>Status</th>
                    <th className="text-right">Outstanding</th>
                    <th className="text-right">Credit limit</th>
                    <th className="text-right">Orders</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((r) => (
                    <tr key={r.id} className="cursor-pointer" onClick={() => router.push(`/retailers/${r.id}`)}>
                      <td>
                        <Link
                          href={`/retailers/${r.id}`}
                          className="link font-semibold"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {r.shopName}
                        </Link>
                        <span className="block text-xs text-muted">Owner: {r.ownerName}</span>
                      </td>
                      <td>
                        <span className="num block text-sm text-slate-700">{r.phone ?? '—'}</span>
                        <span className="block text-xs text-muted">{r.area ?? 'No area'}</span>
                      </td>
                      <td>
                        <RetailerStatusBadge status={r.status} />
                      </td>
                      <td
                        className={cx(
                          'num whitespace-nowrap text-right font-semibold',
                          r.outstanding > 0 ? 'text-ink' : 'text-slate-400',
                        )}
                      >
                        {formatNPR(r.outstanding)}
                      </td>
                      <td className="num whitespace-nowrap text-right text-slate-600">
                        {formatNPR(r.creditLimit)}
                      </td>
                      <td className="num text-right text-slate-600">{formatNumber(r.ordersCount ?? 0)}</td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          {r.status === 'PENDING' && (
                            <Button size="xs" onClick={() => openApprove(r)}>
                              Approve
                            </Button>
                          )}
                          {r.status === 'APPROVED' && (
                            <Button
                              size="xs"
                              variant="secondary"
                              className="!border-danger/30 !text-danger hover:!bg-danger-50"
                              onClick={() => openSuspend(r)}
                            >
                              Suspend
                            </Button>
                          )}
                          {r.status === 'SUSPENDED' && (
                            <Button size="xs" variant="secondary" onClick={() => openApprove(r)}>
                              Re-activate
                            </Button>
                          )}
                          <Link
                            href={`/retailers/${r.id}`}
                            className="link px-1.5 text-xs"
                          >
                            View
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination total={data.total} take={TAKE} skip={skip} onChange={setSkip} />
          </>
        )}
      </Card>

      {/* Add retailer */}
      <Modal
        open={addOpen}
        title="Add retailer"
        subtitle="Creates an approved shop account. The retailer signs in with this phone number and an OTP."
        onClose={() => {
          if (!adding) setAddOpen(false);
        }}
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddOpen(false)} disabled={adding}>
              Cancel
            </Button>
            <Button loading={adding} form="add-retailer-form" type="submit">
              Add retailer
            </Button>
          </>
        }
        width="max-w-xl"
      >
        <form id="add-retailer-form" onSubmit={submitAdd} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
          <Field label="Mobile number" required hint="10 digits, e.g. 98XXXXXXXX">
            <input
              type="tel"
              value={addForm.phone}
              onChange={(e) => setAdd('phone', e.target.value)}
              className="input num"
              placeholder="9800000000"
              disabled={adding}
              autoFocus
            />
          </Field>
          <Field label="Owner name" required>
            <input
              type="text"
              value={addForm.name}
              onChange={(e) => setAdd('name', e.target.value)}
              maxLength={80}
              className="input"
              placeholder="Full name"
              disabled={adding}
            />
          </Field>
          <Field label="Shop name" required>
            <input
              type="text"
              value={addForm.shopName}
              onChange={(e) => setAdd('shopName', e.target.value)}
              maxLength={120}
              className="input"
              placeholder="e.g. Sharma Kirana Store"
              disabled={adding}
            />
          </Field>
          <Field label="Area">
            <input
              type="text"
              value={addForm.area}
              onChange={(e) => setAdd('area', e.target.value)}
              maxLength={80}
              className="input"
              placeholder="e.g. Balkhu"
              disabled={adding}
            />
          </Field>
          <Field label="PAN / VAT number">
            <input
              type="text"
              value={addForm.panVat}
              onChange={(e) => setAdd('panVat', e.target.value)}
              maxLength={30}
              className="input num"
              placeholder="Optional"
              disabled={adding}
            />
          </Field>
          <Field label="Credit limit (NPR)" hint="0 means cash-on-delivery only">
            <input
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={addForm.creditLimit}
              onChange={(e) => setAdd('creditLimit', e.target.value)}
              className="input num"
              placeholder="0"
              disabled={adding}
            />
          </Field>
          <Field label="Address" className="sm:col-span-2">
            <input
              type="text"
              value={addForm.address}
              onChange={(e) => setAdd('address', e.target.value)}
              maxLength={200}
              className="input"
              placeholder="Optional"
              disabled={adding}
            />
          </Field>
          <div className="sm:col-span-2">
            <InlineError message={addError} />
          </div>
        </form>
      </Modal>

      {/* Approve / re-activate */}
      <Modal
        open={approving !== null}
        title={
          approving?.status === 'SUSPENDED'
            ? `Re-activate ${approving.shopName}`
            : `Approve ${approving?.shopName ?? 'retailer'}`
        }
        subtitle={
          approving?.status === 'SUSPENDED'
            ? 'Restores ordering access with the credit limit below.'
            : 'Once approved, the retailer can sign in and place orders.'
        }
        onClose={() => {
          if (!savingApprove) setApproving(null);
        }}
        footer={
          <>
            <Button variant="secondary" onClick={() => setApproving(null)} disabled={savingApprove}>
              Cancel
            </Button>
            <Button loading={savingApprove} form="approve-retailer-form" type="submit">
              {approving?.status === 'SUSPENDED' ? 'Re-activate retailer' : 'Approve retailer'}
            </Button>
          </>
        }
      >
        <form id="approve-retailer-form" onSubmit={submitApprove} className="space-y-4" noValidate>
          {approving && (
            <div className="rounded-lg bg-slate-50 px-3.5 py-3 text-sm">
              <p className="font-semibold text-ink">{approving.shopName}</p>
              <p className="text-xs text-muted">
                Owner: {approving.ownerName}
                {approving.phone ? ` · ${approving.phone}` : ''}
                {approving.area ? ` · ${approving.area}` : ''}
              </p>
            </div>
          )}
          <Field
            label="Credit limit (NPR)"
            required
            hint="Maximum khata balance this retailer may carry. Set 0 for cash-on-delivery only."
          >
            <input
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={approveLimit}
              onChange={(e) => setApproveLimit(e.target.value)}
              className="input num"
              disabled={savingApprove}
              autoFocus
            />
          </Field>
          <InlineError message={approveError} />
        </form>
      </Modal>

      {/* Suspend */}
      <Modal
        open={suspending !== null}
        title={`Suspend ${suspending?.shopName ?? 'retailer'}?`}
        onClose={() => {
          if (!busySuspend) setSuspending(null);
        }}
        footer={
          <>
            <Button variant="secondary" onClick={() => setSuspending(null)} disabled={busySuspend}>
              Keep active
            </Button>
            <Button variant="danger" loading={busySuspend} onClick={confirmSuspend}>
              Suspend retailer
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm leading-relaxed text-slate-700">
          <p>
            A suspended retailer cannot sign in to the app or place new orders. Existing orders and khata
            balances are kept unchanged.
          </p>
          {suspending && suspending.outstanding > 0 && (
            <p className="rounded-lg border border-amber-200 bg-warn-50 px-3.5 py-2.5">
              This retailer still owes <strong className="num">{formatNPR(suspending.outstanding)}</strong>. You
              can keep recording payments on their khata while they are suspended.
            </p>
          )}
          <InlineError message={suspendError} />
        </div>
      </Modal>
    </>
  );
}

export default function RetailersPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={8} cols={7} />}>
      <RetailersInner />
    </Suspense>
  );
}
