'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/icons';
import type { IconName } from '@/components/icons';
import { Button, Card, EmptyState, ErrorState, LoadingState, Notice, SectionHeader } from '@/components/ui';
import { errorMessage, getKhata } from '@/lib/api';
import { formatDate, formatNpr, formatSignedNpr } from '@/lib/format';
import { ledgerEntryKind, ledgerEntryLabel } from '@/lib/orders';
import type { KhataStatement, LedgerEntry } from '@/lib/types';

const PAGE_SIZE = 20;

function entryVisual(entry: LedgerEntry): { icon: IconName; bg: string; fg: string } {
  if (entry.type === 'PAYMENT') return { icon: 'cash', bg: 'bg-success-50', fg: 'text-success' };
  if (entry.type === 'ADJUSTMENT') return { icon: 'swap', bg: 'bg-brand-50', fg: 'text-brand' };
  return { icon: 'cart', bg: 'bg-danger-50', fg: 'text-danger' };
}

/** Positive numbers increase what the shop owes; negative numbers reduce it. */
function signedDelta(entry: LedgerEntry): number {
  return entry.direction === 'DEBIT' ? entry.amount : -entry.amount;
}

export default function KhataPage() {
  const [statement, setStatement] = useState<KhataStatement | null>(null);
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  const load = useCallback(async (mode: 'initial' | 'refresh' | 'more') => {
    const id = ++seq.current;
    if (mode === 'initial') {
      setLoading(true);
      setError(null);
    }
    if (mode === 'more') setLoadingMore(true);
    try {
      const skip = mode === 'more' ? entries.length : 0;
      const res = await getKhata({ take: PAGE_SIZE, skip });
      if (id !== seq.current) return;
      setStatement(res);
      setTotal(res.total);
      if (mode === 'more') {
        setEntries((prev) => {
          const seen = new Set(prev.map((e) => e.id));
          return [...prev, ...res.entries.filter((e) => !seen.has(e.id))];
        });
      } else {
        setEntries(res.entries);
      }
      setError(null);
    } catch (err) {
      if (id !== seq.current) return;
      setError(errorMessage(err));
    } finally {
      if (id === seq.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
    // `entries.length` is only read for "more"; the callback stays stable otherwise.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void load('initial');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading && !statement) {
    return (
      <div>
        <h1 className="text-[22px] font-bold leading-7 text-ink">My khata</h1>
        <p className="mt-0.5 text-xs text-muted">Balance, credit limit and statement</p>
        <LoadingState label="Loading your khata…" />
      </div>
    );
  }

  if (!statement) {
    return (
      <div>
        <h1 className="text-[22px] font-bold leading-7 text-ink">My khata</h1>
        <p className="mt-0.5 text-xs text-muted">Balance, credit limit and statement</p>
        <ErrorState
          message={error ?? 'We could not load your khata right now.'}
          onRetry={() => {
            void load('initial');
          }}
        />
      </div>
    );
  }

  const { balance, creditLimit, pendingCredit, availableCredit } = statement;
  const used = Math.max(0, balance) + Math.max(0, pendingCredit);
  const limit = Math.max(0, creditLimit);
  const usedRatio = limit > 0 ? Math.min(1, used / limit) : used > 0 ? 1 : 0;
  const barColor = usedRatio >= 0.9 ? 'bg-danger' : usedRatio >= 0.6 ? 'bg-warn' : 'bg-success';
  const limitUsedUp = availableCredit <= 0;
  const payments = entries.filter((e) => e.type === 'PAYMENT').slice(0, 5);
  const balanceCaption =
    balance > 0
      ? 'Amount due to dStore'
      : balance < 0
        ? 'Advance balance with dStore'
        : 'All settled — nothing due';

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold leading-7 text-ink">My khata</h1>
          <p className="mt-0.5 text-xs text-muted">Balance, credit limit and statement</p>
        </div>
        <button
          type="button"
          onClick={() => {
            void load('refresh');
          }}
          disabled={loading}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-60"
        >
          <Icon name="refresh" className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <Notice tone="error" message={`Could not refresh your khata: ${error}`} onDismiss={() => setError(null)} className="mt-3" />
      )}

      <div className="mt-4 rounded-xl bg-navy p-5 text-white shadow-card">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#B9C8E0]">Outstanding balance</p>
        <p className="num mt-1 truncate text-[32px] font-extrabold leading-[38px]">{formatNpr(balance)}</p>
        <p className="mt-0.5 text-[13px] leading-[18px] text-[#C9D6EA]">{balanceCaption}</p>

        <div className="mt-4 flex items-stretch rounded-lg bg-white/10 py-3">
          <div className="flex-1 px-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#B9C8E0]">Credit limit</p>
            <p className="num mt-1 text-[15px] font-bold leading-5">{formatNpr(creditLimit)}</p>
          </div>
          <div className="w-px bg-white/20" />
          <div className="flex-1 px-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#B9C8E0]">Pending orders</p>
            <p className="num mt-1 text-[15px] font-bold leading-5">{formatNpr(pendingCredit)}</p>
          </div>
        </div>
      </div>

      <Card className="mt-4">
        <div className="p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-ink">Credit available</h2>
            <p className={`num text-sm font-bold ${limitUsedUp ? 'text-danger' : 'text-success'}`}>
              {formatNpr(availableCredit)}
            </p>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
            <div className={`h-2 rounded-full ${barColor}`} style={{ width: `${Math.round(usedRatio * 100)}%` }} />
          </div>
          <p className="mt-2 text-xs leading-4 text-muted">
            {limit > 0
              ? `${formatNpr(used)} of ${formatNpr(limit)} credit is in use.`
              : 'No credit limit has been set for your shop yet.'}
          </p>
          {pendingCredit > 0 && (
            <p className="mt-0.5 text-xs leading-4 text-muted">
              Includes {formatNpr(pendingCredit)} for open credit orders not yet dispatched. That amount is added to
              your balance when the order is dispatched.
            </p>
          )}
          {limitUsedUp ? (
            <Notice
              tone="warn"
              icon="alertCircle"
              message="Your credit limit is fully used. Choose Cash on Delivery, or pay your khata to free up credit."
              className="mt-3"
            />
          ) : limit > 0 ? (
            <p className="mt-1 text-xs font-semibold text-success">
              You can order up to {formatNpr(availableCredit)} on credit.
            </p>
          ) : null}
        </div>
      </Card>

      <Card className="mt-4">
        <div className="p-4">
          <h2 className="text-base font-bold text-ink">Payments received</h2>
          <p className="mt-0.5 text-xs text-muted">Payments recorded by our office appear here.</p>
          {payments.length === 0 ? (
            <p className="mt-3 text-sm text-muted">
              {entries.length < total ? 'No payments on this page of the statement.' : 'No payments recorded yet.'}
            </p>
          ) : (
            <div className="mt-2">
              {payments.map((entry, index) => (
                <div
                  key={entry.id}
                  className={`flex items-center py-3 ${index === 0 ? '' : 'border-t border-slate-200'}`}
                >
                  <span className="mr-3 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-success-50 text-success">
                    <Icon name="cash" className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{ledgerEntryLabel(entry)}</p>
                    <p className="mt-0.5 text-xs text-muted">{formatDate(entry.createdAt)}</p>
                  </div>
                  <p className="num ml-2 text-sm font-bold text-success">{formatNpr(entry.amount)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>

      <SectionHeader
        title="Statement"
        subtitle="Newest first · running balance after each entry"
        className="mt-8"
      />

      {entries.length === 0 ? (
        <EmptyState
          icon="book"
          title="No khata entries yet"
          message="Credit purchases and payments will show up here once your first credit order is dispatched."
        />
      ) : (
        <Card className="mt-3">
          {entries.map((entry, index) => {
            const visual = entryVisual(entry);
            const delta = signedDelta(entry);
            return (
              <div
                key={entry.id}
                className={`flex items-center px-4 py-3 ${index === 0 ? '' : 'border-t border-slate-200'}`}
              >
                <span className={`mr-3 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${visual.bg} ${visual.fg}`}>
                  <Icon name={visual.icon} className="h-[17px] w-[17px]" />
                </span>
                <div className="mr-2 min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink">{ledgerEntryLabel(entry)}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {ledgerEntryKind(entry)} · {formatDate(entry.createdAt)}
                  </p>
                </div>
                <div className="text-right">
                  <p className={`num text-sm font-bold ${delta > 0 ? 'text-danger' : 'text-success'}`}>
                    {formatSignedNpr(delta)}
                  </p>
                  <p className="num mt-0.5 text-xs text-muted">Bal. {formatNpr(entry.balanceAfter)}</p>
                </div>
              </div>
            );
          })}
        </Card>
      )}

      {entries.length > 0 && entries.length < total ? (
        <Button
          variant="secondary"
          size="md"
          fullWidth
          className="mt-3"
          loading={loadingMore}
          disabled={loadingMore}
          onClick={() => {
            void load('more');
          }}
        >
          Load older entries ({entries.length} of {total})
        </Button>
      ) : entries.length > 0 && total > PAGE_SIZE ? (
        <p className="mt-4 text-center text-xs text-muted">You have reached the start of your khata.</p>
      ) : null}
    </div>
  );
}
