import { ORDER_STATUS_LABEL, cx, formatDateTime } from '@/lib/format';
import type { OrderEvent, OrderStatus } from '@/lib/types';

const dotTone: Record<OrderStatus, string> = {
  PLACED: 'bg-brand ring-brand/20',
  APPROVED: 'bg-indigo-500 ring-indigo-500/20',
  ON_HOLD: 'bg-warn ring-amber-500/20',
  DISPATCHED: 'bg-violet-500 ring-violet-500/20',
  DELIVERED: 'bg-success ring-success/20',
  CANCELLED: 'bg-slate-400 ring-slate-400/20',
};

export function OrderTimeline({ events }: { events: OrderEvent[] }) {
  if (events.length === 0) {
    return <p className="px-4 py-6 text-center text-sm text-muted sm:px-5">No events recorded yet.</p>;
  }
  return (
    <ol className="px-4 py-4 sm:px-5">
      {events.map((e, i) => (
        <li key={e.id} className="relative flex gap-3 pb-5 last:pb-0">
          {i < events.length - 1 && (
            <span className="absolute left-[5px] top-3.5 h-[calc(100%-6px)] w-px bg-slate-200" aria-hidden="true" />
          )}
          <span
            className={cx(
              'relative z-10 mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full ring-4',
              dotTone[e.toStatus],
            )}
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <p className="text-sm font-semibold text-ink">
                {e.fromStatus && e.fromStatus !== e.toStatus
                  ? `${ORDER_STATUS_LABEL[e.fromStatus]} → ${ORDER_STATUS_LABEL[e.toStatus]}`
                  : e.fromStatus === e.toStatus
                    ? `${ORDER_STATUS_LABEL[e.toStatus]} (update)`
                    : `Order ${ORDER_STATUS_LABEL[e.toStatus].toLowerCase()}`}
              </p>
              <time className="whitespace-nowrap text-xs text-muted" dateTime={e.createdAt}>
                {formatDateTime(e.createdAt)}
              </time>
            </div>
            {e.note && <p className="mt-1 text-sm leading-snug text-slate-600">{e.note}</p>}
            <p className="mt-1 text-[11px] font-medium uppercase tracking-wide text-slate-400">
              by {e.actorRole === 'RETAILER' ? 'Retailer' : e.actorRole === 'MANAGER' ? 'Manager' : 'Admin'}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
