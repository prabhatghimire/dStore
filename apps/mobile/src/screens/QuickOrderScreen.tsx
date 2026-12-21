import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { listProducts } from '../api/catalog';
import { errorMessage } from '../api/client';
import { ProductImage } from '../components/ProductImage';
import { QtyStepper } from '../components/QtyStepper';
import { useToast } from '../components/Toast';
import { Button, Card, EmptyState, Input, Notice, Screen, ScreenTitle, SectionHeader } from '../components/ui';
import { capture } from '../lib/analytics';
import { formatNpr, pluralize } from '../lib/format';
import { QuickLine, findExactProduct, mergeQuickLine, quickQty } from '../lib/quickOrder';
import { ShopStackParamList } from '../navigation/types';
import { useCart } from '../store/CartContext';
import { colors, spacing, type } from '../theme';

type Props = NativeStackScreenProps<ShopStackParamList, 'QuickOrder'>;

/** Builds a cart from product codes — fast for shops working from a supplier list. */
export function QuickOrderScreen({ navigation }: Props) {
  const cart = useCart();
  const { showToast } = useToast();
  const [code, setCode] = useState('');
  const [qtyText, setQtyText] = useState('');
  const [lines, setLines] = useState<QuickLine[]>([]);
  const [looking, setLooking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAdd = async () => {
    const clean = code.trim();
    if (!clean) {
      setError('Enter a product code.');
      return;
    }
    if (looking) return;
    setLooking(true);
    setError(null);
    try {
      const res = await listProducts({ search: clean, take: 20 });
      const product = findExactProduct(res.items, clean);
      if (!product) {
        setError(`No product found with code “${clean}”. Check the code on the product pack.`);
        return;
      }
      const check = quickQty(product, qtyText.trim() ? Number(qtyText) : product.moq);
      if (!check.ok) {
        setError(check.message ?? 'This product cannot be ordered right now.');
        return;
      }
      setLines((prev) => mergeQuickLine(prev, product, check.qty));
      if (check.message) showToast(check.message, 'info');
      else showToast(`Added ${product.name} to the list.`, 'success');
      setCode('');
      setQtyText('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLooking(false);
    }
  };

  const addAllToCart = () => {
    if (lines.length === 0) return;
    let added = 0;
    for (const line of lines) {
      const result = cart.addItem(line.product, line.qty);
      if (result.ok) added += 1;
      else showToast(result.message ?? `Could not add ${line.product.name}.`, 'error');
    }
    if (added > 0) {
      capture('quick_order_added', { products: added });
      showToast(`Added ${added} ${pluralize(added, 'product')} to your cart.`, 'success');
      setLines([]);
    }
  };

  return (
    <Screen keyboard edges={['left', 'right']}>
      <ScreenTitle title="Quick order" subtitle="Build a cart from product codes" />

      <Notice
        tone="info"
        icon="information-circle-outline"
        message="Type the code on the product pack, set a quantity and add it to the list. Add as many lines as you need, then send them all to the cart."
        style={{ marginBottom: spacing.lg }}
      />

      <Card style={{ marginBottom: spacing.lg }}>
        <Input
          label="Product code"
          leftIcon="barcode-outline"
          placeholder="e.g. SKU-001"
          value={code}
          onChangeText={(value) => {
            setCode(value);
            if (error) setError(null);
          }}
          autoCapitalize="characters"
          autoCorrect={false}
          editable={!looking}
          returnKeyType="next"
        />
        <Input
          label="Quantity"
          leftIcon="layers-outline"
          placeholder="Minimum order"
          value={qtyText}
          onChangeText={setQtyText}
          keyboardType="number-pad"
          maxLength={6}
          editable={!looking}
          hint="Leave blank to use the minimum order quantity."
          returnKeyType="done"
          onSubmitEditing={() => {
            void handleAdd();
          }}
        />
        <Button
          title={looking ? 'Looking up…' : 'Add to list'}
          icon="add-circle-outline"
          loading={looking}
          disabled={looking}
          onPress={() => {
            void handleAdd();
          }}
          style={{ marginTop: spacing.sm }}
        />
      </Card>

      {error ? (
        <Notice tone="error" message={error} onDismiss={() => setError(null)} style={{ marginBottom: spacing.lg }} />
      ) : null}

      <SectionHeader
        title={`Your list${lines.length ? ` (${lines.length})` : ''}`}
        subtitle="Nothing is ordered until you send the list to your cart"
      />

      {lines.length === 0 ? (
        <EmptyState
          icon="list-outline"
          title="Nothing on the list yet"
          message="Enter a product code above to start a quick order."
        />
      ) : (
        <>
          {lines.map((line) => (
            <Card key={line.product.id} style={{ marginBottom: spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
                <ProductImage uri={line.product.imageUrl} size={48} />
                <View style={{ flex: 1, marginLeft: spacing.md, minWidth: 0 }}>
                  <Text style={type.bodyStrong} numberOfLines={2}>
                    {line.product.name}
                  </Text>
                  <Text style={type.caption} numberOfLines={1}>
                    {line.product.sku} · {formatNpr(line.product.price)} per {line.product.unit}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${line.product.name} from the list`}
                  hitSlop={8}
                  onPress={() => setLines((prev) => prev.filter((l) => l.product.id !== line.product.id))}
                  style={{ padding: 2, marginLeft: spacing.xs }}
                >
                  <Ionicons name="trash-outline" size={18} color={colors.red} />
                </Pressable>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.md }}>
                <QtyStepper
                  value={line.qty}
                  min={line.product.moq}
                  max={line.product.stockQty}
                  onChange={(next) =>
                    setLines((prev) => mergeQuickLine(prev, line.product, next))
                  }
                  accessibilityLabel={`${line.product.name} quantity`}
                />
                <Text style={type.bodyStrong}>{formatNpr(line.product.price * line.qty)}</Text>
              </View>
            </Card>
          ))}

          <Button
            title={`Add ${lines.length} ${pluralize(lines.length, 'product')} to cart`}
            size="lg"
            fullWidth
            icon="cart-outline"
            onPress={addAllToCart}
            style={{ marginTop: spacing.sm }}
          />
          <Button
            title="Keep browsing"
            variant="ghost"
            fullWidth
            onPress={() => navigation.goBack()}
            style={{ marginTop: spacing.xs }}
          />
        </>
      )}
    </Screen>
  );
}
