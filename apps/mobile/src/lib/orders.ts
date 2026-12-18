import { colors } from '../theme';
import { LedgerEntry, Order, OrderPaymentMethod, OrderStatus } from '../types';
import { formatNpr } from './format';

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PLACED: 'Placed',
  APPROVED: 'Approved',
  ON_HOLD: 'On hold',
  DISPATCHED: 'Dispatched',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};

export const ORDER_STATUS_TONE: Record<OrderStatus, { bg: string; fg: string }> = {
  PLACED: { bg: colors.blueSoft, fg: colors.blue },
  APPROVED: { bg: colors.greenSoft, fg: colors.green },
  ON_HOLD: { bg: colors.amberSoft, fg: colors.amber },
  DISPATCHED: { bg: colors.navySoft, fg: colors.navy },
  DELIVERED: { bg: colors.green, fg: colors.white },
  CANCELLED: { bg: colors.redSoft, fg: colors.red },
};

export const PAYMENT_METHOD_LABELS: Record<OrderPaymentMethod, string> = {
  COD: 'Cash on Delivery',
  CREDIT: 'Credit (Khata)',
};

export const RETAILER_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pending approval',
  APPROVED: 'Approved',
  SUSPENDED: 'Suspended',
};

export const RETAILER_STATUS_TONE: Record<string, { bg: string; fg: string }> = {
  PENDING: { bg: colors.amberSoft, fg: colors.amber },
  APPROVED: { bg: colors.greenSoft, fg: colors.green },
  SUSPENDED: { bg: colors.redSoft, fg: colors.red },
};

export type OrderFilterKey = 'ALL' | OrderStatus;

/** Filter chips shown on the Orders tab, in the order the shopkeeper thinks about them. */
export const ORDER_FILTERS: { key: OrderFilterKey; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'PLACED', label: 'Placed' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'ON_HOLD', label: 'On hold' },
  { key: 'DISPATCHED', label: 'Dispatched' },
  { key: 'DELIVERED', label: 'Delivered' },
  { key: 'CANCELLED', label: 'Cancelled' },
];

/** One-line summary used under the order number in the list. */
export function orderSummaryLine(order: Order): string {
  const pieces: string[] = [];
  const qty = order.totalQty ?? order.itemCount;
  pieces.push(`${qty} ${qty === 1 ? 'item' : 'items'}`);
  pieces.push(order.paymentMethod === 'COD' ? 'Cash on Delivery' : 'Credit');
  return pieces.join(' · ');
}

/**
 * The shopkeeper-facing timeline: Placed → Approved → Dispatched → Delivered.
 * ON_HOLD and CANCELLED orders get their own step so the current state is obvious.
 */
export interface TimelineStep {
  key: string;
  label: string;
  caption?: string;
  state: 'done' | 'current' | 'pending' | 'danger' | 'warn';
}

export function buildOrderTimeline(order: Order): TimelineStep[] {
  const events = order.events ?? [];
  const eventFor = (status: OrderStatus) => events.find((e) => e.toStatus === status);
  const dispatched = order.dispatchedAt ?? eventFor('DISPATCHED')?.createdAt ?? null;
  const delivered = order.deliveredAt ?? eventFor('DELIVERED')?.createdAt ?? null;
  const approved = eventFor('APPROVED')?.createdAt ?? null;

  const steps: TimelineStep[] = [];
  steps.push({
    key: 'PLACED',
    label: 'Placed',
    caption: 'Order received',
    state: 'done',
  });

  if (order.status === 'ON_HOLD') {
    steps.push({
      key: 'ON_HOLD',
      label: 'On hold',
      caption: eventFor('ON_HOLD')?.note || 'Our team is reviewing this order',
      state: 'current',
    });
    steps.push({ key: 'APPROVED', label: 'Approved', state: 'pending' });
    steps.push({ key: 'DISPATCHED', label: 'Dispatched', state: 'pending' });
    steps.push({ key: 'DELIVERED', label: 'Delivered', state: 'pending' });
    return steps;
  }

  if (order.status === 'CANCELLED') {
    steps.push({
      key: 'CANCELLED',
      label: 'Cancelled',
      caption: order.cancelReason || eventFor('CANCELLED')?.note || 'Order cancelled',
      state: 'danger',
    });
    return steps;
  }

  const reachedApproved = ['APPROVED', 'DISPATCHED', 'DELIVERED'].includes(order.status) || approved != null;
  const reachedDispatched = ['DISPATCHED', 'DELIVERED'].includes(order.status) || dispatched != null;
  const reachedDelivered = order.status === 'DELIVERED' || delivered != null;

  steps.push({
    key: 'APPROVED',
    label: 'Approved',
    state: reachedApproved ? (order.status === 'APPROVED' ? 'current' : 'done') : 'pending',
  });
  steps.push({
    key: 'DISPATCHED',
    label: 'Dispatched',
    state: reachedDispatched ? (order.status === 'DISPATCHED' ? 'current' : 'done') : 'pending',
  });
  steps.push({
    key: 'DELIVERED',
    label: 'Delivered',
    state: reachedDelivered ? 'done' : 'pending',
  });
  return steps;
}

export function paymentHint(order: Order): string {
  if (order.paymentMethod === 'COD') {
    if (order.codCollectedAt) return `Cash collected on delivery (${formatNpr(order.total)}).`;
    return `Pay ${formatNpr(order.total)} in cash to the delivery rider.`;
  }
  if (['PLACED', 'APPROVED', 'ON_HOLD'].includes(order.status)) {
    return `${formatNpr(order.total)} will be added to your khata when the order is dispatched.`;
  }
  if (order.status === 'CANCELLED') return 'This credit order was cancelled and was not added to your khata.';
  return `${formatNpr(order.total)} has been added to your khata.`;
}

export function ledgerEntryLabel(entry: LedgerEntry): string {
  if (entry.note) return entry.note;
  switch (entry.type) {
    case 'CREDIT':
      return 'Credit purchase';
    case 'PAYMENT':
      return 'Payment received';
    case 'ADJUSTMENT':
      return 'Adjustment';
    default:
      return 'Khata entry';
  }
}

export function ledgerEntryKind(entry: LedgerEntry): string {
  switch (entry.type) {
    case 'CREDIT':
      return 'Credit sale';
    case 'PAYMENT':
      return 'Payment received';
    case 'ADJUSTMENT':
      return 'Adjustment';
    default:
      return 'Entry';
  }
}
