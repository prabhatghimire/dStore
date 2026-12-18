import type { OrderPaymentMethod, OrderStatus, PaymentMethod, RetailerStatus } from './types';

export const cx = (...parts: (string | false | null | undefined)[]): string =>
  parts.filter(Boolean).join(' ');

const numberFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

/** "1,25,000" or "1,250.5" */
export const formatMoney = (value: number | null | undefined): string =>
  numberFmt.format(Number(value ?? 0));

/** "NPR 1,250" */
export const formatNPR = (value: number | null | undefined): string => `NPR ${formatMoney(value)}`;

export const formatNumber = (value: number | null | undefined): string =>
  new Intl.NumberFormat('en-IN').format(Number(value ?? 0));

const dateTimeFmt = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const dateFmt = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

/** "17 Dec 2026, 21:10" */
export const formatDateTime = (iso: string | null | undefined): string =>
  iso ? dateTimeFmt.format(new Date(iso)).replace(',', ',') : '—';

/** "17 Dec 2026" */
export const formatDate = (iso: string | null | undefined): string =>
  iso ? dateFmt.format(new Date(iso)) : '—';

/** Date-only strings (YYYY-MM-DD) must not shift a day because of timezone parsing. */
export const formatDay = (day: string | null | undefined): string => {
  if (!day) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return dateFmt.format(d);
  }
  return formatDate(day);
};

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PLACED: 'Placed',
  APPROVED: 'Approved',
  ON_HOLD: 'On hold',
  DISPATCHED: 'Dispatched',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};

export const ORDER_TABS: { key: 'ALL' | OrderStatus; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'PLACED', label: 'Placed' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'ON_HOLD', label: 'On hold' },
  { key: 'DISPATCHED', label: 'Dispatched' },
  { key: 'DELIVERED', label: 'Delivered' },
  { key: 'CANCELLED', label: 'Cancelled' },
];

export const RETAILER_STATUS_LABEL: Record<RetailerStatus, string> = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  SUSPENDED: 'Suspended',
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  CASH: 'Cash',
  ESEWA: 'eSewa',
  KHALTI: 'Khalti',
  BANK: 'Bank transfer',
  CHEQUE: 'Cheque',
};

export const PAYMENT_METHODS: PaymentMethod[] = ['CASH', 'ESEWA', 'KHALTI', 'BANK', 'CHEQUE'];

export const MOVEMENT_LABEL: Record<string, string> = {
  PURCHASE_IN: 'Purchase in',
  ORDER_OUT: 'Order out',
  ADJUSTMENT: 'Adjustment',
  RETURN: 'Return',
};

export interface OrderActionDef {
  status: OrderStatus;
  label: string;
  effect: string;
  tone: 'primary' | 'neutral' | 'danger' | 'warn';
  needsReason?: boolean;
}

/** Client mirror of the server transition table (orders.service.ts ORDER_TRANSITIONS). */
export const NEXT_ACTIONS: Record<OrderStatus, OrderActionDef[]> = {
  PLACED: [
    {
      status: 'APPROVED',
      label: 'Approve',
      effect: 'Marks the order as approved and moves it to the dispatch queue. No stock or khata changes yet.',
      tone: 'primary',
    },
    {
      status: 'ON_HOLD',
      label: 'Put on hold',
      effect: 'Pauses the order. Stock is not reserved or deducted; you can approve or cancel it later.',
      tone: 'warn',
    },
    {
      status: 'CANCELLED',
      label: 'Cancel',
      effect: 'Cancels the order. Nothing was deducted from stock or the khata yet. A reason is required.',
      tone: 'danger',
      needsReason: true,
    },
  ],
  ON_HOLD: [
    {
      status: 'APPROVED',
      label: 'Approve',
      effect: 'Releases the hold and moves the order to the dispatch queue.',
      tone: 'primary',
    },
    {
      status: 'CANCELLED',
      label: 'Cancel',
      effect: 'Cancels the held order. Nothing was deducted from stock or the khata yet. A reason is required.',
      tone: 'danger',
      needsReason: true,
    },
  ],
  APPROVED: [
    {
      status: 'DISPATCHED',
      label: 'Dispatch',
      effect:
        'Deducts stock for every item now. For CREDIT orders, the order total is added to the retailer khata as a credit sale. This cannot be undone.',
      tone: 'primary',
    },
    {
      status: 'CANCELLED',
      label: 'Cancel',
      effect: 'Cancels the approved order. No stock was deducted yet. A reason is required.',
      tone: 'danger',
      needsReason: true,
    },
  ],
  DISPATCHED: [
    {
      status: 'DELIVERED',
      label: 'Mark delivered',
      effect:
        'Marks the order as delivered. For COD orders, the sale is posted to the retailer khata as a receivable; record the cash collection to clear it.',
      tone: 'primary',
    },
  ],
  DELIVERED: [],
  CANCELLED: [],
};
