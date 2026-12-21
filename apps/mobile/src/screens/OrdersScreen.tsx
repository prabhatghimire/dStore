import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { errorMessage } from '../api/client';
import { listOrders } from '../api/orders';
import { OrderStatusBadge, PaymentMethodBadge } from '../components/StatusBadge';
import { Button, Card, EmptyState, ErrorState, Input, LoadingState, Screen, ScreenTitle } from '../components/ui';
import { formatDate, formatNpr } from '../lib/format';
import { useReorder } from '../hooks/useReorder';
import { ORDER_FILTERS, OrderFilterKey, orderSummaryLine } from '../lib/orders';
import { ShopStackParamList } from '../navigation/types';
import { useTabs } from '../navigation/useTabs';
import { colors, radius, spacing, TOUCH, type } from '../theme';
import { Order, OrderCounts } from '../types';

type Props = NativeStackScreenProps<ShopStackParamList, 'Root'>;

const PAGE_SIZE = 15;

const EMPTY_COUNTS: OrderCounts = {
  ALL: 0,
  PLACED: 0,
  APPROVED: 0,
  ON_HOLD: 0,
  DISPATCHED: 0,
  DELIVERED: 0,
  CANCELLED: 0,
};

const FILTER_EMPTY_COPY: Record<OrderFilterKey, { title: string; message: string }> = {
  ALL: { title: 'No orders yet', message: 'When you place your first order it will show up here.' },
  PLACED: { title: 'No new orders', message: 'Orders waiting for confirmation will appear here.' },
  APPROVED: { title: 'No approved orders', message: 'Orders the office has confirmed will appear here.' },
  ON_HOLD: { title: 'Nothing on hold', message: 'Orders our team is reviewing will appear here.' },
  DISPATCHED: { title: 'Nothing on the way', message: 'Orders out for delivery will appear here.' },
  DELIVERED: { title: 'No delivered orders', message: 'Completed orders will appear here once delivered.' },
  CANCELLED: { title: 'No cancelled orders', message: 'Cancelled orders will appear here for your records.' },
};

