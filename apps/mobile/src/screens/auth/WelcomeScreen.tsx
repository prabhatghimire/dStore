import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Notice, Screen, type IconName } from '../../components/ui';
import { AuthStackParamList } from '../../navigation/types';
import { useAuth } from '../../store/AuthContext';
import { colors, radius, spacing, type } from '../../theme';

type Props = NativeStackScreenProps<AuthStackParamList, 'Welcome'>;

const HIGHLIGHTS: { icon: IconName; text: string }[] = [
  { icon: 'pricetags-outline', text: 'Live prices and stock from the office' },
  { icon: 'card-outline', text: 'Order on khata credit or cash on delivery' },
  { icon: 'book-outline', text: 'Your khata balance always up to date' },
];

export function WelcomeScreen({ navigation }: Props) {
  const { notice, clearNotice } = useAuth();

  const goSignIn = () => {
    const carry = notice ?? undefined;
    clearNotice();
    navigation.navigate('SignIn', { notice: carry });
  };

  return (
    <Screen background={colors.card} edges={['top', 'bottom', 'left', 'right']} contentStyle={styles.content}>
      <View style={styles.hero}>
        <View style={styles.heroLogo}>
          <Ionicons name="storefront" size={34} color={colors.white} />
        </View>
        <Text style={styles.heroBrand}>dStore</Text>
        <Text style={styles.heroCaption}>Retailer app</Text>
      </View>

      <Text style={styles.heading}>Stock your shop, the easy way.</Text>
      <Text style={styles.body}>
        Order wholesale stock for your shop, track deliveries, and keep an eye on your khata — all from your phone.
      </Text>

      <View style={styles.highlights}>
        {HIGHLIGHTS.map((item) => (
          <View key={item.text} style={styles.highlightRow}>
            <View style={styles.highlightIcon}>
              <Ionicons name={item.icon} size={18} color={colors.blue} />
            </View>
            <Text style={styles.highlightText}>{item.text}</Text>
          </View>
        ))}
      </View>

      <View style={styles.spacer} />

      {notice ? <Notice tone="warn" message={notice} style={{ marginBottom: spacing.lg }} /> : null}

      <Button title="Sign in" size="lg" fullWidth onPress={goSignIn} icon="log-in-outline" />
      <Button
        title="Request account"
        variant="secondary"
        size="lg"
        fullWidth
        onPress={() => navigation.navigate('Register')}
        icon="add-circle-outline"
        style={{ marginTop: spacing.md }}
      />

      <Text style={styles.help}>
        New accounts are activated by our office before the first sign in. Already requested? Sign in with your mobile
        number to check your status.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingTop: spacing.xl, paddingBottom: spacing.xl },
  hero: {
    backgroundColor: colors.navy,
    borderRadius: radius.card,
    paddingVertical: spacing.xxxl,
    alignItems: 'center',
  },
  heroLogo: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBrand: { color: colors.white, fontSize: 30, lineHeight: 36, fontWeight: '800', marginTop: spacing.md, letterSpacing: 0.2 },
  heroCaption: { color: '#C9D6EA', fontSize: 13, lineHeight: 18, fontWeight: '600', marginTop: 2 },
  heading: { ...type.title, fontSize: 24, lineHeight: 30, marginTop: spacing.xxl },
  body: { ...type.body, color: colors.grey, marginTop: spacing.sm, lineHeight: 21 },
  highlights: { marginTop: spacing.xl },
  highlightRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  highlightIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.blueSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  highlightText: { ...type.body, flex: 1, fontWeight: '500' },
  spacer: { flex: 1, minHeight: spacing.xl },
  help: { ...type.caption, textAlign: 'center', marginTop: spacing.lg, lineHeight: 18 },
});
