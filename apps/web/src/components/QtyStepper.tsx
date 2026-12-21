'use client';

import { cx } from '@/lib/format';
import { Icon } from './icons';

interface QtyStepperProps {
  value: number;
  min: number;
  max: number;
  onChange: (next: number) => void;
  /** Compact variant for product cards; default for product detail and cart. */
  size?: 'sm' | 'md';
  /** Overrides the default step of 1 (e.g. MOQ as step). */
  step?: number;
  disableMinus?: boolean;
  disablePlus?: boolean;
  accessibilityLabel?: string;
}

export function QtyStepper({
  value,
  min,
  max,
  onChange,
  size = 'md',
  step = 1,
  disableMinus,
  disablePlus,
  accessibilityLabel = 'Quantity',
}: QtyStepperProps) {
  const canMinus = !disableMinus && value - step >= min;
  const canPlus = !disablePlus && value + step <= max;
  const box = size === 'sm' ? 'h-9 w-9' : 'h-11 w-11';
  const icon = size === 'sm' ? 'h-[15px] w-[15px]' : 'h-[18px] w-[18px]';
  const btn =
    'inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-ink transition hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-canvas disabled:text-slate-400 disabled:hover:bg-canvas';

  return (
    <div className="inline-flex items-center" role="group" aria-label={`${accessibilityLabel} ${value}`}>
      <button
        type="button"
        aria-label="Decrease quantity"
        disabled={!canMinus}
        onClick={() => canMinus && onChange(value - step)}
        className={cx(btn, box)}
      >
        <Icon name="minus" className={icon} />
      </button>
      <span
        className={cx(
          'num select-none px-1 text-center font-bold text-ink',
          size === 'sm' ? 'min-w-[34px] text-sm' : 'min-w-[44px] text-base',
        )}
        aria-live="polite"
      >
        {value}
      </span>
      <button
        type="button"
        aria-label="Increase quantity"
        disabled={!canPlus}
        onClick={() => canPlus && onChange(value + step)}
        className={cx(btn, box)}
      >
        <Icon name="plus" className={icon} />
      </button>
    </div>
  );
}
