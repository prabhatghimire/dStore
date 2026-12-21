import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { getProduct } from '../api/catalog';
import { errorMessage, isApiError } from '../api/client';
import { ProductImage } from '../components/ProductImage';
import { QtyStepper } from '../components/QtyStepper';
import { useToast } from '../components/Toast';
import {
  Badge,
  Button,
  Card,
  ErrorState,
  KeyValue,
  LoadingState,
  Notice,
  Screen,
  SectionHeader,
} from '../components/ui';
import { capture } from '../lib/analytics';
import { formatNpr } from '../lib/format';
import { maxQtyFor, minQtyFor, stockInfo } from '../lib/products';
import { ShopStackParamList } from '../navigation/types';
import { useCart } from '../store/CartContext';
import { useRecent } from '../store/RecentContext';
import { useSaved } from '../store/SavedContext';
import { colors, spacing, type } from '../theme';
import { Product } from '../types';

type Props = NativeStackScreenProps<ShopStackParamList, 'ProductDetail'>;

export function ProductDetailScreen({ navigation, route }: Props) {
  const { productId } = route.params;
  const cart = useCart();
  const savedList = useSaved();
  const { remember: rememberProduct } = useRecent();
  const { showToast } = useToast();

  const [product, setProduct] = useState<Product | null>(null);
  const [qty, setQty] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      const fresh = await getProduct(productId);
      setProduct(fresh);
      cart.syncProducts([fresh]);
      rememberProduct(fresh);
      capture('product_viewed', {
        product_id: fresh.id,
        category_id: fresh.categoryId,
        price: fresh.price,
        in_stock: fresh.stockQty >= fresh.moq,
      });
      const min = minQtyFor(fresh);
      const max = maxQtyFor(fresh);
      setQty(fresh.stockQty >= min ? min : Math.max(1, Math.min(min, max)));
    } catch (err) {
      if (isApiError(err) && err.status === 404) {
        setNotFound(true);
      } else {
        setError(errorMessage(err));
      }
    } finally {
      setLoading(false);
    }
    // cart.syncProducts is stable; productId is the only trigger we want.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  useEffect(() => {
    void load();
  }, [load]);

  useLayoutEffect(() => {
    navigation.setOptions({ title: product ? product.name : 'Product' });
  }, [navigation, product]);

  if (loading) {
    return (
      <Screen scroll={false} edges={['left', 'right']}>
        <LoadingState label="Loading product…" />
      </Screen>
    );
  }

  if (notFound) {
    return (
      <Screen scroll={false} edges={['left', 'right']}>
        <View style={styles.centerBox}>
          <Ionicons name="cube-outline" size={40} color={colors.grey} />
          <Text style={[type.section, { marginTop: spacing.md, textAlign: 'center' }]}>This product is no longer available</Text>
          <Text style={[type.body, { color: colors.grey, textAlign: 'center', marginTop: spacing.xs }]}>
            It may have been removed from the catalogue. Go back to see what is in stock.
          </Text>
          <Button title="Go back" variant="secondary" onPress={() => navigation.goBack()} style={{ marginTop: spacing.lg, minWidth: 160 }} />
        </View>
      </Screen>
    );
  }

  if (error || !product) {
    return (
      <Screen scroll={false} edges={['left', 'right']}>
        <ErrorState message={error ?? 'Something went wrong.'} onRetry={load} title="Couldn't load this product" />
      </Screen>
    );
  }

  const stock = stockInfo(product);
  const min = minQtyFor(product);
  const max = maxQtyFor(product);
  const inCart = cart.qtyOf(product.id);
  const saved = savedList.isSaved(product.id);
  const orderable = stock.orderable;
  const unit = product.unit;
  const lineTotal = product.price * qty;
  const hasDiscount = product.mrp != null && product.mrp > product.price;

  const handleAdd = () => {
    const result = cart.addItem(product, qty);
    if (!result.ok) {
      showToast(result.message ?? 'Could not add this product to the cart.', 'error');
      return;
    }
    if (result.message) showToast(result.message, 'info');
    else showToast(`Added ${qty} ${unit} of ${product.name} to cart.`, 'success');
  };

  const footer = (
    <View>
      {inCart > 0 ? (
        <View style={styles.inCartRow}>
          <Ionicons name="cart-outline" size={16} color={colors.green} />
          <Text style={styles.inCartText}>
            {inCart} {unit} already in your cart
          </Text>
        </View>
      ) : null}
      <Button
        title={
          !orderable
            ? stock.level === 'out' && product.stockQty <= 0
              ? 'Out of stock'
              : 'Not orderable right now'
            : `Add to cart · ${formatNpr(lineTotal)}`
        }
        size="lg"
        fullWidth
        icon={orderable ? 'cart-outline' : undefined}
        disabled={!orderable}
        onPress={handleAdd}
      />
      <Button
        title={saved ? 'Saved for later' : 'Save for later'}
        variant="secondary"
        size="lg"
        fullWidth
        icon={saved ? 'heart' : 'heart-outline'}
        onPress={() => {
          savedList.toggle(product);
          capture('saved_item_toggled', { product_id: product.id, saved: !saved });
          showToast(saved ? `Removed ${product.name} from saved items.` : `Saved ${product.name} for later.`, 'info');
        }}
        style={{ marginTop: spacing.sm }}
      />
    </View>
  );

  return (
    <Screen edges={['left', 'right']} padded={false} footer={footer} contentStyle={{ paddingBottom: spacing.xxl }}>
      <View style={styles.imageWrap}>
        <ProductImage uri={product.imageUrl} width="100%" height={230} rounded={0} iconSize={72} />
      </View>

      <View style={styles.body}>
        <View style={styles.badgeRow}>
          <Badge label={stock.label} bg={stock.bg} fg={stock.fg} />
          {product.isFeatured ? <Badge label="Featured" bg={colors.blueSoft} fg={colors.blue} style={{ marginLeft: spacing.sm }} /> : null}
        </View>

        <Text style={[type.title, { marginTop: spacing.md }]}>{product.name}</Text>
        <Text style={[type.body, { color: colors.grey, marginTop: 2 }]}>
          {[product.brand, product.category?.name].filter(Boolean).join(' · ') || 'dStore catalogue'}
        </Text>

        <View style={styles.priceRow}>
          <Text style={styles.price}>{formatNpr(product.price)}</Text>
          <Text style={styles.perUnit}>per {unit}</Text>
          {hasDiscount ? <Text style={styles.mrp}>{formatNpr(product.mrp as number)}</Text> : null}
        </View>
        {hasDiscount ? (
          <Text style={[type.caption, { color: colors.green, fontWeight: '600', marginTop: 2 }]}>
            You save {formatNpr((product.mrp as number) - product.price)} per {unit}
          </Text>
        ) : null}

        {!orderable ? (
          <Notice
            tone="error"
            icon="alert-circle-outline"
            message={
              product.stockQty <= 0
                ? 'This product is out of stock. Check back after the next supply arrives.'
                : `Only ${product.stockQty} ${unit} left — below the minimum order of ${product.moq}. It cannot be ordered right now.`
            }
            style={{ marginTop: spacing.lg }}
          />
        ) : stock.level === 'low' ? (
          <Notice
            tone="warn"
            icon="hourglass-outline"
            title="Low stock"
            message={`Only ${product.stockQty} ${unit} left with the office. Order soon to secure your stock.`}
            style={{ marginTop: spacing.lg }}
          />
        ) : null}

        <Card style={{ marginTop: spacing.lg }}>
          <SectionHeader title="Order quantity" subtitle={`Minimum order ${product.moq} ${unit}`} />
          {orderable ? (
            <View style={styles.qtyRow}>
              <QtyStepper
                value={qty}
                min={min}
                max={max}
                onChange={setQty}
                accessibilityLabel={`${product.name} quantity`}
              />
              <View style={{ alignItems: 'flex-end', flex: 1, marginLeft: spacing.md }}>
                <Text style={type.caption}>Line total</Text>
                <Text style={[type.section, { marginTop: 2 }]}>{formatNpr(lineTotal)}</Text>
                <Text style={type.caption}>
                  {qty} {unit} × {formatNpr(product.price)}
                </Text>
              </View>
            </View>
          ) : (
            <Text style={[type.body, { color: colors.grey }]}>Ordering is disabled while this product is unavailable.</Text>
          )}
          {orderable ? (
            <Text style={[type.caption, { marginTop: spacing.md }]}>
              {product.stockQty} {unit} available at the office
              {max > min ? ` · up to ${max} per order` : ''}
            </Text>
          ) : null}
        </Card>

        <Card style={{ marginTop: spacing.md }}>
          <SectionHeader title="Product details" />
          <KeyValue label="Unit" value={product.unit} />
          <KeyValue label="Minimum order" value={`${product.moq} ${product.unit}`} />
          <KeyValue label="Code" value={product.sku} />
          {product.brand ? <KeyValue label="Brand" value={product.brand} /> : null}
          {product.category ? <KeyValue label="Category" value={product.category.name} /> : null}
        </Card>

        {product.description ? (
          <Card style={{ marginTop: spacing.md }}>
            <SectionHeader title="Description" />
            <Text style={[type.body, { color: colors.ink, lineHeight: 21 }]}>{product.description}</Text>
          </Card>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl },
  imageWrap: { backgroundColor: colors.navySoft },
  body: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
  badgeRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: spacing.md, flexWrap: 'wrap' },
  price: { fontSize: 24, lineHeight: 30, fontWeight: '800', color: colors.ink },
  perUnit: { ...type.body, color: colors.grey, marginLeft: spacing.sm },
  mrp: { ...type.body, color: colors.grey, textDecorationLine: 'line-through', marginLeft: spacing.sm },
  qtyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  inCartRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  inCartText: { ...type.captionStrong, color: colors.green, marginLeft: 6 },
});
