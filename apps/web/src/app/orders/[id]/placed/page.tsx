'use client';

import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { Icon } from '@/components/icons';
import type { IconName } from '@/components/icons';
import { Button, Card, LoadingState, Notice } from '@/components/ui';

const NEXT_STEPS: { icon: IconName; title: string; caption: string }[] = [
  {
    icon: 'call',
    title: 'We confirm by phone',
    caption: 'Our office calls you to confirm the items and delivery date.',
  },
  {
    icon: 'cube',
    title: 'We pack and dispatch',
    caption: 'You can follow every status change in the Orders tab.',
  },
  {
    icon: 'cash',
    title: 'Delivery day',
    caption: 'Pay cash to the rider for Cash on Delivery, or it is added to your khata if you chose credit.',
  },
];

export default function OrderPlacedPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading…" />}>
      <OrderPlacedContent />
    </Suspense>
  );
}

function OrderPlacedContent() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const search = useSearchParams();
  const orderId = String(params.id);
  const orderNo = search.get('orderNo') ?? '';

  return (
    <div className="mx-auto flex max-w-lg flex-col items-center py-6">
      <div className="flex h-[88px] w-[88px] items-center justify-center rounded-full bg-success text-white">
        <Icon name="check" className="h-11 w-11" />
      </div>

      <h1 className="mt-6 text-center text-[26px] font-bold leading-8 text-ink">Order placed</h1>
      <p className="mt-1 text-center text-sm text-muted">Thank you — we have received your order.</p>

      {orderNo && (
        <div className="mt-4 rounded-xl bg-navy-50 px-6 py-3 text-center">
          <p className="text-xs font-bold uppercase tracking-[0.06em] text-navy/70">Order number</p>
          <p className="num mt-0.5 text-lg font-bold leading-6 text-navy">{orderNo}</p>
        </div>
      )}

      <Card className="mt-8 w-full">
        <div className="p-4">
          <h2 className="text-base font-bold text-ink">What happens next</h2>
          {NEXT_STEPS.map((item, index) => (
            <div key={item.title} className={`flex items-start ${index === 0 ? 'mt-3' : 'mt-3'}`}>
              <span className="mr-3 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-navy">
                <Icon name={item.icon} className="h-[18px] w-[18px]" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink">{item.title}</p>
                <p className="mt-0.5 text-xs leading-4 text-muted">{item.caption}</p>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Notice
        tone="info"
        icon="bell"
        message="Keep your phone nearby. We will call you if anything in your order needs to change."
        className="mt-4 w-full"
      />

      <div className="mt-8 w-full">
        <Button size="md" fullWidth icon="receipt" onClick={() => router.push(`/orders/${orderId}`)}>
          View order
        </Button>
        <Button variant="secondary" size="md" fullWidth icon="storefront" className="mt-2" onClick={() => router.push('/')}>
          Continue shopping
        </Button>
      </div>
    </div>
  );
}
