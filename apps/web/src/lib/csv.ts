import { formatDate } from './format';
import { ORDER_STATUS_LABELS, PAYMENT_METHOD_LABELS } from './orders';
import type { Order } from './types';

const HEADER = [
  'Order number',
  'Placed on',
  'Status',
  'Payment',
  'Items',
  'Subtotal',
  'Delivery',
  'Total',
  'Notes',
];

/** Escapes one CSV cell: quotes are doubled and the cell is quoted when needed. */
export function csvCell(value: string | number | null | undefined): string {
  const text = value == null ? '' : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Order list as CSV for the shop's own records (one row per order). */
export function ordersToCsv(orders: Order[]): string {
  const rows = orders.map((order) =>
    [
      order.orderNo,
      formatDate(order.createdAt),
      ORDER_STATUS_LABELS[order.status] ?? order.status,
      PAYMENT_METHOD_LABELS[order.paymentMethod] ?? order.paymentMethod,
      order.totalQty ?? order.itemCount,
      order.subtotal,
      order.deliveryCharge,
      order.total,
      order.notes ?? '',
    ]
      .map(csvCell)
      .join(','),
  );
  return [HEADER.join(','), ...rows].join('\n') + '\n';
}
