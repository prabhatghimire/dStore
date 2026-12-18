import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useCart } from '../store/CartContext';
import { colors, radius, TOUCH } from '../theme';

/** Header cart shortcut with a live item badge, used on catalogue screens. */
export function CartHeaderButton({ onPress }: { onPress: () => void }) {
  const { lineCount } = useCart();
  const label = lineCount > 0 ? `Cart, ${lineCount} ${lineCount === 1 ? 'product' : 'products'}` : 'Cart';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => [styles.btn, pressed && { opacity: 0.65 }]}
    >
      <Ionicons name="cart-outline" size={24} color={colors.ink} />
      {lineCount > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{lineCount > 99 ? '99+' : lineCount}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: TOUCH,
    height: TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 2,
    right: 0,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: colors.white, fontSize: 10, lineHeight: 13, fontWeight: '700' },
});
