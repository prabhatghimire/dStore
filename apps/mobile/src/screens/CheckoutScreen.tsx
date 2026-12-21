import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { errorMessage, isNetworkError } from '../api/client';
import { getKhata } from '../api/khata';
import { createOrder } from '../api/orders';
import { capture } from '../lib/analytics';
import { useToast } from '../components/Toast';
import {
  Button,
  Card,
  EmptyState,
  Input,
  KeyValue,
  Notice,
  Screen,
  SectionHeader,
  type IconName,
} from '../components/ui';
import { telHref } from '../lib/contact';
import { addDays, formatDate, formatNpr, localNoonIso, relativeDayLabel, roundMoney, startOfDay } from '../lib/format';
import { ShopStackParamList } from '../navigation/types';
import { useTabs } from '../navigation/useTabs';
import { useAuth } from '../store/AuthContext';
import { useCart } from '../store/CartContext';
import { useSettings } from '../store/SettingsContext';
import { cardBase, colors, radius, spacing, TOUCH, type } from '../theme';
import { KhataStatement, OrderPaymentMethod } from '../types';

type Props = NativeStackScreenProps<ShopStackParamList, 'Checkout'>;

type DateChoice = 'today' | 'tomorrow' | 'pick';

const NOTES_MAX = 500;

