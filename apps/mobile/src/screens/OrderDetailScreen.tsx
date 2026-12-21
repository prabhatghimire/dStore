import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { Alert, Linking, StyleSheet, Text, View } from 'react-native';
import { getProduct } from '../api/catalog';
import { errorMessage, isApiError } from '../api/client';
import { getOrder } from '../api/orders';
import { OrderStatusBadge, PaymentMethodBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import {
  Button,
  Card,
  ErrorState,
  KeyValue,
  LoadingState,
  Notice,
  Screen,
  type IconName,
} from '../components/ui';
import { formatDateOnly, formatDateTime, formatNpr, pluralize } from '../lib/format';
import { buildOrderTimeline, paymentHint, TimelineStep } from '../lib/orders';
import { planReorder } from '../lib/reorder';
import { ShopStackParamList } from '../navigation/types';
import { useCart } from '../store/CartContext';
import { colors, radius, spacing, type } from '../theme';
import { Order } from '../types';

type Props = NativeStackScreenProps<ShopStackParamList, 'OrderDetail'>;

const STEP_TONE: Record<TimelineStep['state'], { dot: string; border: string; text: string }> = {
  done: { dot: colors.green, border: colors.green, text: colors.ink },
  current: { dot: colors.blue, border: colors.blue, text: colors.ink },
  pending: { dot: colors.card, border: colors.borderStrong, text: colors.grey },
  danger: { dot: colors.red, border: colors.red, text: colors.red },
  warn: { dot: colors.amber, border: colors.amber, text: colors.amber },
};

function callOffice() {
  Alert.alert('Call the office', 'Phone number for the dStore office is not configured in the app yet.', [{ text: 'OK' }]);
  void Linking.openURL('tel:');
}

function stepTimestamp(order: Order, key: string): string | null {
  const events = order.events ?? [];
  switch (key) {
    case 'PLACED':
      return order.createdAt;
    case 'APPROVED':
      return events.find((e) => e.toStatus === 'APPROVED')?.createdAt ?? null;
    case 'ON_HOLD':
      return events.find((e) => e.toStatus === 'ON_HOLD')?.createdAt ?? null;
    case 'DISPATCHED':
      return order.dispatchedAt ?? events.find((e) => e.toStatus === 'DISPATCHED')?.createdAt ?? null;
    case 'DELIVERED':
      return order.deliveredAt ?? events.find((e) => e.toStatus === 'DELIVERED')?.createdAt ?? null;
    case 'CANCELLED':
      return events.find((e) => e.toStatus === 'CANCELLED')?.createdAt ?? null;
    default:
      return null;
  }
}

function holdNote(order: Order): string | null {
  const events = order.events ?? [];
  const onHold = events.find((e) => e.toStatus === 'ON_HOLD');
  return onHold?.note ?? null;
}

export function OrderDetailScreen({ navigation, route }: Props) {
  const { orderId, orderNo } = route.params;
  const cart = useCart();
  const { showToast } = useToast();
  const [order, setOrder] = useState<Order | null>(null);
  const [reordering, setReordering] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useLayoutEffect(() => {
    navigation.setOptions({ title: order?.orderNo ?? orderNo ?? 'Order details' });
  }, [navigation, order?.orderNo, orderNo]);

  const load = useCallback(
    async (mode: 'initial' | 'refresh') => {
      if (mode === 'initial') {
        setLoading(true);
        setError(null);
        setNotFound(false);
      } else {
        setRefreshing(true);
      }
      try {
        const res = await getOrder(orderId);
        setOrder(res);
        setError(null);
      } catch (err) {
        if (isApiError(err) && (err.status === 404 || err.status === 403)) {
          setNotFound(true);
        } else if (mode === 'refresh') {
          setError(errorMessage(err));
        } else {
          setError(errorMessage(err));
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [orderId],
  );

  useEffect(() => {
    void load('initial');
  }, [load, reloadKey]);

  const handleReorder = async () => {
    if (reordering || !order?.items?.length) return;
    setReordering(true);
    try {
      const entries = await Promise.all(
        order.items.map(async (item) => {
          try {
            return [item.productId, await getProduct(item.productId)] as const;
          } catch {
            // Removed products are reported as skipped below.
            return [item.productId, null] as const;
          }
        }),
      );
      const plan = planReorder(order.items, new Map(entries));
      let added = 0;
      for (const line of plan.lines) {
        const result = cart.addItem(line.product, line.qty);
        if (result.ok) added += 1;
        else plan.skipped.push({ name: line.product.name, reason: 'unavailable' });
      }
      if (added === 0) {
        showToast('None of these items are available right now.', 'info');
      } else if (plan.skipped.length > 0) {
        showToast(
          `Added ${added} ${pluralize(added, 'product')} to your cart. ${plan.skipped.length} unavailable ${pluralize(plan.skipped.length, 'item')} skipped.`,
          'info',
        );
      } else {
        showToast(`Added ${added} ${pluralize(added, 'product')} to your cart.`, 'success');
      }
    } finally {
      setReordering(false);
    }
  };

  if (loading && !order) {
    return (
      <Screen edges={['left', 'right']}>
        <LoadingState label="Loading order…" />
      </Screen>
    );
  }

  if (notFound) {
    return (
      <Screen edges={['left', 'right']}>
        <View style={styles.centered}>
          <View style={styles.notFoundIcon}>
            <Ionicons name="receipt-outline" size={30} color={colors.navy} />
          </View>
          <Text style={[type.section, { marginTop: spacing.lg, textAlign: 'center' }]}>Order not found</Text>
          <Text style={[type.body, { color: colors.grey, textAlign: 'center', marginTop: spacing.xs }]}>
            This order may belong to another shop or is no longer available.
          </Text>
          <Button title="Go back" variant="secondary" onPress={() => navigation.goBack()} style={{ marginTop: spacing.xl, minWidth: 160 }} />
        </View>
      </Screen>
    );
  }

  if (!order) {
    return (
      <Screen edges={['left', 'right']}>
        <ErrorState message={error ?? 'We could not load this order.'} onRetry={() => setReloadKey((k) => k + 1)} />
      </Screen>
    );
  }

  const items = order.items ?? [];
  const timeline = buildOrderTimeline(order);
  const hold = order.status === 'ON_HOLD' ? holdNote(order) : null;
  const canCancel = order.status !== 'DELIVERED' && order.status !== 'CANCELLED';
  const paymentIcon: IconName = order.paymentMethod === 'COD' ? 'cash-outline' : 'card-outline';
  const showDeliveryDate = !!order.deliveryDate;

  return (
    <Screen
      edges={['left', 'right']}
      refreshing={refreshing}
      onRefresh={() => {
        void load('refresh');
      }}
    >
      {error ? (
        <Notice tone="error" message={`Could not refresh: ${error}`} style={{ marginBottom: spacing.md }} />
      ) : null}

      <Card>
        <View style={styles.headRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.orderNo}>{order.orderNo}</Text>
            <Text style={[type.caption, { marginTop: 2 }]}>Placed on {formatDateTime(order.createdAt)}</Text>
          </View>
          <OrderStatusBadge status={order.status} />
        </View>
        <View style={styles.badgeRow}>
          <PaymentMethodBadge method={order.paymentMethod} size="sm" />
        </View>
      </Card>

      {order.status === 'PLACED' ? (
        <Notice
          tone="info"
          icon="time-outline"
          title="Waiting for confirmation"
          message="Our office will call you to confirm this order and the delivery date."
          style={{ marginTop: spacing.md }}
        />
      ) : null}

      {order.status === 'ON_HOLD' ? (
        <Notice
          tone="warn"
          icon="pause-circle-outline"
          title="Order on hold"
          message={hold || 'Our team is reviewing this order and will contact you shortly.'}
          style={{ marginTop: spacing.md }}
        />
      ) : null}

      {order.status === 'CANCELLED' ? (
        <Notice
          tone="error"
          icon="close-circle-outline"
          title="Order cancelled"
          message={order.cancelReason || 'This order was cancelled by our office.'}
          style={{ marginTop: spacing.md }}
        />
      ) : null}

      {order.status !== 'CANCELLED' ? (
        <Notice tone="info" icon={paymentIcon} message={paymentHint(order)} style={{ marginTop: spacing.md }} />
      ) : null}

      <Card style={{ marginTop: spacing.lg }}>
        <Text style={type.section}>Status</Text>
        <View style={{ marginTop: spacing.md }}>
          {timeline.map((step, index) => {
            const tone = STEP_TONE[step.state];
            const time = stepTimestamp(order, step.key);
            const captionParts: string[] = [];
            if (step.caption) captionParts.push(step.caption);
            if (time && step.state !== 'pending') captionParts.push(formatDateTime(time));
            return (
              <View key={step.key} style={styles.timelineRow}>
                <View style={styles.timelineRail}>
                  <View
                    style={[
                      styles.timelineDot,
                      { borderColor: tone.border, backgroundColor: step.state === 'pending' ? colors.card : tone.dot },
                      step.state === 'current' && styles.timelineDotCurrent,
                    ]}
                  >
                    {step.state === 'done' ? <Ionicons name="checkmark" size={11} color={colors.white} /> : null}
                    {step.state === 'danger' ? <Ionicons name="close" size={11} color={colors.white} /> : null}
                  </View>
                  {index < timeline.length - 1 ? (
                    <View
                      style={[
                        styles.timelineLine,
                        { backgroundColor: timeline[index + 1].state === 'pending' ? colors.border : tone.border },
                      ]}
                    />
                  ) : null}
                </View>
                <View style={styles.timelineBody}>
                  <Text style={[type.bodyStrong, { color: tone.text }]}>{step.label}</Text>
                  {captionParts.length > 0 ? (
                    <Text style={[type.caption, { marginTop: 2 }]}>{captionParts.join(' · ')}</Text>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      </Card>

      <Card style={{ marginTop: spacing.lg }}>
        <Text style={type.section}>Items ({order.totalQty ?? order.itemCount})</Text>
        <View style={{ marginTop: spacing.sm }}>
          {items.map((item, index) => (
            <View key={item.id} style={[styles.itemRow, index === 0 && { borderTopWidth: 0 }]}>
              <View style={{ flex: 1 }}>
                <Text style={type.bodyStrong}>{item.productName}</Text>
                <Text style={[type.caption, { marginTop: 2 }]}>
                  {item.qty} {item.unit} × {formatNpr(item.unitPrice)}
                </Text>
              </View>
              <Text style={[type.bodyStrong, { marginLeft: spacing.md }]}>{formatNpr(item.lineTotal)}</Text>
            </View>
          ))}
        </View>
        {items.length > 0 ? (
          <Button
            title={reordering ? 'Adding to cart…' : 'Reorder these items'}
            variant="secondary"
            icon="cart-outline"
            loading={reordering}
            disabled={reordering}
            onPress={() => {
              void handleReorder();
            }}
            style={{ marginTop: spacing.md }}
          />
        ) : null}
        <View style={styles.totals}>
          <KeyValue label="Subtotal" value={formatNpr(order.subtotal)} />
          <KeyValue label="Delivery charge" value={order.deliveryCharge > 0 ? formatNpr(order.deliveryCharge) : 'Free'} />
          <View style={styles.totalDivider} />
          <KeyValue label="Total" value={formatNpr(order.total)} strong />
        </View>
      </Card>

      <Card style={{ marginTop: spacing.lg }}>
        <Text style={type.section}>Delivery</Text>
        <View style={{ marginTop: spacing.sm }}>
          <KeyValue
            label="Requested date"
            value={showDeliveryDate ? formatDateOnly(order.deliveryDate) : 'As soon as possible'}
          />
          {order.dispatchedAt ? <KeyValue label="Dispatched" value={formatDateTime(order.dispatchedAt)} /> : null}
          {order.deliveredAt ? <KeyValue label="Delivered" value={formatDateTime(order.deliveredAt)} /> : null}
          {order.codCollectedAt ? (
            <KeyValue label="Cash collected" value={formatDateTime(order.codCollectedAt)} />
          ) : null}
        </View>
        {order.notes ? (
          <View style={styles.notesBox}>
            <Text style={type.captionStrong}>Your note</Text>
            <Text style={[type.body, { marginTop: 2 }]}>{order.notes}</Text>
          </View>
        ) : null}
      </Card>

      {canCancel ? (
        <Card style={{ marginTop: spacing.lg }}>
          <View style={styles.helpRow}>
            <View style={styles.helpIcon}>
              <Ionicons name="call-outline" size={18} color={colors.navy} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={type.bodyStrong}>Need to change or cancel this order?</Text>
              <Text style={[type.caption, { marginTop: 2 }]}>
                {order.status === 'DISPATCHED'
                  ? 'This order has already been dispatched. Call the office as soon as possible so we can help.'
                  : 'Call the office as soon as possible. Orders can only be cancelled before they are dispatched.'}
              </Text>
            </View>
          </View>
          <Button
            title="Call office"
            variant="secondary"
            icon="call-outline"
            onPress={callOffice}
            style={{ marginTop: spacing.md }}
          />
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  centered: { alignItems: 'center', paddingTop: spacing.huge, paddingHorizontal: spacing.lg },
  notFoundIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headRow: { flexDirection: 'row', alignItems: 'flex-start' },
  orderNo: { ...type.section, fontSize: 18, lineHeight: 24, color: colors.navy },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  timelineRow: { flexDirection: 'row', alignItems: 'stretch' },
  timelineRail: { width: 24, alignItems: 'center' },
  timelineDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  timelineDotCurrent: { width: 20, height: 20, borderRadius: 10, marginTop: 1 },
  timelineLine: { width: 2, flex: 1, marginVertical: 3, marginLeft: 0 },
  timelineBody: { flex: 1, paddingLeft: spacing.md, paddingBottom: spacing.lg },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  totals: { marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  totalDivider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: spacing.xs },
  notesBox: {
    marginTop: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    padding: spacing.md,
  },
  helpRow: { flexDirection: 'row', alignItems: 'flex-start' },
  helpIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.navySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
});
