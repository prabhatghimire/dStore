import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Notice, Screen, type IconName } from '../../components/ui';
import { formatNpr } from '../../lib/format';
import { useAuth } from '../../store/AuthContext';
import { colors, radius, spacing, type } from '../../theme';

/** Shown when a signed-in account is PENDING approval or SUSPENDED by the office. */
export function AccountStatusScreen() {
  const { status, retailer, signOut, refreshSession } = useAuth();
  const [checking, setChecking] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const pending = status === 'pending' || retailer?.status === 'PENDING';

  const handleCheck = async () => {
    if (checking) return;
    setChecking(true);
    try {
      await refreshSession();
    } finally {
      setChecking(false);
    }
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  };

  const icon: IconName = pending ? 'time-outline' : 'pause-circle-outline';
  const tone = pending ? colors.amber : colors.red;
  const soft = pending ? colors.amberSoft : colors.redSoft;

  return (
    <Screen background={colors.card} edges={['top', 'bottom', 'left', 'right']} contentStyle={styles.content}>
      <View style={{ flex: 1 }}>
        <View style={[styles.iconCircle, { backgroundColor: soft }]}>
          <Ionicons name={icon} size={42} color={tone} />
        </View>

        <Text style={[styles.kicker, { color: tone }]}>{pending ? 'Pending approval' : 'Account suspended'}</Text>
        <Text style={styles.heading}>
          {pending ? 'Your account is waiting for approval' : 'Your account is on hold'}
        </Text>
        <Text style={styles.body}>
          {pending
            ? 'We have your shop request. Our team will call you to verify the details, and then activate your account. You can sign in again as soon as it is approved.'
            : 'Your shop account has been temporarily suspended. Please contact the dStore office so we can resolve it and turn ordering back on.'}
        </Text>

        {retailer ? (
          <View style={styles.shopCard}>
            <View style={styles.shopRow}>
              <View style={styles.shopIcon}>
                <Ionicons name="storefront-outline" size={18} color={colors.navy} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={type.bodyStrong}>{retailer.shopName}</Text>
                <Text style={type.caption}>
                  {retailer.ownerName}
                  {retailer.phone ? ` · ${retailer.phone}` : ''}
                </Text>
              </View>
            </View>
            {!pending ? (
              <View style={styles.debtBox}>
                <Text style={type.caption}>Outstanding khata balance</Text>
                <Text style={[type.section, { marginTop: 2 }]}>{formatNpr(retailer.outstanding)}</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {pending ? (
          <View style={styles.tips}>
            <Text style={styles.tipsTitle}>While you wait</Text>
            <View style={styles.tipRow}>
              <Ionicons name="call-outline" size={16} color={colors.blue} style={{ marginTop: 2 }} />
              <Text style={styles.tipText}>Keep your phone nearby — the office will call to confirm your shop.</Text>
            </View>
            <View style={styles.tipRow}>
              <Ionicons name="document-text-outline" size={16} color={colors.blue} style={{ marginTop: 2 }} />
              <Text style={styles.tipText}>Have your PAN/VAT details ready if you plan to order on credit.</Text>
            </View>
          </View>
        ) : (
          <Notice
            tone="warn"
            title="Need to settle a balance?"
            message="Contact the office to clear any outstanding amount. Once the account is reactivated, sign in again to see your shop and khata."
            style={{ marginTop: spacing.xl }}
          />
        )}
      </View>

      <View style={{ marginTop: spacing.xl }}>
        <Button
          title={checking ? 'Checking…' : 'Check again'}
          variant="secondary"
          size="lg"
          fullWidth
          icon="refresh"
          loading={checking}
          disabled={checking || signingOut}
          onPress={handleCheck}
        />
        <Button
          title={signingOut ? 'Signing out…' : 'Sign out'}
          variant="ghost"
          size="lg"
          fullWidth
          loading={signingOut}
          disabled={checking || signingOut}
          onPress={handleSignOut}
          style={{ marginTop: spacing.sm }}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingTop: spacing.xxxl, paddingBottom: spacing.xl },
  iconCircle: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  kicker: {
    ...type.captionStrong,
    textAlign: 'center',
    marginTop: spacing.xl,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  heading: { ...type.title, fontSize: 24, lineHeight: 30, textAlign: 'center', marginTop: spacing.xs },
  body: { ...type.body, color: colors.grey, textAlign: 'center', marginTop: spacing.md, lineHeight: 21 },
  shopCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    padding: spacing.lg,
    marginTop: spacing.xl,
  },
  shopRow: { flexDirection: 'row', alignItems: 'center' },
  shopIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  debtBox: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  tips: { marginTop: spacing.xl },
  tipsTitle: { ...type.captionStrong, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: spacing.sm },
  tipRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: spacing.sm },
  tipText: { ...type.body, color: colors.grey, flex: 1, marginLeft: spacing.sm, lineHeight: 20 },
});
