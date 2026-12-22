'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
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
  Skeleton,
  TableSkeleton,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import {
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABEL,
  cx,
  formatDate,
  formatDateTime,
  formatNPR,
  formatNumber,
} from '@/lib/format';
import { useResource } from '@/lib/hooks';
import type {
  LedgerEntry,
  LedgerStatement,
  Payment,
  PaymentList,
  PaymentMethod,
  RetailerDetail,
} from '@/lib/types';

const LEDGER_TAKE = 20;
const PAYMENTS_TAKE = 10;

function todayInput(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function LedgerTypePill({ type, direction }: { type: LedgerEntry['type']; direction: LedgerEntry['direction'] }) {
  const label =
    type === 'CREDIT' ? (direction === 'DEBIT' ? 'Credit sale' : 'Credit note') : type === 'PAYMENT' ? 'Payment' : 'Adjustment';
  const styles =
    direction === 'DEBIT'
      ? 'bg-amber-50 text-amber-800 ring-amber-600/20'
      : type === 'PAYMENT'
        ? 'bg-success-50 text-success ring-success/25'
        : 'bg-slate-100 text-slate-600 ring-slate-300';
  return (
    <span className={cx('inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset', styles)}>
      {label}
    </span>
  );
}

function DetailSkeleton() {
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-4 w-80" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="card h-80 p-5 lg:col-span-2">
          <Skeleton className="h-full w-full" />
        </div>
        <div className="card h-80 p-5">
          <Skeleton className="h-full w-full" />
        </div>
      </div>
    </div>
  );
}