export function CheckoutScreen({ navigation }: Props) {
  const cart = useCart();
  const { retailer, refreshProfile } = useAuth();
  const { settings, refresh: refreshSettings } = useSettings();
  const tabs = useTabs();
  const { showToast } = useToast();

  const today = useMemo(() => startOfDay(new Date()), []);
  const [khata, setKhata] = useState<KhataStatement | null>(null);
  const [khataLoading, setKhataLoading] = useState(true);
  const [method, setMethod] = useState<OrderPaymentMethod>('COD');
  const [dateChoice, setDateChoice] = useState<DateChoice>('today');
  const [pickedDate, setPickedDate] = useState<Date>(() => addDays(startOfDay(new Date()), 2));
  const [showPicker, setShowPicker] = useState(false);
  const [notes, setNotes] = useState('');
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Live credit figures + live settings when the screen opens.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      setKhataLoading(true);
      getKhata({ take: 1 })
        .then((res) => {
          if (!cancelled) setKhata(res);
        })
        .catch(() => {
          // Fall back to the cached retailer figures below.
        })
        .finally(() => {
          if (!cancelled) setKhataLoading(false);
        });
      void refreshSettings();
      return () => {
        cancelled = true;
      };
    }, [refreshSettings]),
  );

  const subtotal = cart.subtotal;
  const deliveryCharge = subtotal >= settings.freeDeliveryAbove ? 0 : settings.deliveryCharge;
  const total = roundMoney(subtotal + deliveryCharge);
  const belowMinimum = subtotal < settings.minOrderValue;
  const shortfall = roundMoney(Math.max(0, settings.minOrderValue - subtotal));

  const availableCredit = khata
    ? khata.availableCredit
    : retailer
      ? roundMoney(Math.max(0, retailer.creditLimit - retailer.outstanding))
      : 0;
  const creditLimit = khata ? khata.creditLimit : retailer?.creditLimit ?? 0;
  const pendingCredit = khata?.pendingCredit ?? 0;
  const creditEnough = availableCredit >= total;
  const creditRemaining = roundMoney(Math.max(0, availableCredit - total));

  // If credit stops covering the order (e.g. stock sync changed the total), fall back to COD.
  useEffect(() => {
    if (method === 'CREDIT' && !khataLoading && !creditEnough) setMethod('COD');
  }, [method, khataLoading, creditEnough]);

  const selectedDate = useMemo(() => {
    if (dateChoice === 'today') return today;
    if (dateChoice === 'tomorrow') return addDays(today, 1);
    return startOfDay(pickedDate);
  }, [dateChoice, pickedDate, today]);

  const invalidLine = cart.lines.find((l) => l.product.stockQty < l.product.moq);
  const canPlace = !placing && cart.lines.length > 0 && !belowMinimum && !invalidLine && (method === 'COD' || (creditEnough && !khataLoading));

  const handlePickDate = () => {
    setDateChoice('pick');
    setShowPicker(true);
  };

  const onDateChange = (event: DateTimePickerEvent, date?: Date) => {
    if (Platform.OS === 'android') {
      setShowPicker(false);
      if (event.type === 'set' && date) {
        setPickedDate(startOfDay(date));
        setDateChoice('pick');
      } else if (event.type === 'dismissed' && !pickedDate) {
        setDateChoice('today');
      }
      return;
    }
    if (date) {
      // Never allow a date in the past on iOS inline calendars.
      const next = startOfDay(date);
      setPickedDate(next.getTime() < today.getTime() ? today : next);
    }
  };

  const handlePlaceOrder = async () => {
    if (!canPlace) return;
    setPlacing(true);
    setError(null);
    try {
      const order = await createOrder({
        items: cart.lines.map((l) => ({ productId: l.product.id, qty: l.qty })),
        paymentMethod: method,
        notes: notes.trim() ? notes.trim() : undefined,
        deliveryDate: localNoonIso(selectedDate),
      });
      capture('order_placed', {
        order_id: order.id,
        payment_method: method,
        total: order.total,
        item_count: cart.lines.length,
      });
      cart.clear();
      void refreshProfile();
      navigation.replace('OrderPlaced', { orderId: order.id, orderNo: order.orderNo });
    } catch (err) {
      const message = isNetworkError(err)
        ? "Your order was not sent because we couldn't reach dStore. Check your connection and try again."
        : errorMessage(err);
      setError(message);
      if (!isNetworkError(err)) {
        // Stock or credit may have moved; refresh the figures behind the error.
        getKhata({ take: 1 })
          .then(setKhata)
          .catch(() => undefined);
      }
    } finally {
      setPlacing(false);
    }
  };

  const handleCallOffice = () => {
    const href = telHref(settings.officePhone);
    if (!href) {
      Alert.alert('Call the office', 'Phone number for the dStore office is not configured in the app yet.', [{ text: 'OK' }]);
      return;
    }
    void Linking.openURL(href);
  };

  if (cart.lines.length === 0 && !placing) {
    return (
      <Screen scroll={false} edges={['left', 'right']}>
        <EmptyState
          icon="cart-outline"
          title="Nothing to check out"
          message="Your cart is empty. Add products before placing an order."
          actionLabel="Browse products"
          onAction={() => tabs?.navigate('HomeTab', { screen: 'Catalog', params: { title: 'All products' } })}
        />
      </Screen>
    );
  }

  const deliveryLabel = relativeDayLabel(selectedDate);
  const deliveryFull = formatDate(selectedDate);

  const footer = (
    <View>
      {error ? (
        <Notice
          tone="error"
          message={error}
          onDismiss={() => setError(null)}
          style={{ marginBottom: spacing.md }}
        />
      ) : null}
      <View style={styles.footerTotalRow}>
        <View>
          <Text style={type.caption}>Total to pay</Text>
          <Text style={type.section}>{formatNpr(total)}</Text>
        </View>
        <Text style={[type.caption, { flex: 1, textAlign: 'right', marginLeft: spacing.md }]} numberOfLines={2}>
          {method === 'COD' ? 'Cash on delivery' : 'On khata credit'}
          {'\n'}Delivery {deliveryLabel}
        </Text>
      </View>
      <Button
        title={placing ? 'Placing order…' : belowMinimum ? `Add ${formatNpr(shortfall)} more to order` : 'Place order'}
        size="lg"
        fullWidth
        icon={placing ? undefined : 'checkmark-circle-outline'}
        loading={placing}
        disabled={!canPlace}
        onPress={handlePlaceOrder}
      />
    </View>
  );

  return (
    <Screen
      edges={['top']}
      keyboard
      footer={footer}
      contentStyle={{ paddingBottom: spacing.xl }}
      onRefresh={async () => {
        const [res] = await Promise.allSettled([getKhata({ take: 1 })]);
        if (res.status === 'fulfilled') setKhata(res.value);
        await refreshSettings();
      }}
    >
      {/* Payment method */}
      <Card style={{ marginBottom: spacing.md }}>
        <SectionHeader title="How will you pay?" subtitle="Choose cash on delivery or your khata credit" />

        <PaymentOption
          icon="cash-outline"
          title="Cash on Delivery"
          description={`Pay ${formatNpr(total)} in cash to the delivery rider when your order arrives.`}
          selected={method === 'COD'}
          onPress={() => setMethod('COD')}
        />

        <PaymentOption
          icon="card-outline"
          title="Credit (Khata)"
          description={
            khataLoading
              ? 'Checking your khata…'
              : creditEnough
                ? `Added to your khata when the order is dispatched. ${formatNpr(availableCredit)} available of ${formatNpr(creditLimit)} limit.`
                : availableCredit <= 0
                  ? `Your credit limit (${formatNpr(creditLimit)}) is fully used. Choose Cash on Delivery or pay your khata first.`
                  : `You can order up to ${formatNpr(availableCredit)} on credit, but this order is ${formatNpr(total)}. Choose Cash on Delivery or pay your khata first.`
          }
          selected={method === 'CREDIT'}
          disabled={!creditEnough || khataLoading}
          onPress={() => setMethod('CREDIT')}
          footerNote={
            method === 'CREDIT' && creditEnough
              ? `Remaining credit after this order: ${formatNpr(creditRemaining)}`
              : pendingCredit > 0
                ? `${formatNpr(pendingCredit)} of your limit is reserved for credit orders waiting for dispatch.`
                : undefined
          }
        />

        {method === 'CREDIT' && creditEnough ? (
          <Notice
            tone="info"
            icon="information-circle-outline"
            message="Credit orders are added to your khata only when the office dispatches them. You can cancel or the office may put the order on hold before dispatch."
            style={{ marginTop: spacing.sm }}
          />
        ) : null}
      </Card>

      {/* Delivery date */}
      <Card style={{ marginBottom: spacing.md }}>
        <SectionHeader title="Requested delivery date" subtitle="The office confirms the exact delivery day" />
        <View style={styles.dateChips}>
          <DateChip label="Today" active={dateChoice === 'today'} onPress={() => { setDateChoice('today'); setShowPicker(false); }} />
          <DateChip label="Tomorrow" active={dateChoice === 'tomorrow'} onPress={() => { setDateChoice('tomorrow'); setShowPicker(false); }} />
          <DateChip
            label={dateChoice === 'pick' && pickedDate ? formatDate(pickedDate) : 'Pick date'}
            icon="calendar-outline"
            active={dateChoice === 'pick'}
            onPress={handlePickDate}
          />
        </View>
        <Text style={[type.caption, { marginTop: spacing.md }]}>
          Requested for <Text style={{ color: colors.ink, fontWeight: '700' }}>{deliveryLabel === deliveryFull ? deliveryFull : `${deliveryLabel}, ${deliveryFull}`}</Text>
          {dateChoice === 'pick' && pickedDate && pickedDate.getTime() > today.getTime() + 86400000 ? ` (${relativeDayLabel(pickedDate)})` : ''}
        </Text>

        {showPicker ? (
          <View style={{ marginTop: spacing.sm }}>
            <DateTimePicker
              value={pickedDate}
              mode="date"
              minimumDate={today}
              display={Platform.OS === 'ios' ? 'inline' : 'default'}
              onChange={onDateChange}
              accentColor={colors.blue}
            />
            {Platform.OS === 'ios' ? (
              <Button title="Done" variant="secondary" size="sm" onPress={() => setShowPicker(false)} style={{ alignSelf: 'flex-end', marginTop: spacing.xs }} />
            ) : null}
          </View>
        ) : null}
      </Card>

      {/* Notes */}
      <Card style={{ marginBottom: spacing.md }}>
        <SectionHeader title="Notes for the office" subtitle="Optional" />
        <Input
          multiline
          value={notes}
          onChangeText={(text) => setNotes(text.slice(0, NOTES_MAX))}
          placeholder="Delivery instructions, gate code, preferred time…"
          maxLength={NOTES_MAX}
          editable={!placing}
          containerStyle={{ marginBottom: spacing.xs }}
          hint={`${notes.length}/${NOTES_MAX} characters`}
        />
      </Card>

      {/* Order summary */}
      <Card style={{ marginBottom: spacing.md }}>
        <SectionHeader title="Order summary" actionLabel="Edit cart" onAction={() => navigation.goBack()} />
        {cart.lines.map((line) => (
          <View key={line.product.id} style={styles.summaryLine}>
            <View style={{ flex: 1, marginRight: spacing.md }}>
              <Text style={type.body} numberOfLines={2}>
                {line.product.name}
              </Text>
              <Text style={type.caption}>
                {line.qty} {line.product.unit} × {formatNpr(line.product.price)}
              </Text>
            </View>
            <Text style={type.bodyStrong}>{formatNpr(roundMoney(line.product.price * line.qty))}</Text>
          </View>
        ))}
        <View style={styles.summaryDivider} />
        <KeyValue label="Subtotal" value={formatNpr(subtotal)} />
        <KeyValue label="Delivery" value={deliveryCharge === 0 ? 'FREE' : formatNpr(deliveryCharge)} tone={deliveryCharge === 0 ? colors.green : undefined} />
        <View style={styles.summaryDivider} />
        <KeyValue label="Total" value={formatNpr(total)} strong />
      </Card>

      {belowMinimum ? (
        <Notice
          tone="warn"
          icon="information-circle-outline"
          title="Minimum order not met"
          message={`Minimum order value is ${formatNpr(settings.minOrderValue)}. Add ${formatNpr(shortfall)} more in your cart to place the order.`}
          style={{ marginBottom: spacing.md }}
        />
      ) : null}

      {invalidLine ? (
        <Notice
          tone="error"
          title="An item in your cart is unavailable"
          message={`${invalidLine.product.name} is below its minimum order quantity. Go back to your cart and remove it.`}
          style={{ marginBottom: spacing.md }}
        />
      ) : null}

      <Text style={[type.caption, { textAlign: 'center', lineHeight: 18 }]}>
        By placing this order you agree that prices, stock and delivery charges are confirmed by the dStore office when
        the order is approved.
      </Text>

      <Pressable onPress={handleCallOffice} accessibilityRole="button" style={styles.helpLink} hitSlop={6}>
        <Ionicons name="call-outline" size={14} color={colors.grey} />
        <Text style={[type.caption, { marginLeft: 6 }]}>Need help with an order? Contact the office</Text>
      </Pressable>
    </Screen>
  );
}

