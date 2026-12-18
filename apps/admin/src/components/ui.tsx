'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx, ORDER_STATUS_LABEL, RETAILER_STATUS_LABEL, formatNumber } from '@/lib/format';
import type { OrderPaymentMethod, OrderStatus, RetailerStatus } from '@/lib/types';
import { Icon } from './icons';

// ---------------------------------------------------------------------- button

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'warn' | 'subtle';
type ButtonSize = 'xs' | 'sm' | 'md';

const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'bg-brand text-white hover:bg-brand-dark shadow-sm',
  secondary: 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 shadow-sm',
  ghost: 'text-slate-600 hover:bg-slate-100',
  danger: 'bg-danger text-white hover:bg-red-700 shadow-sm',
  warn: 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100',
  subtle: 'bg-brand-50 text-brand hover:bg-brand/15',
};

const buttonSizes: Record<ButtonSize, string> = {
  xs: 'px-2.5 py-1 text-xs gap-1 rounded-md',
  sm: 'px-3 py-1.5 text-[13px] gap-1.5 rounded-lg',
  md: 'px-4 py-2 text-sm gap-2 rounded-lg',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cx(
        'inline-flex items-center justify-center whitespace-nowrap font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-55',
        buttonVariants[variant],
        buttonSizes[size],
        className,
      )}
      {...rest}
    >
      {loading && <Spinner className="h-3.5 w-3.5" />}
      {children}
    </button>
  );
}

export function Spinner({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg className={cx('animate-spin', className)} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

// ---------------------------------------------------------------------- badges

const orderStatusStyles: Record<OrderStatus, string> = {
  PLACED: 'bg-brand-50 text-brand ring-brand/20',
  APPROVED: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  ON_HOLD: 'bg-warn-50 text-warn ring-amber-600/25',
  DISPATCHED: 'bg-violet-50 text-violet-700 ring-violet-600/20',
  DELIVERED: 'bg-success-50 text-success ring-success/25',
  CANCELLED: 'bg-slate-100 text-slate-500 ring-slate-400/25',
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset',
        orderStatusStyles[status],
      )}
    >
      {ORDER_STATUS_LABEL[status]}
    </span>
  );
}

export function PaymentBadge({ method }: { method: OrderPaymentMethod }) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ring-1 ring-inset',
        method === 'COD'
          ? 'bg-slate-50 text-slate-600 ring-slate-300'
          : 'bg-sky-50 text-sky-700 ring-sky-600/20',
      )}
    >
      {method === 'COD' ? 'COD' : 'Credit'}
    </span>
  );
}

export function RetailerStatusBadge({ status }: { status: RetailerStatus }) {
  const styles: Record<RetailerStatus, string> = {
    PENDING: 'bg-warn-50 text-warn ring-amber-600/25',
    APPROVED: 'bg-success-50 text-success ring-success/25',
    SUSPENDED: 'bg-danger-50 text-danger ring-danger/20',
  };
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset',
        styles[status],
      )}
    >
      {RETAILER_STATUS_LABEL[status]}
    </span>
  );
}

export function StockBadge({
  stockQty,
  threshold,
  showCount = true,
}: {
  stockQty: number;
  threshold: number;
  showCount?: boolean;
}) {
  const out = stockQty <= 0;
  const low = !out && stockQty <= threshold;
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset',
        out && 'bg-danger-50 text-danger ring-danger/20',
        low && 'bg-warn-50 text-warn ring-amber-600/25',
        !out && !low && 'bg-success-50 text-success ring-success/25',
      )}
    >
      {showCount ? formatNumber(stockQty) : null}
      {out ? 'Out of stock' : low ? (showCount ? '· Low' : 'Low') : showCount ? '· In stock' : 'In stock'}
    </span>
  );
}

export function ActivePill({ active }: { active: boolean }) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset',
        active
          ? 'bg-success-50 text-success ring-success/20'
          : 'bg-slate-100 text-slate-500 ring-slate-300',
      )}
    >
      {active ? 'Active' : 'Inactive'}
    </span>
  );
}

// ------------------------------------------------------------------- feedback

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('skeleton', className)} aria-hidden="true" />;
}

