import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Card, Notice, Screen, type IconName } from '../components/ui';
import { ShopStackParamList } from '../navigation/types';
import { useTabs } from '../navigation/useTabs';
import { colors, radius, spacing, type } from '../theme';

type Props = NativeStackScreenProps<ShopStackParamList, 'OrderPlaced'>;

const NEXT_STEPS: { icon: IconName; title: string; caption: string }[] = [
  {
    icon: 'call-outline',
    title: 'We confirm by phone',
    caption: 'Our office calls you to confirm the items and delivery date.',
  },
  {
    icon: 'cube-outline',
    title: 'We pack and dispatch',
    caption: 'You can follow every status change in the Orders tab.',
  },
  {
    icon: 'cash-outline',
    title: 'Delivery day',
    caption: 'Pay cash to the rider for Cash on Delivery, or it is added to your khata if you chose credit.',
  },
];

export function OrderPlacedScreen({ navigation, route }: Props) {
  const { orderId, orderNo } = route.params;
  const tabs = useTabs();

  return (
    <Screen edges={['left', 'right']} contentStyle={styles.content}>
      <View style={styles.successCircle}>
        <Ionicons name="checkmark" size={44} color={colors.white} />
      </View>

      <Text style={styles.title} accessibilityRole="header">
        Order placed
      </Text>
      <Text style={styles.subtitle}>Thank you — we have received your order.</Text>

      <View style={styles.orderNoPill}>
        <Text style={styles.orderNoLabel}>Order number</Text>
        <Text style={styles.orderNo}>{orderNo}</Text>
      </View>

      <Card style={{ marginTop: spacing.xxl, alignSelf: 'stretch' }}>
        <Text style={type.section}>What happens next</Text>
        {NEXT_STEPS.map((item, index) => (
          <View key={item.title} style={[styles.stepRow, index === NEXT_STEPS.length - 1 && { marginBottom: 0 }]}>
            <View style={styles.stepIcon}>
              <Ionicons name={item.icon} size={18} color={colors.navy} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={type.bodyStrong}>{item.title}</Text>
              <Text style={[type.caption, { marginTop: 2 }]}>{item.caption}</Text>
            </View>
          </View>
        ))}
      </Card>

      <Notice
        tone="info"
        icon="notifications-outline"
        message="Keep your phone nearby. We will call you if anything in your order needs to change."
        style={{ marginTop: spacing.lg, alignSelf: 'stretch' }}
      />

      <View style={styles.actions}>
        <Button
          title="View order"
          size="lg"
          fullWidth
          icon="receipt-outline"
          onPress={() => navigation.replace('OrderDetail', { orderId, orderNo })}
        />
        <Button
          title="Continue shopping"
          variant="secondary"
          size="lg"
          fullWidth
          icon="storefront-outline"
          onPress={() => tabs?.navigate('HomeTab', { screen: 'Root' })}
          style={{ marginTop: spacing.md }}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingTop: spacing.xxxl, paddingBottom: spacing.xl, alignItems: 'center' },
  successCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { ...type.big, fontSize: 26, lineHeight: 32, marginTop: spacing.xl, textAlign: 'center' },
  subtitle: { ...type.body, color: colors.grey, marginTop: spacing.xs, textAlign: 'center' },
  orderNoPill: {
    marginTop: spacing.lg,
    alignItems: 'center',
    backgroundColor: colors.navySoft,
    borderRadius: radius.card,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xxl,
  },
  orderNoLabel: { ...type.captionStrong, textTransform: 'uppercase', letterSpacing: 0.6 },
  orderNo: { ...type.section, color: colors.navy, fontSize: 18, lineHeight: 24, marginTop: 2 },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: spacing.md, marginBottom: spacing.xs },
  stepIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  actions: { alignSelf: 'stretch', marginTop: spacing.xxl },
});