export function OrdersScreen({ navigation }: Props) {
  const tabs = useTabs();
  const { reorder, reorderingId } = useReorder();
  const [filter, setFilter] = useState<OrderFilterKey>('ALL');
  const [orders, setOrders] = useState<Order[]>([]);
  const [counts, setCounts] = useState<OrderCounts>(EMPTY_COUNTS);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadedOnce = useRef(false);
  const requestSeq = useRef(0);
  const filterRef = useRef(filter);
  filterRef.current = filter;
  const [searchInput, setSearchInput] = useState('');
  const searchRef = useRef('');

  const load = useCallback(async (mode: 'initial' | 'refresh' | 'more' | 'filter' | 'silent', requestedFilter?: OrderFilterKey) => {
    const activeFilter = requestedFilter ?? filterRef.current;
    const seq = ++requestSeq.current;
    if (mode === 'initial' || mode === 'filter') {
      setLoading(true);
      setError(null);
    }
    if (mode === 'refresh') setRefreshing(true);
    if (mode === 'more') setLoadingMore(true);
    try {
      const skip = mode === 'more' ? orders.length : 0;
      const res = await listOrders({ status: activeFilter, search: searchRef.current || undefined, take: PAGE_SIZE, skip });
      if (seq !== requestSeq.current) return;
      setCounts(res.counts);
      setTotal(res.total);
      if (mode === 'more') {
        setOrders((prev) => {
          const seen = new Set(prev.map((o) => o.id));
          return [...prev, ...res.items.filter((o) => !seen.has(o.id))];
        });
      } else {
        setOrders(res.items);
      }
      setError(null);
      loadedOnce.current = true;
    } catch (err) {
      if (seq !== requestSeq.current) return;
      if (mode === 'refresh' || mode === 'more') {
        setError(errorMessage(err));
      } else if (mode === 'filter' || !loadedOnce.current) {
        setError(errorMessage(err));
        if (mode === 'filter') setOrders([]);
      }
    } finally {
      if (seq === requestSeq.current) {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    }
    // `orders.length` is only read for "more"; keep the callback stable otherwise.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void load('initial');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounce the order-number search before reloading the first page.
  useEffect(() => {
    const term = searchInput.trim();
    if (term === searchRef.current) return;
    const timer = setTimeout(() => {
      searchRef.current = term;
      void load('filter', filterRef.current);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput, load]);

  // Quietly pick up new orders/status changes when the tab regains focus.
  useFocusEffect(
    useCallback(() => {
      if (!loadedOnce.current) return;
      void load('silent');
    }, [load]),
  );

  const selectFilter = (key: OrderFilterKey) => {
    if (key === filter) return;
    setFilter(key);
    void load('filter', key);
  };

  const retry = () => {
    void load(loadedOnce.current ? 'silent' : 'initial');
  };

  const goToCatalog = () => tabs?.navigate('HomeTab', { screen: 'Catalog', params: { title: 'All products' } });

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={() => {
        void load('refresh');
      }}
    // contentStyle={{ paddingTop: spacing.xl }}
    >
      <ScreenTitle title="My orders" subtitle="Track what you ordered and where it is now" />

      <Input
        leftIcon="search-outline"
        placeholder="Search by order number"
        value={searchInput}
        onChangeText={setSearchInput}
        autoCapitalize="characters"
        autoCorrect={false}
        returnKeyType="search"
        containerStyle={{ marginTop: spacing.md }}
        right={
          searchInput.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              onPress={() => setSearchInput('')}
              hitSlop={10}
              style={{ padding: 4 }}
            >
              <Ionicons name="close-circle" size={20} color={colors.grey} />
            </Pressable>
          ) : undefined
        }
      />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipStrip}
        contentContainerStyle={styles.chipRow}
      >
        {ORDER_FILTERS.map((f) => {
          const active = f.key === filter;
          const count = counts[f.key] ?? 0;
          return (
            <Pressable
              key={f.key}
              onPress={() => selectFilter(f.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${f.label} orders, ${count}`}
              style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && { opacity: 0.75 }]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{f.label}</Text>
              {count > 0 || active ? (
                <View style={[styles.chipCount, active && styles.chipCountActive]}>
                  <Text style={[styles.chipCountText, active && styles.chipCountTextActive]}>{count}</Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>

      {loading && orders.length === 0 ? (
        <LoadingState label="Loading your orders…" />
      ) : error && orders.length === 0 ? (
        <ErrorState message={error} onRetry={retry} />
      ) : orders.length === 0 ? (
        searchInput.trim() ? (
          <EmptyState
            icon="search-outline"
            title="No matching orders"
            message={`No orders match “${searchInput.trim()}”. Try a different order number.`}
            actionLabel="Clear search"
            onAction={() => setSearchInput('')}
          />
        ) : (
          <EmptyState
            icon="receipt-outline"
            title={FILTER_EMPTY_COPY[filter].title}
            message={FILTER_EMPTY_COPY[filter].message}
            actionLabel={filter === 'ALL' ? 'Browse products' : undefined}
            onAction={filter === 'ALL' ? goToCatalog : undefined}
          />
        )
      ) : (
        <>
          {error ? (
            <View style={styles.inlineError}>
              <Text style={styles.inlineErrorText} onPress={retry}>
                {error} Tap to retry.
              </Text>
            </View>
          ) : null}

          {orders.map((order) => {
            const openOrder = () =>
              navigation.navigate('OrderDetail', { orderId: order.id, orderNo: order.orderNo });
            const busy = reorderingId === order.id;
            return (
              <Card key={order.id} style={styles.orderCard}>
                <Pressable
                  onPress={openOrder}
                  accessibilityRole="button"
                  accessibilityLabel={`Order ${order.orderNo}`}
                  style={({ pressed }) => [pressed && { opacity: 0.85 }]}
                >
                  <View style={styles.orderTop}>
                    <Text style={styles.orderNo}>{order.orderNo}</Text>
                    <OrderStatusBadge status={order.status} size="sm" />
                  </View>
                  <Text style={[type.body, { marginTop: spacing.sm }]}>{orderSummaryLine(order)}</Text>
                  <Text style={[type.caption, { marginTop: 2 }]}>Placed on {formatDate(order.createdAt)}</Text>
                </Pressable>
                <View style={styles.orderBottom}>
                  <PaymentMethodBadge method={order.paymentMethod} size="sm" short />
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text style={styles.orderTotal}>{formatNpr(order.total)}</Text>
                    <Pressable
                      onPress={openOrder}
                      accessibilityRole="button"
                      accessibilityLabel={`View order ${order.orderNo}`}
                      hitSlop={8}
                      style={{ marginLeft: spacing.xs }}
                    >
                      <Ionicons name="chevron-forward" size={16} color={colors.grey} />
                    </Pressable>
                  </View>
                </View>
                <Button
                  title={busy ? 'Adding…' : 'Buy again'}
                  variant="secondary"
                  size="sm"
                  icon="refresh-outline"
                  loading={busy}
                  disabled={reorderingId !== null}
                  onPress={() => {
                    void reorder(order.id);
                  }}
                  style={{ marginTop: spacing.sm, alignSelf: 'flex-start' }}
                />
              </Card>
            );
          })}

          {orders.length < total ? (
            <Button
              title={`Load more (${orders.length} of ${total})`}
              variant="secondary"
              loading={loadingMore}
              disabled={loadingMore}
              onPress={() => {
                void load('more');
              }}
              style={{ marginTop: spacing.sm }}
            />
          ) : (
            <Text style={styles.endNote}>
              {total === 1 ? 'That is your only order.' : `That is all ${total} orders.`}
            </Text>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chipStrip: { marginTop: spacing.lg, marginHorizontal: -spacing.lg },
  chipRow: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 38,
    paddingHorizontal: spacing.md,
    borderRadius: radius.chip,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { ...type.body, fontWeight: '600', color: colors.ink },
  chipTextActive: { color: colors.white },
  chipCount: {
    marginLeft: 6,
    minWidth: 20,
    paddingHorizontal: 5,
    height: 20,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipCountActive: { backgroundColor: 'rgba(255,255,255,0.2)' },
  chipCountText: { fontSize: 11, lineHeight: 14, fontWeight: '700', color: colors.grey },
  chipCountTextActive: { color: colors.white },
  orderCard: { marginTop: spacing.md },
  orderTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  orderNo: { ...type.section, fontSize: 15, lineHeight: 20, color: colors.navy },
  orderBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  orderTotal: { ...type.bodyStrong, fontSize: 15, color: colors.ink },
  inlineError: {
    backgroundColor: colors.redSoft,
    borderRadius: radius.card,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  inlineErrorText: { ...type.caption, color: colors.red, fontWeight: '600' },
  endNote: { ...type.caption, textAlign: 'center', marginTop: spacing.lg },
});
