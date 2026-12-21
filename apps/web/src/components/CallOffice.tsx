'use client';

import { useSettings } from '@/store/SettingsContext';
import { telHref } from '@/lib/contact';
import { Icon } from './icons';
import { useToast } from './Toast';

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 focus-visible:ring-offset-1';

const VARIANTS = {
  button: 'border border-slate-300 bg-white px-3 py-1.5 text-[13px] text-ink shadow-sm hover:bg-slate-50',
  link: 'text-xs text-muted hover:text-ink',
};

/**
 * Dial the office when a number is configured; otherwise explain that it is not.
 * Renders a real `tel:` link so desktop and mobile browsers can hand it off.
 */
export function CallOfficeButton({
  label = 'Call office',
  variant = 'button',
  className = '',
}: {
  label?: string;
  variant?: 'button' | 'link';
  className?: string;
}) {
  const { settings } = useSettings();
  const { toast } = useToast();
  const href = telHref(settings.officePhone);
  const classes = `${BASE} ${VARIANTS[variant]} ${className}`;

  if (href) {
    return (
      <a href={href} className={classes} aria-label={`Call the dStore office at ${settings.officePhone}`}>
        <Icon name="call" className={variant === 'link' ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
        {label}
      </a>
    );
  }

  return (
    <button
      type="button"
      onClick={() => toast('Phone number for the dStore office is not configured in the app yet.', 'info')}
      className={classes}
    >
      <Icon name="call" className={variant === 'link' ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
      {label}
    </button>
  );
}
