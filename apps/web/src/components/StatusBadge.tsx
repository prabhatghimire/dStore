'use client';

import {
  ORDER_STATUS_LABELS,
  RETAILER_STATUS_LABELS,
} from '@/lib/orders';
import type { OrderPaymentMethod, OrderStatus } from '@/lib/types';
import { Badge } from './ui';

const ORDER_STATUS_TONE: Record<OrderStatus, { bg: string; fg: string }> = {
  PLACED: { bg: 'bg-brand-50', fg: 'text-brand' },
  APPROVED: { bg: 'bg-success-50', fg: 'text-success' },
  ON_HOLD: { bg: 'bg-warn-50', fg: 'text-warn' },
  DISPATCHED: { bg: 'bg-navy-50', fg: 'text-navy' },
  DELIVERED: { bg: 'bg-success', fg: 'text-white' },
  CANCELLED: { bg: 'bg-danger-50', fg: 'text-danger' },
};

const RETAILER_STATUS_TONE: Record<string, { bg: string; fg: string }> = {
  PENDING: { bg: 'bg-warn-50', fg: 'text-warn' },
  APPROVED: { bg: 'bg-success-50', fg: 'text-success' },
  SUSPENDED: { bg: 'bg-danger-50', fg: 'text-danger' },
};

export function OrderStatusBadge({
  status,
  size = 'md',
}: {
  status: OrderStatus;
  size?: 'sm' | 'md';
}) {
  const tone = ORDER_STATUS_TONE[status] ?? { bg: 'bg-slate-100', fg: 'text-slate-600' };
  return <Badge label={ORDER_STATUS_LABELS[status] ?? status} bg={tone.bg} fg={tone.fg} size={size} />;
}

export function PaymentMethodBadge({
  method,
  size = 'md',
  short = false,
}: {
  method: OrderPaymentMethod;
  size?: 'sm' | 'md';
  short?: boolean;
}) {
  if (method === 'COD') {
    return (
      <Badge
        label={short ? 'COD' : 'Cash on Delivery'}
        bg="bg-[#EDF0F5]"
        fg="text-[#3B4658]"
        size={size}
        icon="cash"
      />
    );
  }
  return (
    <Badge
      label={short ? 'Credit' : 'Credit (Khata)'}
      bg="bg-[#E8EDF6]"
      fg="text-[#12284C]"
      size={size}
      icon="card"
    />
  );
}

export function RetailerStatusBadge({
  status,
  size = 'md',
}: {
  status: string;
  size?: 'sm' | 'md';
}) {
  const tone = RETAILER_STATUS_TONE[status] ?? { bg: 'bg-[#EDF0F5]', fg: 'text-[#3B4658]' };
  return (
    <Badge
      label={RETAILER_STATUS_LABELS[status] ?? status}
      bg={tone.bg}
      fg={tone.fg}
      size={size}
    />
  );
}
