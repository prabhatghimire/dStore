import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { errorMessage } from '../api/client';
import { RetailerStatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import {
  Button,
  Card,
  Input,
  KeyValue,
  Notice,
  Screen,
  ScreenTitle,
  SectionHeader,
  type IconName,
} from '../components/ui';
import { formatDate, formatNpr } from '../lib/format';
import { useAuth } from '../store/AuthContext';
import { colors, radius, spacing, type } from '../theme';

interface StatCell {
  icon: IconName;
  label: string;
  value: string;
}

export function AccountScreen() {
  const { user, retailer, profile, updateMyProfile, signOut } = useAuth();
  const { showToast } = useToast();
  const shop = profile ?? retailer;

  const [shopName, setShopName] = useState(shop?.shopName ?? '');
  const [area, setArea] = useState(shop?.area ?? '');
  const [address, setAddress] = useState(shop?.address ?? '');
  const [errors, setErrors] = useState<{ shopName?: string; area?: string; address?: string }>({});
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const dirty = useRef(false);

  // Pick up server-side changes (e.g. from the admin panel) unless the shopkeeper is mid-edit.
  useEffect(() => {
    if (!shop || dirty.current) return;
    setShopName(shop.shopName ?? '');
    setArea(shop.area ?? '');
    setAddress(shop.address ?? '');
  }, [shop]);

  if (!shop) {
    return (
      <Screen>
        <ScreenTitle title="Account" subtitle="Shop details and settings" />
      </Screen>
    );
  }

  const phone = shop.phone ?? user?.phone ?? '—';
  const trimmedName = shopName.trim();
  const trimmedArea = area.trim();
  const trimmedAddress = address.trim();
  const isDirty =
    trimmedName !== shop.shopName.trim() ||
    trimmedArea !== (shop.area ?? '').trim() ||
    trimmedAddress !== (shop.address ?? '').trim();

  const editField = (setter: (v: string) => void) => (value: string) => {
    dirty.current = true;
    setter(value);
  };

  const resetForm = () => {
    dirty.current = false;
    setShopName(shop.shopName ?? '');
    setArea(shop.area ?? '');
    setAddress(shop.address ?? '');
    setErrors({});
  };

  const validate = (): boolean => {
    const next: { shopName?: string; area?: string; address?: string } = {};
    if (trimmedName.length < 2) next.shopName = 'Enter your shop name (at least 2 characters).';
    else if (trimmedName.length > 120) next.shopName = 'Shop name must be 120 characters or fewer.';
    if (trimmedArea.length > 80) next.area = 'Area must be 80 characters or fewer.';
    if (trimmedAddress.length > 200) next.address = 'Address must be 200 characters or fewer.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSave = async () => {
    if (saving) return;
    if (!validate()) return;
    setSaving(true);
    try {
      await updateMyProfile({
        shopName: trimmedName,
        area: trimmedArea,
        address: trimmedAddress,
      });
      dirty.current = false;
      setErrors({});
      showToast('Shop details saved.', 'success');
    } catch (err) {
      showToast(errorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const confirmSignOut = () => {
    if (signingOut) return;
    Alert.alert('Sign out?', 'You will need your phone number and an OTP to sign in again.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: () => {
          setSigningOut(true);
          void signOut('You have been signed out.').finally(() => setSigningOut(false));
        },
      },
    ]);
  };

  const stats = shop.stats;
  const statCells: StatCell[] = stats
    ? [
        { icon: 'receipt-outline', label: 'Total orders', value: String(stats.totalOrders) },
        { icon: 'checkmark-done-outline', label: 'Delivered', value: String(stats.deliveredOrders) },
        { icon: 'time-outline', label: 'Open orders', value: String(stats.openOrders) },
        { icon: 'trending-up-outline', label: 'Total purchases', value: formatNpr(stats.totalSales) },
      ]
    : [];

  return (
    <Screen keyboard contentStyle={{ paddingTop: spacing.xl }}>
      <ScreenTitle title="Account" subtitle="Shop details and settings" />

      <Card style={{ marginTop: spacing.lg }}>
        <View style={styles.shopHead}>
          <View style={styles.shopIcon}>
            <Ionicons name="storefront-outline" size={22} color={colors.navy} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.shopName}>{shop.shopName}</Text>
            <Text style={[type.caption, { marginTop: 2 }]}>{shop.ownerName}</Text>
          </View>
        </View>
        <View style={styles.badgeLine}>
          <RetailerStatusBadge status={shop.status} size="sm" />
        </View>
        <View style={styles.divider} />
        <KeyValue label="Phone" value={phone} />
        <KeyValue label="PAN / VAT" value={shop.panVat || 'Not provided'} />
        <KeyValue label="Area" value={shop.area || '—'} />
        <KeyValue label="Address" value={shop.address || '—'} />
        <KeyValue label="Shop since" value={formatDate(shop.createdAt)} />
      </Card>

      {statCells.length > 0 ? (
        <>
          <SectionHeader title="Your activity" style={{ marginTop: spacing.xxl }} />
          <View style={styles.statGrid}>
            {statCells.map((cell) => (
              <View key={cell.label} style={styles.statCell}>
                <View style={styles.statIcon}>
                  <Ionicons name={cell.icon} size={16} color={colors.blue} />
                </View>
                <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
                  {cell.value}
                </Text>
                <Text style={type.caption}>{cell.label}</Text>
              </View>
            ))}
          </View>
        </>
      ) : null}

      <SectionHeader title="Edit shop details" subtitle="Keep your delivery address up to date" style={{ marginTop: spacing.xxl }} />
      <Card style={{ marginTop: spacing.md }}>
        <Input
          label="Shop name"
          value={shopName}
          onChangeText={editField(setShopName)}
          placeholder="e.g. Sharma Kirana Store"
          leftIcon="storefront-outline"
          error={errors.shopName}
          maxLength={120}
          autoCapitalize="words"
          returnKeyType="next"
        />
        <Input
          label="Area"
          value={area}
          onChangeText={editField(setArea)}
          placeholder="e.g. Baneshwor"
          leftIcon="location-outline"
          error={errors.area}
          maxLength={80}
          autoCapitalize="words"
          returnKeyType="next"
        />
        <Input
          label="Address"
          value={address}
          onChangeText={editField(setAddress)}
          placeholder="Street, landmark, delivery directions"
          leftIcon="map-outline"
          error={errors.address}
          maxLength={200}
          multiline
          optional
          containerStyle={{ marginBottom: spacing.sm }}
        />
        <Text style={styles.readOnlyHint}>
          To change your phone number, owner name or PAN/VAT, please contact the dStore office.
        </Text>
        <View style={styles.editActions}>
          {isDirty ? (
            <Button title="Reset" variant="ghost" onPress={resetForm} disabled={saving} style={{ marginRight: spacing.sm }} />
          ) : null}
          <Button
            title="Save changes"
            icon="checkmark"
            onPress={() => {
              void handleSave();
            }}
            loading={saving}
            disabled={saving || !isDirty}
            style={{ flex: 1 }}
          />
        </View>
      </Card>

      <SectionHeader title="Session" style={{ marginTop: spacing.xxl }} />
      <Card style={{ marginTop: spacing.md }}>
        <Text style={[type.body, { color: colors.grey }]}>
          Signed in as {shop.ownerName}
          {user?.phone ? ` (${user.phone})` : phone !== '—' ? ` (${phone})` : ''}.
        </Text>
        <Button
          title={signingOut ? 'Signing out…' : 'Sign out'}
          variant="secondary"
          icon="log-out-outline"
          loading={signingOut}
          disabled={signingOut}
          onPress={confirmSignOut}
          style={{ marginTop: spacing.md }}
        />
      </Card>

      <Notice
        tone="info"
        icon="help-circle-outline"
        title="Need help?"
        message="Call the dStore office for account changes, khata payments or delivery questions. Our team can also update your credit limit after reviewing your account."
        style={{ marginTop: spacing.lg }}
      />

      <Text style={styles.version}>
        dStore Retailer v{Constants.expoConfig?.version ?? '1.0.0'} · Nepal B2B supply
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  shopHead: { flexDirection: 'row', alignItems: 'center' },
  shopIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.navySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  shopName: { ...type.section, fontSize: 18, lineHeight: 24 },
  badgeLine: { flexDirection: 'row', marginTop: spacing.md },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: spacing.md },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginTop: spacing.md },
  statCell: {
    width: '47.5%',
    flexGrow: 1,
    backgroundColor: colors.card,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  statIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.blueSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  statValue: { ...type.section, fontSize: 17, lineHeight: 22 },
  readOnlyHint: { ...type.caption, marginBottom: spacing.md },
  editActions: { flexDirection: 'row', alignItems: 'center' },
  version: { ...type.caption, textAlign: 'center', marginTop: spacing.xxl },
});