export function TableSkeleton({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="overflow-hidden rounded-b-xl">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex items-center gap-4 border-b border-slate-100 px-4 py-3.5 last:border-b-0">
          {Array.from({ length: cols }).map((__, c) => (
            <Skeleton key={c} className={cx('h-4 flex-1', c === 0 && 'max-w-[180px]', c === cols - 1 && 'max-w-[70px]')} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon = 'box',
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: Parameters<typeof Icon>[0]['name'];
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
        <Icon name={icon} className="h-5 w-5" />
      </div>
      <p className="text-sm font-semibold text-slate-800">{title}</p>
      {description && <p className="mt-1 max-w-md text-sm text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-danger-50 text-danger">
        <Icon name="alert" className="h-5 w-5" />
      </div>
      <p className="text-sm font-semibold text-slate-800">Could not load this data</p>
      <p className="mt-1 max-w-md text-sm text-muted">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function InlineError({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-lg border border-danger/25 bg-danger-50 px-3 py-2.5 text-sm text-danger"
    >
      <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="leading-snug">{message}</span>
    </div>
  );
}

// ----------------------------------------------------------------------- modal

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
  width = 'max-w-lg',
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-navy/45 p-4 pt-16 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx('w-full rounded-xl bg-white shadow-pop', width)}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-ink">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
            aria-label="Close dialog"
          >
            <Icon name="close" className="h-4 w-4" />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/60 px-5 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------- pagination

export function Pagination({
  total,
  take,
  skip,
  onChange,
}: {
  total: number;
  take: number;
  skip: number;
  onChange: (skip: number) => void;
}) {
  if (total <= take) {
    return (
      <div className="flex items-center justify-between px-4 py-3 text-xs text-muted">
        <span>
          {total === 0 ? 'No results' : `Showing ${formatNumber(total)} of ${formatNumber(total)}`}
        </span>
      </div>
    );
  }
  const from = skip + 1;
  const to = Math.min(skip + take, total);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-muted">
      <span className="num">
        Showing {formatNumber(from)}–{formatNumber(to)} of {formatNumber(total)}
      </span>
      <div className="flex items-center gap-2">
        <Button size="xs" variant="secondary" disabled={skip === 0} onClick={() => onChange(Math.max(0, skip - take))}>
          Previous
        </Button>
        <Button size="xs" variant="secondary" disabled={to >= total} onClick={() => onChange(skip + take)}>
          Next
        </Button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------ misc

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 transition hover:text-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 rounded"
    >
      <Icon name="back" className="h-4 w-4" />
      {children}
    </Link>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
  back,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-5">
      {back && (
        <div className="mb-2">
          <BackLink href={back.href}>{back.label}</BackLink>
        </div>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold leading-tight tracking-tight text-ink">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function Card({
  title,
  subtitle,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cx('card', className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 sm:px-5">
          <div>
            {title && <h2 className="text-sm font-semibold text-ink">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

export function Field({
  label,
  hint,
  required,
  children,
  className,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={cx('block', className)}>
      <span className="label">
        {label}
        {required && <span className="ml-0.5 text-danger">*</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function Toggle({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 focus-visible:ring-offset-1 disabled:opacity-50',
        checked ? 'bg-success' : 'bg-slate-300',
      )}
    >
      <span
        className={cx(
          'inline-block h-4 w-4 transform rounded-full bg-white shadow transition',
          checked ? 'translate-x-[18px]' : 'translate-x-0.5',
        )}
      />
    </button>
  );
}

export function TabBar<T extends string>({
  tabs,
  value,
  onChange,
  counts,
}: {
  tabs: { key: T; label: string }[];
  value: T;
  onChange: (key: T) => void;
  counts?: Record<string, number>;
}) {
  return (
    <div className="flex gap-1 overflow-x-auto border-b border-slate-200 px-2 sm:px-3" role="tablist">
      {tabs.map((t) => {
        const active = t.key === value;
        const count = counts?.[t.key];
        return (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.key)}
            className={cx(
              'relative flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-2.5 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/40',
              active ? 'text-brand' : 'text-slate-500 hover:text-slate-800',
            )}
          >
            {t.label}
            {count !== undefined && (
              <span
                className={cx(
                  'num rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none',
                  active ? 'bg-brand-50 text-brand' : 'bg-slate-100 text-slate-500',
                )}
              >
                {count}
              </span>
            )}
            {active && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-brand" />}
          </button>
        );
      })}
    </div>
  );
}
