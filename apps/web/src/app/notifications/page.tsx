'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/icons';
import { Button, Card, EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/ui';
import {
  errorMessage,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { AppNotification } from '@/lib/types';

const PAGE_SIZE = 20;

export default function NotificationsPage() {
  const router = useRouter();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [total, setTotal] = useState(0);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  const load = useCallback(async (mode: 'initial' | 'more') => {
    const id = ++seq.current;
    if (mode === 'initial') {
      setLoading(true);
      setError(null);
    } else {
      setLoadingMore(true);
    }
    try {
      const skip = mode === 'more' ? items.length : 0;
      const res = await listNotifications({ take: PAGE_SIZE, skip });
      if (id !== seq.current) return;
      setTotal(res.total);
      setUnread(res.unread);
      setItems((prev) =>
        mode === 'more'
          ? [...prev, ...res.items.filter((n) => !prev.some((p) => p.id === n.id))]
          : res.items,
      );
      setError(null);
    } catch (err) {
      if (id === seq.current) setError(errorMessage(err));
    } finally {
      if (id === seq.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
    // `items.length` is only read for "more"; the callback stays stable otherwise.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void load('initial');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openItem = async (n: AppNotification) => {
    if (!n.readAt) {
      try {
        await markNotificationRead(n.id);
        setItems((prev) =>
          prev.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)),
        );
        setUnread((u) => Math.max(0, u - 1));
      } catch {
        // Keep the list usable even if marking read fails.
      }
    }
    if (n.orderId) router.push(`/orders/${n.orderId}`);
  };

  const readAll = async () => {
    if (unread === 0) return;
    try {
      await markAllNotificationsRead();
      const now = new Date().toISOString();
      setItems((prev) => prev.map((x) => (x.readAt ? x : { ...x, readAt: now })));
      setUnread(0);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Notifications"
        subtitle="Order updates from the office"
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              icon="refresh"
              loading={loading}
              onClick={() => {
                void load('initial');
              }}
            >
              Refresh
            </Button>
            {unread > 0 && (
              <Button variant="subtle" size="sm" icon="check" onClick={() => void readAll()}>
                Mark all read
              </Button>
            )}
          </>
        }
      />

      {loading && items.length === 0 ? (
        <LoadingState label="Loading your notifications…" />
      ) : error && items.length === 0 ? (
        <ErrorState
          message={error}
          onRetry={() => {
            void load('initial');
          }}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon="bell"
          title="No notifications yet"
          message="Order updates from the office will appear here."
        />
      ) : (
        <>
          {error && <p className="mb-2 text-xs font-semibold text-danger">Could not refresh: {error}</p>}

          <div className="space-y-3">
            {items.map((n) => (
              <Card key={n.id}>
                <button
                  type="button"
                  onClick={() => {
                    void openItem(n);
                  }}
                  aria-label={n.title}
                  className="flex w-full items-start gap-3 p-4 text-left transition hover:bg-slate-50/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy-50 text-navy">
                    <Icon name="receipt" className="h-[18px] w-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="line-clamp-2 flex-1 text-sm font-semibold text-ink">{n.title}</span>
                      {!n.readAt && <span className="h-2 w-2 shrink-0 rounded-full bg-brand" aria-label="Unread" />}
                    </span>
                    <span className="mt-0.5 line-clamp-3 block text-xs leading-4 text-muted">{n.body}</span>
                    <span className="mt-1 block text-xs text-muted">{formatDateTime(n.createdAt)}</span>
                  </span>
                  {n.orderId && <Icon name="chevronRight" className="mt-1 h-4 w-4 shrink-0 text-muted" />}
                </button>
              </Card>
            ))}
          </div>

          {items.length < total ? (
            <Button
              variant="secondary"
              size="md"
              fullWidth
              className="mt-3"
              loading={loadingMore}
              disabled={loadingMore}
              onClick={() => {
                void load('more');
              }}
            >
              {loadingMore ? 'Loading…' : `Load more (${items.length} of ${total})`}
            </Button>
          ) : (
            <p className="mt-4 text-center text-xs text-muted">You have reached the end.</p>
          )}
        </>
      )}
    </div>
  );
}