function PaymentOption({
  icon,
  title,
  description,
  selected,
  disabled = false,
  onPress,
  footerNote,
}: {
  icon: IconName;
  title: string;
  description: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
  footerNote?: string;
}) {
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      accessibilityLabel={`${title}. ${description}`}
      style={({ pressed }) => [
        styles.payOption,
        selected && styles.payOptionSelected,
        disabled && { opacity: 0.62 },
        pressed && !disabled && { opacity: 0.85 },
      ]}
    >
      <View style={[styles.radioOuter, selected && { borderColor: colors.blue }]}>
        {selected ? <View style={styles.radioInner} /> : null}
      </View>
      <View style={{ flex: 1, marginLeft: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Ionicons name={icon} size={17} color={selected ? colors.blue : colors.ink} style={{ marginRight: 6 }} />
          <Text style={[type.bodyStrong, { fontSize: 15 }]}>{title}</Text>
        </View>
        <Text style={[type.caption, { marginTop: 3, lineHeight: 17 }]}>{description}</Text>
        {footerNote ? (
          <Text style={[type.caption, { color: selected ? colors.green : colors.amber, fontWeight: '600', marginTop: 4 }]}>
            {footerNote}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

function DateChip({
  label,
  active,
  onPress,
  icon,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  icon?: IconName;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [styles.dateChip, active && styles.dateChipActive, pressed && { opacity: 0.85 }]}
    >
      {icon ? <Ionicons name={icon} size={15} color={active ? colors.white : colors.ink} style={{ marginRight: 5 }} /> : null}
      <Text style={[styles.dateChipText, active && { color: colors.white }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  payOption: {
    ...cardBase,
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: spacing.md,
    marginTop: spacing.sm,
    backgroundColor: colors.card,
  },
  payOptionSelected: { borderColor: colors.blue, backgroundColor: '#F5F9FF' },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  radioInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.blue },
  dateChips: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
  dateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: TOUCH,
    paddingHorizontal: spacing.md,
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.card,
    margin: 4,
    minWidth: 96,
  },
  dateChipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  dateChipText: { ...type.body, fontWeight: '600', fontSize: 13 },
  summaryLine: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 6 },
  summaryDivider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: spacing.sm },
  footerTotalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  helpLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: spacing.md, minHeight: 32 },
});
