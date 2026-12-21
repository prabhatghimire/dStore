import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatNpr } from '../lib/format';
import { stockInfo } from '../lib/products';
import { useCart } from '../store/CartContext';
import { cardBase, colors, radius, spacing, type } from '../theme';
import { Product } from '../types';
import { ProductImage } from './ProductImage';
import { QtyStepper } from './QtyStepper';
import { Badge, Button } from './ui';

interface ProductCardProps {
  product: Product;
  onPress: () => void;
  /** Called when adding/changing quantity produces a message worth surfacing. */
  onNotice?: (message: string) => void;
}

/** Product row used in category lists and search results. */
export function ProductCard({ product, onPress, onNotice }: ProductCardProps) {
  const cart = useCart();
  const stock = stockInfo(product);
  const inCart = cart.qtyOf(product.id);
  const unavailable = !stock.orderable;

  const handleAdd = () => {
    const result = cart.addItem(product, product.moq);
    if (result.message) onNotice?.(result.message);
  };

  return (
    <View style={[styles.card, unavailable && { opacity: 0.82 }]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`View ${product.name}`}
        style={({ pressed }) => [pressed && { opacity: 0.85 }]}
      >
        <ProductImage uri={product.imageUrl} size={68} />
      </Pressable>
      <View style={styles.body}>
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={`View ${product.name}`}
          style={({ pressed }) => [pressed && { opacity: 0.85 }]}
        >
          <Text style={styles.name} numberOfLines={2}>
            {product.name}
          </Text>
        </Pressable>
        <Text style={type.caption} numberOfLines={1}>
          {[product.brand, product.category?.name].filter(Boolean).join(' · ') || product.sku}
        </Text>

        <View style={styles.priceRow}>
          <View style={{ flex: 1, marginRight: spacing.sm }}>
            <Text style={styles.price} numberOfLines={1}>
              {formatNpr(product.price)}
            </Text>
            <Text style={type.caption} numberOfLines={1}>
              per {product.unit}
              {product.moq > 1 ? ` · MOQ ${product.moq}` : ''}
            </Text>
          </View>

          {inCart > 0 ? (
            <QtyStepper
              size="sm"
              value={inCart}
              min={product.moq}
              max={product.stockQty}
              onChange={(next) => {
                const result = cart.setQty(product.id, next);
                if (result.message) onNotice?.(result.message);
              }}
              accessibilityLabel={`${product.name} quantity`}
            />
          ) : (
            <Button
              title="Add"
              size="sm"
              icon="add"
              onPress={handleAdd}
              disabled={unavailable}
              accessibilityLabel={`Add ${product.name} to cart`}
              style={{ paddingHorizontal: spacing.md, minWidth: 76 }}
            />
          )}
        </View>

        <View style={{ marginTop: 6, flexDirection: 'row' }}>
          <Badge label={stock.label} bg={stock.bg} fg={stock.fg} size="sm" />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...cardBase,
    flexDirection: 'row',
    padding: spacing.md,
    marginBottom: spacing.md,
    borderRadius: radius.card,
  },
  body: { flex: 1, marginLeft: spacing.md, minWidth: 0 },
  name: { ...type.bodyStrong, fontSize: 15, lineHeight: 20 },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  price: { ...type.bodyStrong, fontSize: 15, color: colors.ink },
});
