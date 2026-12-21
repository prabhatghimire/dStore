'use client';

import Link from 'next/link';
import { forwardRef, useEffect, useId } from 'react';
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  TextareaHTMLAttributes,
} from 'react';
import { cx, formatNumber } from '@/lib/format';
import { Icon } from './icons';
import type { IconName } from './icons';

// ---------------------------------------------------------------------- button

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'danger'
  | 'warn'
  | 'subtle'
  | 'success'
  | 'outline';
export type ButtonSize = 'xs' | 'sm' | 'md';

const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'bg-brand text-white hover:bg-brand-dark shadow-sm',
  secondary: 'border border-slate-300 bg-white text-ink hover:bg-slate-50 shadow-sm',
  ghost: 'text-slate-600 hover:bg-slate-100',
  danger: 'bg-danger text-white hover:bg-red-700 shadow-sm',
  warn: 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100',
  subtle: 'bg-brand-50 text-brand hover:bg-brand/15',
  success: 'bg-success text-white hover:bg-green-800 shadow-sm',
  outline: 'border border-brand bg-white text-brand hover:bg-brand-50',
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
  icon?: IconName;
  iconRight?: IconName;
  fullWidth?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className,
  children,
  type = 'button',
  icon,
  iconRight,
  fullWidth = false,
  ...rest
}: ButtonProps) {
  const iconClass = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cx(
        'inline-flex items-center justify-center whitespace-nowrap font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-55',
        buttonVariants[variant],
        buttonSizes[size],
        fullWidth && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? (
        <Spinner className={iconClass} />
      ) : (
        <>
          {icon && <Icon name={icon} className={cx(iconClass, 'shrink-0')} />}
          {children}
          {iconRight && <Icon name={iconRight} className={cx(iconClass, 'shrink-0')} />}
        </>
      )}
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

export function Badge({
  label,
  bg,
  fg,
  size = 'md',
  icon,
  className,
}: {
  label: string;
  /** Tailwind background class (e.g. `bg-warn-50`). */
  bg: string;
  /** Tailwind text class (e.g. `text-warn`). */
  fg: string;
  size?: 'sm' | 'md';
  icon?: IconName;
  className?: string;
}) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full font-bold leading-none',
        bg,
        fg,
        size === 'sm' ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-[5px] text-xs',
        className,
      )}
    >
      {icon && <Icon name={icon} className={size === 'sm' ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'} />}
      {label}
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
            <Skeleton
              key={c}
              className={cx('h-4 flex-1', c === 0 && 'max-w-[180px]', c === cols - 1 && 'max-w-[70px]')}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function Notice({
  tone = 'info',
  message,
  title,
  icon,
  onDismiss,
  actionLabel,
  onAction,
  className,
}: {
  tone?: 'info' | 'warn' | 'error' | 'success';
  message: string;
  title?: string;
  icon?: IconName;
  onDismiss?: () => void;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}) {
  const tones: Record<'info' | 'warn' | 'error' | 'success', { cls: string; icon: IconName }> = {
    info: { cls: 'bg-brand-50 text-brand', icon: 'information' },
    warn: { cls: 'bg-warn-50 text-warn', icon: 'alertCircle' },
    error: { cls: 'bg-danger-50 text-danger', icon: 'closeCircle' },
    success: { cls: 'bg-success-50 text-success', icon: 'checkCircle' },
  };
  const t = tones[tone];
  return (
    <div role="alert" className={cx('flex items-start gap-2 rounded-xl p-3', t.cls, className)}>
      <Icon name={icon ?? t.icon} className="mt-0.5 h-[18px] w-[18px] shrink-0" />
      <div className="min-w-0 flex-1">
        {title && <p className="text-[13px] font-bold leading-[18px]">{title}</p>}
        <p className="text-[13px] leading-[19px]">{message}</p>
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="mt-2 rounded text-[13px] font-bold underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-current/40"
          >
            {actionLabel}
          </button>
        )}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="-mr-0.5 -mt-0.5 rounded p-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-current/40"
        >
          <Icon name="close" className="h-[18px] w-[18px]" />
        </button>
      )}
    </div>
  );
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center" role="status">
      <Spinner className="h-7 w-7 text-brand" />
      <p className="mt-3 text-sm text-muted">{label}</p>
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
  retryLabel = 'Try again',
  title = 'Something went wrong',
  compact = false,
}: {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  title?: string;
  compact?: boolean;
}) {
  return (
    <div
      role="alert"
      className={cx(
        'flex flex-col items-center justify-center px-6 text-center',
        compact ? 'py-6' : 'py-12',
      )}
    >
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-danger-50 text-danger">
        <Icon name="cloudOffline" className="h-7 w-7" />
      </div>
      <p className="mt-3 text-base font-bold text-ink">{title}</p>
      <p className="mt-1 max-w-sm text-sm leading-5 text-muted">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" icon="refresh" className="mt-4 min-w-[150px]" onClick={onRetry}>
          {retryLabel}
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

export function EmptyState({
  icon = 'box',
  title,
  description,
  message,
  action,
  actionLabel,
  onAction,
  className,
}: {
  icon?: IconName;
  title: string;
  description?: string;
  /** Mobile-style alias for `description`. */
  message?: string;
  action?: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}) {
  const text = description ?? message;
  return (
    <div className={cx('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-canvas text-navy">
        <Icon name={icon} className="h-7 w-7" />
      </div>
      <p className="mt-3 text-base font-bold text-ink">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm leading-5 text-muted">{text}</p>}
      {action ? (
        <div className="mt-4">{action}</div>
      ) : actionLabel && onAction ? (
        <Button className="mt-4 min-w-[160px]" onClick={onAction}>
          {actionLabel}
        </Button>
      ) : null}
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
            <h2 className="text-base font-bold text-ink">{title}</h2>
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
          <div className="flex flex-wrap items-center justify-end gap-2 rounded-b-xl border-t border-slate-200 bg-slate-50/60 px-5 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ pagination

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
      className="inline-flex items-center gap-1 rounded text-sm font-medium text-slate-500 transition hover:text-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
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

export function ScreenTitle({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
}) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <div className="min-w-0 flex-1">
        <h1 className="text-[22px] font-bold leading-7 text-ink">{title}</h1>
        {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

export function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onAction,
  className,
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}) {
  return (
    <div className={cx('mb-2 flex items-center justify-between gap-3', className)}>
      <div className="min-w-0 flex-1">
        <h2 className="text-base font-bold leading-[22px] text-ink">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="rounded px-1 py-1 text-[13px] font-bold text-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
        >
          {actionLabel}
        </button>
      )}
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

export function Divider({ className }: { className?: string }) {
  return <hr className={cx('border-slate-200', className)} />;
}

export function KeyValue({
  label,
  value,
  strong,
  tone,
  className,
}: {
  label: string;
  value: string;
  strong?: boolean;
  /** Tailwind text class override. */
  tone?: string;
  className?: string;
}) {
  return (
    <div className={cx('flex items-center justify-between gap-3 py-[5px]', className)}>
      <span
        className={cx(
          'min-w-0 break-words text-sm',
          strong ? 'font-bold text-ink' : 'text-muted',
        )}
      >
        {label}
      </span>
      <span
        className={cx(
          'shrink-0 text-right text-sm',
          strong ? 'font-bold text-ink' : 'font-normal text-ink',
          tone,
        )}
      >
        {value}
      </span>
    </div>
  );
}

export function Field({
  label,
  hint,
  required,
  optional,
  error,
  children,
  className,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  optional?: boolean;
  error?: string | null;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-1 flex items-center justify-between gap-2">
        <span className="text-[13px] font-semibold leading-[18px] text-ink">
          {label}
          {required && <span className="ml-0.5 text-danger">*</span>}
        </span>
        {optional && <span className="text-[11px] leading-4 text-muted">optional</span>}
      </span>
      {children}
      {error ? (
        <span className="mt-1 block text-xs leading-4 text-danger" aria-live="polite">
          {error}
        </span>
      ) : hint ? (
        <span className="mt-1 block text-xs leading-4 text-muted">{hint}</span>
      ) : null}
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

// ----------------------------------------------------------------------- input

type NativeInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'className'> &
  Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'className'>;

export interface InputProps extends NativeInputProps {
  label?: string;
  hint?: string;
  error?: string | null;
  optional?: boolean;
  leftIcon?: IconName;
  right?: ReactNode;
  className?: string;
  inputClassName?: string;
  multiline?: boolean;
}

export const Input = forwardRef<HTMLInputElement | HTMLTextAreaElement, InputProps>(function Input(
  {
    label,
    hint,
    error,
    optional,
    leftIcon,
    right,
    className,
    inputClassName,
    multiline = false,
    id,
    ...rest
  },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;

  return (
    <div className={cx('block', className)}>
      {label && (
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label htmlFor={inputId} className="text-[13px] font-semibold leading-[18px] text-ink">
            {label}
          </label>
          {optional && <span className="text-[11px] leading-4 text-muted">optional</span>}
        </div>
      )}
      <div className="relative">
        {leftIcon && (
          <Icon
            name={leftIcon}
            className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted"
          />
        )}
        {multiline ? (
          <textarea
            {...(rest as TextareaHTMLAttributes<HTMLTextAreaElement>)}
            id={inputId}
            ref={ref as React.Ref<HTMLTextAreaElement>}
            aria-label={!label ? rest['aria-label'] ?? rest.placeholder : undefined}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            rows={rest.rows ?? 4}
            className={cx(
              'input min-h-[96px] resize-y leading-5',
              leftIcon && 'pl-10',
              right ? 'pr-10' : undefined,
              error && 'input-error',
              inputClassName,
            )}
          />
        ) : (
          <input
            {...(rest as InputHTMLAttributes<HTMLInputElement>)}
            id={inputId}
            ref={ref as React.Ref<HTMLInputElement>}
            aria-label={!label ? rest['aria-label'] ?? rest.placeholder : undefined}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            className={cx(
              'input',
              leftIcon && 'pl-10',
              right ? 'pr-10' : undefined,
              error && 'input-error',
              inputClassName,
            )}
          />
        )}
        {right && <div className="absolute right-2 top-1/2 -translate-y-1/2">{right}</div>}
      </div>
      {error ? (
        <p id={`${inputId}-error`} className="mt-1.5 text-xs leading-4 text-danger" aria-live="polite">
          {error}
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="mt-1.5 text-xs leading-4 text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
});
