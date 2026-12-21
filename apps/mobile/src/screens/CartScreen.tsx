import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getKhata } from '../api/khata';
import { ProductImage } from '../components/ProductImage';
import { QtyStepper } from '../components/QtyStepper';
import { useToast } from '../components/Toast';
import { Button, Card, EmptyState, KeyValue, LoadingState, Notice, Screen, ScreenTitle, SectionHeader } from '../components/ui';
import { formatNpr, pluralize, roundMoney } from '../lib/format';
import { ShopStackParamList } from '../navigation/types';
import { useTabs } from '../navigation/useTabs';
import { useAuth } from '../store/AuthContext';
import { CartLine, useCart } from '../store/CartContext';
import { useSaved } from '../store/SavedContext';
import { useSettings } from '../store/SettingsContext';
import { colors, spacing, type } from '../theme';
import { KhataStatement } from '../types';

type Props = NativeStackScreenProps<ShopStackParamList, 'Root'>;

export function CartScreen({ navigation }: Props) {
  const cart = useCart();
  const { retailer } = useAuth();
  const { settings } = useSettings();
  const tabs = useTabs();
  const { showToast } = useToast();
  const [refreshing, setRefreshing] = useState(false);
  const [khata, setKhata] = useState<KhataStatement | null>(null);
  const [syncing, setSyncing] = useState(false);

  const refreshAll = useCallback(
    async (mode: 'focus' | 'manual') => {
      if (!cart.hydrated) return;
      if (mode === 'manual') setRefreshing(true);
      else setSyncing(true);
      try {
        const [notices, khataRes] = await Promise.all([
          cart.refreshFromServer(),
          getKhata({ take: 1 }).catch(() => null),
        ]);
        setKhata(khataRes);
        if (notices.length) {
          showToast(notices[0], 'info');
          if (notices.length > 1) showToast(`${notices.length - 1} more cart ${pluralize(notices.length - 1, 'change')} applied.`, 'info');
        }
      } finally {
        setRefreshing(false);
        setSyncing(false);
      }
    },
    // Refresh only depends on stable helpers from the cart context.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cart.hydrated, cart.refreshFromServer, showToast],
  );

  // Reconcile against live stock whenever the tab gains focus.
  useFocusEffect(
    useCallback(() => {
      void refreshAll('focus');
    }, [refreshAll]),
  );

  const handleSetQty = (line: CartLine, next: number) => {
    const result = cart.setQty(line.product.id, next);
    if (result.message) showToast(result.message, 'info');
  };

  const handleRemove = (line: CartLine) => {
    cart.removeItem(line.product.id);
    showToast(`Removed ${line.product.name} from cart.`, 'info');
  };

  if (!cart.hydrated) {
    return (
      <Screen scroll={false}>
        <LoadingState label="Loading your cart…" />
      </Screen>
    );
  }

  if (cart.lines.length === 0) {
    return (
      <Screen edges={['left', 'right']} contentStyle={{ flexGrow: 1 }}>
        <ScreenTitle title="Cart" />
        <EmptyState
          icon="cart-outline"
          title="Your cart is empty"
          message="Browse the catalogue and add products you need for your shop. Your cart is saved on this phone."
          actionLabel="Browse products"
          onAction={() => tabs?.navigate('HomeTab', { screen: 'Catalog', params: { title: 'All products' } })}
        />
        <SavedForLater />
      </Screen>
    );
  }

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
  const creditShort = total > availableCredit;

  const invalidLine = cart.lines.find((l) => l.product.stockQty < l.product.moq);
  const canCheckout = !belowMinimum && !invalidLine;
  const missingForFree = roundMoney(Math.max(0, settings.freeDeliveryAbove - subtotal));

  const footer = (
    <View>
      <View style={styles.footerTotalRow}>
        <Text style={type.body}>Total</Text>
        <Text style={type.section}>{formatNpr(total)}</Text>
      </View>
      <Button
        title={belowMinimum ? `Add ${formatNpr(shortfall)} more to order` : 'Proceed to checkout'}
        size="lg"
        fullWidth
        disabled={!canCheckout}
        iconRight={canCheckout ? 'arrow-forward' : undefined}
        onPress={() => navigation.navigate('Checkout')}
      />
    </View>
  );

  return (
    <Screen
      edges={['left', 'right']}
      refreshing={refreshing}
      onRefresh={() => refreshAll('manual')}
      footer={footer}
      contentStyle={{ paddingBottom: spacing.xl }}
    >
      <ScreenTitle
        title="Cart"
        subtitle={`${cart.lineCount} ${pluralize(cart.lineCount, 'product')} · ${cart.totalQty} ${pluralize(cart.totalQty, 'unit')}`}
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear cart"
            onPress={() => {
              cart.clear();
              showToast('Cart cleared.', 'info');
            }}
            hitSlop={8}
            style={styles.clearBtn}
          >
            <Text style={styles.clearText}>Clear</Text>
          </Pressable>
        }
      />

      {syncing ? (
        <Text style={[type.caption, { marginBottom: spacing.sm }]}>Checking latest stock…</Text>
      ) : null}

      {invalidLine ? (
        <Notice
          tone="error"
          title="Some items can no longer be ordered"
          message={`${invalidLine.product.name} is below its minimum order quantity. Remove it to continue.`}
          style={{ marginBottom: spacing.md }}
        />
      ) : null}

      {cart.lines.map((line) => {
        const { product } = line;
        const lineTotal = roundMoney(product.price * line.qty);
        const low = product.stockQty <= product.lowStockThreshold;
        return (
          <Card key={product.id} style={styles.lineCard} padded={false}>
            <View style={styles.lineTop}>
              <Pressable
                onPress={() => navigation.navigate('ProductDetail', { productId: product.id })}
                accessibilityRole="button"
                accessibilityLabel={`View ${product.name}`}
              >
                <ProductImage uri={product.imageUrl} size={64} />
              </Pressable>
              <View style={{ flex: 1, marginLeft: spacing.md }}>
                <Pressable onPress={() => navigation.navigate('ProductDetail', { productId: product.id })}>
                  <Text style={[type.bodyStrong, { fontSize: 15, lineHeight: 20 }]} numberOfLines={2}>
                    {product.name}
                  </Text>
                </Pressable>
                <Text style={[type.caption, { marginTop: 2 }]} numberOfLines={1}>
                  {formatNpr(product.price)} per {product.unit}
                  {product.moq > 1 ? ` · MOQ ${product.moq}` : ''}
                </Text>
                {low ? (
                  <Text style={[type.caption, { color: colors.amber, fontWeight: '600', marginTop: 3 }]}>
                    Only {product.stockQty} {product.unit} left
                  </Text>
                ) : null}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${product.name}`}
                onPress={() => handleRemove(line)}
                hitSlop={8}
                style={styles.removeBtn}
              >
                <Ionicons name="trash-outline" size={20} color={colors.red} />
              </Pressable>
            </View>

            <View style={styles.lineBottom}>
              <QtyStepper
                value={line.qty}
                min={product.moq}
                max={product.stockQty}
                onChange={(next) => handleSetQty(line, next)}
                accessibilityLabel={`${product.name} quantity`}
              />
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={type.caption}>Line total</Text>
                <Text style={type.section}>{formatNpr(lineTotal)}</Text>
              </View>
            </View>
          </Card>
        );
      })}

      {belowMinimum ? (
        <Notice
          tone="warn"
          icon="information-circle-outline"
          title="Minimum order not met"
          message={`Minimum order value is ${formatNpr(settings.minOrderValue)}. Add ${formatNpr(shortfall)} more to place the order.`}
          style={{ marginBottom: spacing.md }}
        />
      ) : null}

      {creditShort ? (
        <Notice
          tone="warn"
          icon="card-outline"
          title="Credit may not cover this order"
          message={`You can order up to ${formatNpr(availableCredit)} on credit. This order is ${formatNpr(total)} — choose Cash on Delivery at checkout, or pay your khata first.`}
          style={{ marginBottom: spacing.md }}
        />
      ) : (
        <Notice
          tone="info"
          icon="card-outline"
          message={`Khata credit: ${formatNpr(availableCredit)} available of ${formatNpr(creditLimit)} limit.`}
          style={{ marginBottom: spacing.md }}
        />
      )}

      <Card>
        <SectionHeader title="Order summary" />
        <KeyValue label="Subtotal" value={formatNpr(subtotal)} />
        <KeyValue
          label="Delivery estimate"
          value={deliveryCharge === 0 ? 'FREE' : formatNpr(deliveryCharge)}
          tone={deliveryCharge === 0 ? colors.green : undefined}
        />
        {deliveryCharge > 0 ? (
          <Text style={[type.caption, { marginBottom: spacing.xs }]}>
            Add {formatNpr(missingForFree)} more for free delivery (orders above {formatNpr(settings.freeDeliveryAbove)}).
          </Text>
        ) : null}
        <View style={styles.summaryDivider} />
        <KeyValue label="Total (estimated)" value={formatNpr(total)} strong />
        <Text style={[type.caption, { marginTop: spacing.xs }]}>
          Delivery is confirmed when the office approves your order. Final totals are rechecked on the server.
        </Text>
      </Card>

      <SavedForLater />
    </Screen>
  );
}

/** Products kept for later from the product screen; independent of the current cart. */
function SavedForLater() {
  const saved = useSaved();
  const cart = useCart();
  const { showToast } = useToast();

  if (!saved.hydrated || saved.items.length === 0) return null;

  return (
    <View style={{ marginTop: spacing.xl }}>
      <SectionHeader title="Saved for later" subtitle="Kept for your next order" />
      {saved.items.map((product) => {
        const out = product.stockQty < product.moq;
        return (
          <Card key={product.id} style={{ marginBottom: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
              <ProductImage uri={product.imageUrl} size={48} />
              <View style={{ flex: 1, marginLeft: spacing.md, minWidth: 0 }}>
                <Text style={type.bodyStrong} numberOfLines={2}>
                  {product.name}
                </Text>
                <Text style={type.caption} numberOfLines={1}>
                  {formatNpr(product.price)} per {product.unit}
                </Text>
                <Button
                  title={out ? 'Out of stock' : 'Move to cart'}
                  variant="secondary"
                  size="sm"
                  icon={out ? undefined : 'cart-outline'}
                  disabled={out}
                  onPress={() => {
                    const result = cart.addItem(product, product.moq);
                    if (result.ok) saved.remove(product.id);
                    showToast(
                      result.ok ? `Moved ${product.name} to your cart.` : result.message ?? 'Could not add this product to the cart.',
                      result.ok ? 'success' : 'error',
                    );
                  }}
                  style={{ marginTop: spacing.sm, alignSelf: 'flex-start' }}
                />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${product.name} from saved items`}
                hitSlop={8}
                onPress={() => {
                  saved.remove(product.id);
                  showToast('Removed from saved items.', 'info');
                }}
                style={{ padding: 2, marginLeft: spacing.xs }}
              >
                <Ionicons name="close" size={18} color={colors.grey} />
              </Pressable>
            </View>
          </Card>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  clearBtn: { minHeight: 36, justifyContent: 'center', paddingHorizontal: spacing.xs },
  clearText: { color: colors.red, fontWeight: '700', fontSize: 13 },
  lineCard: { padding: spacing.md, marginBottom: spacing.md },
  lineTop: { flexDirection: 'row', alignItems: 'flex-start' },
  lineBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  removeBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginLeft: spacing.xs, marginTop: -4, marginRight: -6 },
  summaryDivider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: spacing.sm },
  footerTotalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
});
