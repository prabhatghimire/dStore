import React from 'react';
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONE,
  RETAILER_STATUS_LABELS,
  RETAILER_STATUS_TONE,
} from '../lib/orders';
import { OrderPaymentMethod, OrderStatus } from '../types';
import { Badge } from './ui';

export function OrderStatusBadge({ status, size = 'md' }: { status: OrderStatus; size?: 'sm' | 'md' }) {
  const tone = ORDER_STATUS_TONE[status];
  return <Badge label={ORDER_STATUS_LABELS[status]} bg={tone.bg} fg={tone.fg} size={size} />;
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
        bg="#EDF0F5"
        fg="#3B4658"
        size={size}
        icon="cash-outline"
      />
    );
  }
  return <Badge label={short ? 'Credit' : 'Credit (Khata)'} bg="#E8EDF6" fg="#12284C" size={size} icon="card-outline" />;
}

export function RetailerStatusBadge({ status, size = 'md' }: { status: string; size?: 'sm' | 'md' }) {
  const tone = RETAILER_STATUS_TONE[status] ?? { bg: '#EDF0F5', fg: '#3B4658' };
  return <Badge label={RETAILER_STATUS_LABELS[status] ?? status} bg={tone.bg} fg={tone.fg} size={size} />;
}
