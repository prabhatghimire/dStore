import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, TOUCH } from '../theme';

interface QtyStepperProps {
  value: number;
  min: number;
  max: number;
  onChange: (next: number) => void;
  /** Compact variant for product cards; default for product detail and cart. */
  size?: 'sm' | 'md';
  /** Overrides the default step of 1 (e.g. MOQ as step). */
  step?: number;
  disableMinus?: boolean;
  disablePlus?: boolean;
  accessibilityLabel?: string;
}

export function QtyStepper({
  value,
  min,
  max,
  onChange,
  size = 'md',
  step = 1,
  disableMinus,
  disablePlus,
  accessibilityLabel = 'Quantity',
}: QtyStepperProps) {
  const canMinus = !disableMinus && value - step >= min;
  const canPlus = !disablePlus && value + step <= max;
  const btnStyle = size === 'sm' ? styles.btnSm : styles.btn;
  const dim = size === 'sm' ? 36 : TOUCH;

  return (
    <View style={styles.row} accessibilityLabel={`${accessibilityLabel} ${value}`}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Decrease quantity"
        accessibilityState={{ disabled: !canMinus }}
        onPress={() => canMinus && onChange(value - step)}
        hitSlop={6}
        style={({ pressed }) => [btnStyle, !canMinus && styles.disabled, pressed && canMinus && { backgroundColor: colors.border }]}
      >
        <Ionicons name="remove" size={size === 'sm' ? 15 : 18} color={canMinus ? colors.ink : colors.grey} />
      </Pressable>
      <Text style={[styles.value, { minWidth: size === 'sm' ? 34 : 44, fontSize: size === 'sm' ? 14 : 16 }]} accessibilityLiveRegion="polite">
        {value}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Increase quantity"
        accessibilityState={{ disabled: !canPlus }}
        onPress={() => canPlus && onChange(value + step)}
        hitSlop={6}
        style={({ pressed }) => [btnStyle, !canPlus && styles.disabled, pressed && canPlus && { backgroundColor: colors.border }]}
      >
        <Ionicons name="add" size={size === 'sm' ? 15 : 18} color={canPlus ? colors.ink : colors.grey} />
      </Pressable>
      <View style={{ width: 0, height: dim }} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  btn: {
    width: TOUCH,
    height: TOUCH,
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnSm: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { backgroundColor: colors.surface, borderColor: colors.border, opacity: 0.7 },
  value: { textAlign: 'center', fontWeight: '700', color: colors.ink, paddingHorizontal: spacing.xs },
});