export default function RetailerDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? '';
  const { success } = useToast();

  const { data: retailer, loading, error, reload, setData } = useResource<RetailerDetail>(
    () => api.get<RetailerDetail>(`/admin/retailers/${id}`),
    [id],
  );

  const [ledgerSkip, setLedgerSkip] = useState(0);
  const [paymentsSkip, setPaymentsSkip] = useState(0);
  useEffect(() => {
    setLedgerSkip(0);
    setPaymentsSkip(0);
  }, [id]);

  const {
    data: ledger,
    loading: ledgerLoading,
    error: ledgerError,
    reload: reloadLedger,
  } = useResource<LedgerStatement>(
    () => api.get<LedgerStatement>(`/admin/retailers/${id}/ledger`, { take: LEDGER_TAKE, skip: ledgerSkip }),
    [id, ledgerSkip],
  );

  const {
    data: payments,
    loading: paymentsLoading,
    error: paymentsError,
    reload: reloadPayments,
  } = useResource<PaymentList>(
    () => api.get<PaymentList>(`/admin/retailers/${id}/payments`, { take: PAYMENTS_TAKE, skip: paymentsSkip }),
    [id, paymentsSkip],
  );

  function refreshAll() {
    reload();
    reloadLedger();
    reloadPayments();
  }

  // ------------------------------------------------------------ payment modal
  const [payOpen, setPayOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('CASH');
  const [payReference, setPayReference] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payDate, setPayDate] = useState(todayInput());
  const [payError, setPayError] = useState<string | null>(null);
  const [savingPay, setSavingPay] = useState(false);

  function openPayment() {
    const outstanding = retailer?.outstanding ?? 0;
    setPayAmount(outstanding > 0 ? String(outstanding) : '');
    setPayMethod('CASH');
    setPayReference('');
    setPayNote('');
    setPayDate(todayInput());
    setPayError(null);
    setSavingPay(false);
    setPayOpen(true);
  }

  async function submitPayment(e?: React.FormEvent) {
    e?.preventDefault();
    if (savingPay) return;
    const amount = Number(payAmount);
    if (!payAmount.trim() || !Number.isFinite(amount) || amount <= 0) {
      setPayError('Enter an amount greater than zero.');
      return;
    }
    if (Math.round(amount * 100) / 100 !== amount) {
      setPayError('Amount can have at most 2 decimal places.');
      return;
    }
    if (!payDate) {
      setPayError('Choose the date the payment was received.');
      return;
    }
    setSavingPay(true);
    setPayError(null);
    try {
      // Noon local time avoids the date drifting a day when stored as UTC.
      const receivedAt = new Date(`${payDate}T12:00:00`).toISOString();
      await api.post<{ payment: Payment; outstanding: number }>(`/admin/retailers/${id}/payments`, {
        amount,
        method: payMethod,
        ...(payReference.trim() ? { reference: payReference.trim() } : {}),
        ...(payNote.trim() ? { note: payNote.trim() } : {}),
        receivedAt,
      });
      success(`Payment of ${formatNPR(amount)} recorded.`);
      setPayOpen(false);
      refreshAll();
    } catch (err) {
      setPayError(errorMessage(err));
      setSavingPay(false);
    }
  }

  // --------------------------------------------------------- message the shop
  const [msgTitle, setMsgTitle] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [msgError, setMsgError] = useState<string | null>(null);
  const [sendingMsg, setSendingMsg] = useState(false);

  async function sendMessage(e?: React.FormEvent) {
    e?.preventDefault();
    if (sendingMsg) return;
    if (!msgTitle.trim() || !msgBody.trim()) {
      setMsgError('Enter a title and a message.');
      return;
    }
    setSendingMsg(true);
    setMsgError(null);
    try {
      await api.post(`/admin/retailers/${id}/notifications`, {
        title: msgTitle.trim(),
        body: msgBody.trim(),
      });
      success('Notification sent to the shop.');
      setMsgTitle('');
      setMsgBody('');
    } catch (err) {
      setMsgError(errorMessage(err));
    } finally {
      setSendingMsg(false);
    }
  }

  // ------------------------------------------------------------ edit profile
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    shopName: '',
    ownerName: '',
    area: '',
    address: '',
    panVat: '',
    creditLimit: '',
  });
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  function openEdit() {
    if (!retailer) return;
    setEditForm({
      shopName: retailer.shopName,
      ownerName: retailer.ownerName,
      area: retailer.area ?? '',
      address: retailer.address ?? '',
      panVat: retailer.panVat ?? '',
      creditLimit: String(retailer.creditLimit),
    });
    setEditError(null);
    setSavingEdit(false);
    setEditOpen(true);
  }

  function setEdit<K extends keyof typeof editForm>(key: K, value: (typeof editForm)[K]) {
    setEditForm((f) => ({ ...f, [key]: value }));
  }

  async function submitEdit(e?: React.FormEvent) {
    e?.preventDefault();
    if (savingEdit) return;
    if (!editForm.shopName.trim()) {
      setEditError('Shop name cannot be empty.');
      return;
    }
    if (editForm.ownerName.trim().length < 2) {
      setEditError('Enter the owner name.');
      return;
    }
    const limit = Number(editForm.creditLimit);
    if (editForm.creditLimit.trim() === '' || !Number.isFinite(limit) || limit < 0) {
      setEditError('Credit limit must be zero or more.');
      return;
    }
    setSavingEdit(true);
    setEditError(null);
    try {
      const updated = await api.patch<RetailerDetail>(`/admin/retailers/${id}`, {
        shopName: editForm.shopName.trim(),
        ownerName: editForm.ownerName.trim(),
        area: editForm.area.trim(),
        address: editForm.address.trim(),
        panVat: editForm.panVat.trim(),
        creditLimit: limit,
      });
      setData(updated);
      success(`${updated.shopName} was updated.`);
      setEditOpen(false);
      reloadLedger();
    } catch (err) {
      setEditError(errorMessage(err));
      setSavingEdit(false);
    }
  }

  // ------------------------------------------------------------ approve / suspend
  const [approveOpen, setApproveOpen] = useState(false);
  const [approveLimit, setApproveLimit] = useState('');
  const [approveError, setApproveError] = useState<string | null>(null);
  const [savingApprove, setSavingApprove] = useState(false);

  function openApprove() {
    if (!retailer) return;
    setApproveLimit(String(retailer.creditLimit));
    setApproveError(null);
    setSavingApprove(false);
    setApproveOpen(true);
  }

  async function submitApprove(e?: React.FormEvent) {
    e?.preventDefault();
    if (!retailer || savingApprove) return;
    const limit = Number(approveLimit);
    if (approveLimit.trim() === '' || !Number.isFinite(limit) || limit < 0) {
      setApproveError('Enter a credit limit of zero or more.');
      return;
    }
    setSavingApprove(true);
    setApproveError(null);
    try {
      await api.post<RetailerDetail>(`/admin/retailers/${id}/approve`, { creditLimit: limit });
      success(retailer.status === 'PENDING' ? `${retailer.shopName} is approved.` : `${retailer.shopName} was re-activated.`);
      setApproveOpen(false);
      refreshAll();
    } catch (err) {
      setApproveError(errorMessage(err));
      setSavingApprove(false);
    }
  }

  const [suspendOpen, setSuspendOpen] = useState(false);
  const [suspendError, setSuspendError] = useState<string | null>(null);
  const [busySuspend, setBusySuspend] = useState(false);

  function openSuspend() {
    setSuspendError(null);
    setBusySuspend(false);
    setSuspendOpen(true);
  }

  async function confirmSuspend() {
    if (busySuspend) return;
    setBusySuspend(true);
    setSuspendError(null);
    try {
      await api.post<RetailerDetail>(`/admin/retailers/${id}/suspend`);
      success(`${retailer?.shopName ?? 'Retailer'} was suspended.`);
      setSuspendOpen(false);
      refreshAll();
    } catch (err) {
      setSuspendError(errorMessage(err));
      setBusySuspend(false);
    }
  }

  if (loading && !retailer) return <DetailSkeleton />;

  if (error && !retailer) {
    return (
      <>
        <PageHeader title="Retailer" back={{ href: '/retailers', label: 'Back to retailers' }} />
        <div className="card">
          <ErrorState message={error} onRetry={reload} />
        </div>
      </>
    );
  }

  if (!retailer) return null;

  const payAmountNum = Number(payAmount);
  const overpaying =
    payAmount.trim() !== '' && Number.isFinite(payAmountNum) && retailer.outstanding > 0 && payAmountNum > retailer.outstanding;

  const balance = ledger?.balance ?? retailer.outstanding;
  const creditLimit = ledger?.creditLimit ?? retailer.creditLimit;
  const pendingCredit = ledger?.pendingCredit ?? 0;
  const availableCredit = ledger?.availableCredit ?? Math.max(0, creditLimit - balance);

  return (
    <>
      <PageHeader
        back={{ href: '/retailers', label: 'Back to retailers' }}
        title={
          <span className="flex flex-wrap items-center gap-2.5">
            {retailer.shopName}
            <RetailerStatusBadge status={retailer.status} />
          </span>
        }
        subtitle={
          <span>
            Owner: {retailer.ownerName}
            {retailer.phone ? ` · ${retailer.phone}` : ''}
            {retailer.area ? ` · ${retailer.area}` : ''} · Joined {formatDate(retailer.createdAt)}
          </span>
        }
        actions={
          <>
            <Button size="sm" variant="secondary" onClick={openEdit}>
              Edit profile
            </Button>
            {retailer.status === 'PENDING' && (
              <Button size="sm" onClick={openApprove}>
                Approve retailer
              </Button>
            )}
            {retailer.status === 'APPROVED' && (
              <Button
                size="sm"
                variant="secondary"
                className="!border-danger/30 !text-danger hover:!bg-danger-50"
                onClick={openSuspend}
              >
                Suspend
              </Button>
            )}
            {retailer.status === 'SUSPENDED' && (
              <Button size="sm" onClick={openApprove}>
                Re-activate retailer
              </Button>
            )}
          </>
        }
      />

      {retailer.status === 'PENDING' && (
        <div className="mb-5 rounded-lg border border-amber-200 bg-warn-50 px-4 py-3 text-sm text-slate-700">
          <span className="font-semibold text-warn">Waiting for approval.</span> This shop registered in the app
          but cannot order until you approve it and set a credit limit.
        </div>
      )}
      {retailer.status === 'SUSPENDED' && (
        <div className="mb-5 rounded-lg border border-danger/20 bg-danger-50 px-4 py-3 text-sm text-slate-700">
          <span className="font-semibold text-danger">Account suspended.</span> The retailer cannot sign in or
          place orders. Khata balance and history are preserved.
        </div>
      )}

      {/* Khata summary */}
      <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="card px-4 py-3.5">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Outstanding</p>
          <p className={cx('num mt-1 text-xl font-bold', balance > 0 ? 'text-ink' : balance < 0 ? 'text-success' : 'text-slate-500')}>
            {formatNPR(Math.abs(balance))}
          </p>
          <p className="mt-0.5 text-xs text-muted">
            {balance > 0 ? 'Retailer owes this amount' : balance < 0 ? 'Advance held for retailer' : 'All settled'}
          </p>
        </div>
        <div className="card px-4 py-3.5">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Credit limit</p>
          <p className="num mt-1 text-xl font-bold text-ink">{formatNPR(creditLimit)}</p>
          <p className="mt-0.5 text-xs text-muted">Maximum khata balance</p>
        </div>
        <div className="card px-4 py-3.5">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Pending credit orders</p>
          <p className={cx('num mt-1 text-xl font-bold', pendingCredit > 0 ? 'text-warn' : 'text-slate-500')}>
            {formatNPR(pendingCredit)}
          </p>
          <p className="mt-0.5 text-xs text-muted">Credit orders not dispatched yet</p>
        </div>
        <div className="card px-4 py-3.5">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Available credit</p>
          <p className={cx('num mt-1 text-xl font-bold', availableCredit > 0 ? 'text-success' : 'text-danger')}>
            {formatNPR(availableCredit)}
          </p>
          <p className="mt-0.5 text-xs text-muted">Limit − outstanding − pending</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {/* Ledger */}
          <Card
            title="Khata ledger"
            subtitle="Every credit sale and payment, newest first"
            actions={
              <Button size="sm" onClick={openPayment}>
                Record payment
              </Button>
            }
            bodyClassName=""
          >
            {ledgerError && !ledger ? (
              <ErrorState message={ledgerError} onRetry={reloadLedger} />
            ) : ledgerLoading && !ledger ? (
              <TableSkeleton rows={5} cols={5} />
            ) : !ledger || ledger.entries.length === 0 ? (
              <EmptyState
                icon="orders"
                title="No khata entries yet"
                description="Credit sales are posted when credit orders are dispatched. Cash-on-delivery sales are posted on delivery."
              />
            ) : (
              <>
                <div className={cx('overflow-x-auto transition-opacity', ledgerLoading && 'opacity-60')}>
                  <table className="table-base">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Description</th>
                        <th className="text-right">Debit</th>
                        <th className="text-right">Credit</th>
                        <th className="text-right">Balance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ledger.entries.map((e) => (
                        <tr key={e.id}>
                          <td className="whitespace-nowrap text-xs text-slate-600">{formatDateTime(e.createdAt)}</td>
                          <td>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <LedgerTypePill type={e.type} direction={e.direction} />
                              {e.refType === 'ORDER' && e.refId && (
                                <Link href={`/orders/${e.refId}`} className="link text-xs">
                                  View order →
                                </Link>
                              )}
                            </div>
                            <span className="mt-1 block text-xs text-slate-500">{e.note || '—'}</span>
                          </td>
                          <td className="num whitespace-nowrap text-right text-slate-700">
                            {e.direction === 'DEBIT' ? formatNPR(e.amount) : '—'}
                          </td>
                          <td className="num whitespace-nowrap text-right text-success">
                            {e.direction === 'CREDIT' ? formatNPR(e.amount) : '—'}
                          </td>
                          <td className="num whitespace-nowrap text-right font-semibold text-ink">
                            {formatNPR(e.balanceAfter)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination total={ledger.total} take={LEDGER_TAKE} skip={ledgerSkip} onChange={setLedgerSkip} />
              </>
            )}
          </Card>

          {/* Payments */}
          <Card title="Payments received" subtitle="Cash, wallet, bank and cheque collections" bodyClassName="">
            {paymentsError && !payments ? (
              <ErrorState message={paymentsError} onRetry={reloadPayments} />
            ) : paymentsLoading && !payments ? (
              <TableSkeleton rows={3} cols={5} />
            ) : !payments || payments.items.length === 0 ? (
              <EmptyState
                icon="orders"
                title="No payments recorded yet"
                description="Use “Record payment” to log cash, eSewa, Khalti, bank or cheque collections."
              />
            ) : (
              <>
                <div className={cx('overflow-x-auto transition-opacity', paymentsLoading && 'opacity-60')}>
                  <table className="table-base">
                    <thead>
                      <tr>
                        <th>Received</th>
                        <th>Method</th>
                        <th>Reference / note</th>
                        <th className="text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payments.items.map((p) => (
                        <tr key={p.id}>
                          <td className="whitespace-nowrap text-xs text-slate-600">
                            {formatDate(p.receivedAt)}
                            {p.createdAt !== p.receivedAt && (
                              <span className="block text-[11px] text-slate-400">
                                Logged {formatDateTime(p.createdAt)}
                              </span>
                            )}
                          </td>
                          <td>
                            <span className="inline-flex items-center rounded-md bg-slate-50 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-600 ring-1 ring-inset ring-slate-300">
                              {PAYMENT_METHOD_LABEL[p.method]}
                            </span>
                          </td>
                          <td className="text-xs text-slate-600">
                            {p.reference && <span className="num block font-medium text-slate-700">{p.reference}</span>}
                            {p.note || '—'}
                          </td>
                          <td className="num whitespace-nowrap text-right font-semibold text-success">
                            +{formatNPR(p.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination total={payments.total} take={PAYMENTS_TAKE} skip={paymentsSkip} onChange={setPaymentsSkip} />
              </>
            )}
          </Card>
        </div>

        <div className="space-y-5">
          <Card title="Shop profile">
            <dl className="space-y-3 px-4 py-4 text-sm sm:px-5">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-muted">Contact</dt>
                <dd className="num mt-0.5 font-medium text-ink">{retailer.phone ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-muted">Owner</dt>
                <dd className="mt-0.5 font-medium text-ink">{retailer.ownerName}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-muted">Area</dt>
                <dd className="mt-0.5 font-medium text-ink">{retailer.area ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-muted">Address</dt>
                <dd className="mt-0.5 whitespace-pre-line text-slate-700">{retailer.address || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-muted">PAN / VAT</dt>
                <dd className="num mt-0.5 font-medium text-ink">{retailer.panVat ?? '—'}</dd>
              </div>
              <div className="border-t border-slate-100 pt-3">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted">Credit limit</dt>
                <dd className="num mt-0.5 font-semibold text-ink">{formatNPR(retailer.creditLimit)}</dd>
              </div>
            </dl>
          </Card>

          <Card title="Message this shop" subtitle="Shows in the retailer app and web notifications">
            <form onSubmit={sendMessage} className="space-y-3 px-4 py-4 sm:px-5">
              <Field label="Title" required>
                <input
                  className="input"
                  maxLength={80}
                  value={msgTitle}
                  onChange={(e) => setMsgTitle(e.target.value)}
                  placeholder="e.g. Price update"
                  disabled={sendingMsg}
                />
              </Field>
              <Field label="Message" required hint="Up to 300 characters.">
                <textarea
                  className="input resize-none"
                  rows={3}
                  maxLength={300}
                  value={msgBody}
                  onChange={(e) => setMsgBody(e.target.value)}
                  placeholder="e.g. New rates from Monday."
                  disabled={sendingMsg}
                />
              </Field>
              <p className="num text-right text-xs text-muted">{msgBody.length}/300</p>
              {msgError ? <InlineError message={msgError} /> : null}
              <Button type="submit" size="sm" loading={sendingMsg} disabled={sendingMsg}>
                Send notification
              </Button>
            </form>
          </Card>

          <Card title="Order history">
            <dl className="space-y-3 px-4 py-4 text-sm sm:px-5">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">Total orders</dt>
                <dd className="num font-semibold text-ink">{formatNumber(retailer.stats.totalOrders)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">Delivered</dt>
                <dd className="num font-semibold text-ink">{formatNumber(retailer.stats.deliveredOrders)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">Open (placed / on hold)</dt>
                <dd className="num font-semibold text-ink">{formatNumber(retailer.stats.openOrders)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
                <dt className="text-muted">Total sales</dt>
                <dd className="num font-semibold text-ink">{formatNPR(retailer.stats.totalSales)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">Last order</dt>
                <dd className="text-right font-medium text-ink">
                  {retailer.stats.lastOrderAt ? formatDateTime(retailer.stats.lastOrderAt) : '—'}
                </dd>
              </div>
              <div className="pt-1">
                <Link href={`/orders?search=${encodeURIComponent(retailer.shopName)}`} className="link text-xs">
                  View orders in order queue →
                </Link>
              </div>
            </dl>
          </Card>
        </div>
      </div>

      {/* Record payment */}
      <Modal
        open={payOpen}
        title={`Record payment — ${retailer.shopName}`}
        subtitle={`Outstanding balance: ${formatNPR(retailer.outstanding)}`}
        onClose={() => {
          if (!savingPay) setPayOpen(false);
        }}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPayOpen(false)} disabled={savingPay}>
              Cancel
            </Button>
            <Button loading={savingPay} type="submit" form="record-payment-form">
              Record payment
            </Button>
          </>
        }
      >
        <form id="record-payment-form" onSubmit={submitPayment} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Amount received (NPR)" required>
              <input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={payAmount}
                onChange={(e) => {
                  setPayAmount(e.target.value);
                  setPayError(null);
                }}
                className="input num"
                placeholder="0.00"
                disabled={savingPay}
                autoFocus
              />
            </Field>
            <Field label="Received via" required>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                className="input"
                disabled={savingPay}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABEL[m]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Date received" required>
              <input
                type="date"
                value={payDate}
                max={todayInput()}
                onChange={(e) => setPayDate(e.target.value)}
                className="input"
                disabled={savingPay}
              />
            </Field>
            <Field label="Reference" hint="Transaction ID, cheque no. or receipt no.">
              <input
                type="text"
                value={payReference}
                onChange={(e) => setPayReference(e.target.value)}
                maxLength={80}
                className="input"
                placeholder="Optional"
                disabled={savingPay}
              />
            </Field>
            <Field label="Note" className="sm:col-span-2">
              <input
                type="text"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                maxLength={200}
                className="input"
                placeholder="Optional remark"
                disabled={savingPay}
              />
            </Field>
          </div>

          {overpaying && (
            <div className="rounded-lg border border-amber-200 bg-warn-50 px-3.5 py-2.5 text-sm text-slate-700">
              This is more than the outstanding balance. The extra{' '}
              <strong className="num">{formatNPR(payAmountNum - retailer.outstanding)}</strong> will be kept as an
              advance (negative balance) for future orders.
            </div>
          )}

          <InlineError message={payError} />
        </form>
      </Modal>

      {/* Edit profile */}
      <Modal
        open={editOpen}
        title={`Edit profile — ${retailer.shopName}`}
        onClose={() => {
          if (!savingEdit) setEditOpen(false);
        }}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditOpen(false)} disabled={savingEdit}>
              Cancel
            </Button>
            <Button loading={savingEdit} type="submit" form="edit-retailer-form">
              Save changes
            </Button>
          </>
        }
        width="max-w-xl"
      >
        <form id="edit-retailer-form" onSubmit={submitEdit} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
          <Field label="Shop name" required>
            <input
              type="text"
              value={editForm.shopName}
              onChange={(e) => setEdit('shopName', e.target.value)}
              maxLength={120}
              className="input"
              disabled={savingEdit}
            />
          </Field>
          <Field label="Owner name" required>
            <input
              type="text"
              value={editForm.ownerName}
              onChange={(e) => setEdit('ownerName', e.target.value)}
              maxLength={80}
              className="input"
              disabled={savingEdit}
            />
          </Field>
          <Field label="Area">
            <input
              type="text"
              value={editForm.area}
              onChange={(e) => setEdit('area', e.target.value)}
              maxLength={80}
              className="input"
              disabled={savingEdit}
            />
          </Field>
          <Field label="PAN / VAT number">
            <input
              type="text"
              value={editForm.panVat}
              onChange={(e) => setEdit('panVat', e.target.value)}
              maxLength={30}
              className="input num"
              disabled={savingEdit}
            />
          </Field>
          <Field label="Address" className="sm:col-span-2">
            <input
              type="text"
              value={editForm.address}
              onChange={(e) => setEdit('address', e.target.value)}
              maxLength={200}
              className="input"
              disabled={savingEdit}
            />
          </Field>
          <Field
            label="Credit limit (NPR)"
            required
            className="sm:col-span-2"
            hint="Lowering the limit below the current exposure is allowed, but new credit orders will be blocked until the balance comes down."
          >
            <input
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={editForm.creditLimit}
              onChange={(e) => setEdit('creditLimit', e.target.value)}
              className="input num"
              disabled={savingEdit}
            />
          </Field>
          <div className="sm:col-span-2">
            <InlineError message={editError} />
          </div>
        </form>
      </Modal>

      {/* Approve / re-activate */}
      <Modal
        open={approveOpen}
        title={retailer.status === 'SUSPENDED' ? `Re-activate ${retailer.shopName}` : `Approve ${retailer.shopName}`}
        subtitle={
          retailer.status === 'SUSPENDED'
            ? 'Restores ordering access with the credit limit below.'
            : 'Once approved, the retailer can sign in and place orders.'
        }
        onClose={() => {
          if (!savingApprove) setApproveOpen(false);
        }}
        footer={
          <>
            <Button variant="secondary" onClick={() => setApproveOpen(false)} disabled={savingApprove}>
              Cancel
            </Button>
            <Button loading={savingApprove} type="submit" form="approve-detail-form">
              {retailer.status === 'SUSPENDED' ? 'Re-activate retailer' : 'Approve retailer'}
            </Button>
          </>
        }
      >
        <form id="approve-detail-form" onSubmit={submitApprove} className="space-y-4" noValidate>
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
        open={suspendOpen}
        title={`Suspend ${retailer.shopName}?`}
        onClose={() => {
          if (!busySuspend) setSuspendOpen(false);
        }}
        footer={
          <>
            <Button variant="secondary" onClick={() => setSuspendOpen(false)} disabled={busySuspend}>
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
          {retailer.outstanding > 0 && (
            <p className="rounded-lg border border-amber-200 bg-warn-50 px-3.5 py-2.5">
              This retailer still owes <strong className="num">{formatNPR(retailer.outstanding)}</strong>. You can
              keep recording payments on their khata while they are suspended.
            </p>
          )}
          <InlineError message={suspendError} />
        </div>
      </Modal>
    </>
  );
}
