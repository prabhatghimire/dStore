import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { errorMessage } from '../api/client';
import { listNotifications, markAllNotificationsRead, markNotificationRead } from '../api/notifications';
import { useToast } from '../components/Toast';
import { Button, Card, EmptyState, ErrorState, LoadingState, Screen, ScreenTitle } from '../components/ui';
import { formatDateTime } from '../lib/format';
import { ShopStackParamList } from '../navigation/types';
import { colors, radius, spacing, type } from '../theme';
import { AppNotification } from '../types';

type Props = NativeStackScreenProps<ShopStackParamList, 'Notifications'>;

const PAGE_SIZE = 20;

export function NotificationsScreen({ navigation }: Props) {
  const { showToast } = useToast();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [total, setTotal] = useState(0);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  const load = useCallback(async (mode: 'initial' | 'refresh' | 'more') => {
    const id = ++seq.current;
    if (mode === 'initial') {
      setLoading(true);
      setError(null);
    }
    if (mode === 'refresh') setRefreshing(true);
    if (mode === 'more') setLoadingMore(true);
    try {
      const skip = mode === 'more' ? items.length : 0;
      const res = await listNotifications({ take: PAGE_SIZE, skip });
      if (id !== seq.current) return;
      setTotal(res.total);
      setUnread(res.unread);
      if (mode === 'more') {
        setItems((prev) => {
          const seen = new Set(prev.map((n) => n.id));
          return [...prev, ...res.items.filter((n) => !seen.has(n.id))];
        });
      } else {
        setItems(res.items);
      }
      setError(null);
    } catch (err) {
      if (id === seq.current) setError(errorMessage(err));
    } finally {
      if (id === seq.current) {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    }
    // `items.length` is only read for "more"; the callback stays stable otherwise.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void load('initial');
  }, [load]);

  const openItem = async (n: AppNotification) => {
    if (!n.readAt) {
      try {
        await markNotificationRead(n.id);
        setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)));
        setUnread((u) => Math.max(0, u - 1));
      } catch {
        // Keep the list usable even if marking read fails.
      }
    }
    if (n.orderId) navigation.navigate('OrderDetail', { orderId: n.orderId });
  };

  const readAll = async () => {
    if (unread === 0) return;
    try {
      await markAllNotificationsRead();
      const now = new Date().toISOString();
      setItems((prev) => prev.map((x) => (x.readAt ? x : { ...x, readAt: now })));
      setUnread(0);
      showToast('All notifications marked read.', 'success');
    } catch (err) {
      showToast(errorMessage(err), 'error');
    }
  };

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={() => {
        void load('refresh');
      }}
      contentStyle={{ paddingTop: spacing.xl }}
    >
      <ScreenTitle
        title="Notifications"
        subtitle="Order updates from the office"
        right={
          unread > 0 ? (
            <Pressable onPress={readAll} accessibilityRole="button" hitSlop={8} style={{ minHeight: 36, justifyContent: 'center' }}>
              <Text style={styles.markAll}>Mark all read</Text>
            </Pressable>
          ) : undefined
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
          icon="notifications-outline"
          title="No notifications yet"
          message="Order updates from the office will appear here."
        />
      ) : (
        <>
          {error ? (
            <Text style={[type.caption, { color: colors.red, marginBottom: spacing.sm }]}>
              Could not refresh: {error}
            </Text>
          ) : null}

          {items.map((n) => (
            <Card key={n.id} style={styles.card}>
              <Pressable
                onPress={() => {
                  void openItem(n);
                }}
                accessibilityRole="button"
                accessibilityLabel={n.title}
                style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}
              >
                <View style={styles.iconBox}>
                  <Ionicons name="receipt-outline" size={18} color={colors.navy} />
                </View>
                <View style={{ flex: 1, marginLeft: spacing.md, minWidth: 0 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text style={[type.bodyStrong, { flex: 1 }]} numberOfLines={2}>
                      {n.title}
                    </Text>
                    {!n.readAt ? <View style={styles.dot} /> : null}
                  </View>
                  <Text style={[type.caption, { marginTop: 2 }]} numberOfLines={3}>
                    {n.body}
                  </Text>
                  <Text style={[type.caption, { marginTop: 3, color: colors.grey }]}>
                    {formatDateTime(n.createdAt)}
                  </Text>
                </View>
                {n.orderId ? (
                  <Ionicons name="chevron-forward" size={16} color={colors.grey} style={{ marginTop: 4 }} />
                ) : null}
              </Pressable>
            </Card>
          ))}

          {items.length < total ? (
            <Button
              title={`Load more (${items.length} of ${total})`}
              variant="secondary"
              loading={loadingMore}
              disabled={loadingMore}
              onPress={() => {
                void load('more');
              }}
              style={{ marginTop: spacing.sm }}
            />
          ) : (
            <Text style={styles.endNote}>You have reached the end.</Text>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: spacing.sm, padding: spacing.md },
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.navySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 8, height: 8, borderRadius: radius.pill, backgroundColor: colors.blue, marginLeft: spacing.sm },
  markAll: { color: colors.blue, fontWeight: '700', fontSize: 13 },
  endNote: { ...type.caption, textAlign: 'center', marginTop: spacing.md },
});
