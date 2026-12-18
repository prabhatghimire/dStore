'use client';

import { useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import {
  ORDER_STATUS_LABEL,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABEL,
  formatNPR,
  type OrderActionDef,
} from '@/lib/format';
import type { OrderDetail, PaymentMethod } from '@/lib/types';
import { useToast } from './Toast';
import { Button, Field, InlineError, Modal } from './ui';

interface ActionTarget {
  id: string;
  orderNo: string;
}

export function OrderActionDialog({
  open,
  order,
  action,
  onClose,
  onDone,
}: {
  open: boolean;
  order: ActionTarget | null;
  action: OrderActionDef | null;
  onClose: () => void;
  onDone: (updated: OrderDetail) => void;
}) {
  const { success } = useToast();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setNote('');
      setError(null);
      setSaving(false);
    }
  }, [open, order?.id, action?.status]);

  if (!order || !action) return null;
  const needsReason = Boolean(action.needsReason);

  async function confirm() {
    if (saving || !order || !action) return;
    if (needsReason && !note.trim()) {
      setError('Please give a reason for cancelling this order.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const updated = await api.patch<OrderDetail>(`/admin/orders/${order.id}/status`, {
        status: action.status,
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      success(`${order.orderNo} is now ${ORDER_STATUS_LABEL[action.status].toLowerCase()}.`);
      onDone(updated);
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  }

  const confirmLabel: Record<string, string> = {
    APPROVED: 'Approve order',
    ON_HOLD: 'Put on hold',
    DISPATCHED: 'Dispatch order',
    DELIVERED: 'Mark as delivered',
    CANCELLED: 'Cancel order',
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={`${action.label} — ${order.orderNo}`}
      subtitle={ORDER_STATUS_LABEL[action.status]}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Go back
          </Button>
          <Button
            variant={action.tone === 'danger' ? 'danger' : action.tone === 'warn' ? 'warn' : 'primary'}
            loading={saving}
            onClick={confirm}
          >
            {confirmLabel[action.status] ?? action.label}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div
          className={
            action.tone === 'danger'
              ? 'rounded-lg border border-danger/20 bg-danger-50 px-3.5 py-3 text-sm leading-relaxed text-slate-700'
              : action.tone === 'warn'
                ? 'rounded-lg border border-amber-200 bg-warn-50 px-3.5 py-3 text-sm leading-relaxed text-slate-700'
                : 'rounded-lg border border-brand/15 bg-brand-50 px-3.5 py-3 text-sm leading-relaxed text-slate-700'
          }
        >
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">What this will do</p>
          {action.effect}
        </div>

        <Field
          label={needsReason ? 'Reason for cancelling' : 'Note (optional)'}
          hint={
            needsReason
              ? 'This is saved on the order timeline and shown to the retailer.'
              : 'Saved on the order timeline for your records.'
          }
          required={needsReason}
        >
          <textarea
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={needsReason ? 300 : 300}
            placeholder={needsReason ? 'e.g. Retailer asked to cancel — out of stock' : 'Optional note'}
            className="input resize-none"
            disabled={saving}
            autoFocus
          />
        </Field>

        <InlineError message={error} />
      </div>
    </Modal>
  );
}

export function RecordCodDialog({
  open,
  order,
  onClose,
  onDone,
}: {
  open: boolean;
  order: { id: string; orderNo: string; total: number } | null;
  onClose: () => void;
  onDone: (updated: OrderDetail) => void;
}) {
  const { success } = useToast();
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setMethod('CASH');
      setReference('');
      setNote('');
      setError(null);
      setSaving(false);
    }
  }, [open, order?.id]);

  if (!order) return null;

  async function confirm() {
    if (saving || !order) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await api.post<OrderDetail>(`/admin/orders/${order.id}/record-delivery-payment`, {
        method,
        ...(reference.trim() ? { reference: reference.trim() } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      success(`COD payment of ${formatNPR(order.total)} recorded for ${order.orderNo}.`);
      onDone(updated);
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={`Record COD payment — ${order.orderNo}`}
      subtitle={`Amount received: ${formatNPR(order.total)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button loading={saving} onClick={confirm}>
            Record payment
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-lg border border-success/20 bg-success-50 px-3.5 py-3 text-sm leading-relaxed text-slate-700">
          This records a payment of <strong className="num">{formatNPR(order.total)}</strong> against the retailer&apos;s
          khata, clearing the receivable posted when the order was delivered. It cannot be recorded twice.
        </div>

        <Field label="Received via" required>
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value as PaymentMethod)}
            className="input"
            disabled={saving}
          >
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {PAYMENT_METHOD_LABEL[m]}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Reference (optional)" hint="Transaction ID, cheque no. or receipt no.">
          <input
            type="text"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            maxLength={80}
            className="input"
            disabled={saving}
            placeholder="e.g. eSewa txn 88213"
          />
        </Field>

        <Field label="Note (optional)">
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={200}
            className="input"
            disabled={saving}
            placeholder="Optional remark"
          />
        </Field>

        <InlineError message={error} />
      </div>
    </Modal>
  );
}
