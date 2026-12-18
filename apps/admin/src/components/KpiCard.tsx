import Link from 'next/link';
import { cx } from '@/lib/format';
import { Icon } from './icons';
import type { IconName } from './icons';
import { Skeleton } from './ui';

type Tone = 'default' | 'warn' | 'danger' | 'success' | 'brand';

const toneRing: Record<Tone, string> = {
  default: 'text-slate-500 bg-slate-100',
  warn: 'text-warn bg-warn-50',
  danger: 'text-danger bg-danger-50',
  success: 'text-success bg-success-50',
  brand: 'text-brand bg-brand-50',
};

export function KpiCard({
  label,
  value,
  hint,
  href,
  icon,
  tone = 'default',
}: {
  label: string;
  value: string;
  hint?: string;
  href: string;
  icon: IconName;
  tone?: Tone;
}) {
  return (
    <Link
      href={href}
      className="card group flex flex-col gap-2 p-4 transition hover:border-brand/40 hover:shadow-pop focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[13px] font-medium text-slate-600">{label}</p>
        <span className={cx('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', toneRing[tone])}>
          <Icon name={icon} className="h-4 w-4" />
        </span>
      </div>
      <p className="num text-2xl font-bold tracking-tight text-ink">{value}</p>
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </Link>
  );
}

export function KpiSkeleton() {
  return (
    <div className="card flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-8 w-8 rounded-lg" />
      </div>
      <Skeleton className="h-7 w-20" />
      <Skeleton className="h-3 w-28" />
    </div>
  );
}
