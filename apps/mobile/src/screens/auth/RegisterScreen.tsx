import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { registerRetailer } from '../../api/auth';
import { errorMessage, isApiError, isNetworkError } from '../../api/client';
import { Button, Input, Notice, Screen } from '../../components/ui';
import { AuthStackParamList } from '../../navigation/types';
import { colors, radius, spacing, type } from '../../theme';

type Props = NativeStackScreenProps<AuthStackParamList, 'Register'>;

interface FormState {
  phone: string;
  name: string;
  shopName: string;
  address: string;
  area: string;
}

type FormErrors = Partial<Record<keyof FormState, string>>;

const DIGITS_ONLY = /[^0-9]/g;

function validate(form: FormState): FormErrors {
  const errors: FormErrors = {};
  const phone = form.phone.replace(DIGITS_ONLY, '');
  if (!phone) errors.phone = 'Enter your mobile number.';
  else if (phone.length !== 10) errors.phone = 'Enter a valid 10-digit mobile number.';
  else if (!phone.startsWith('9')) errors.phone = 'A Nepali mobile number starts with 9.';

  const name = form.name.trim();
  if (name.length < 2) errors.name = 'Enter your full name.';
  else if (name.length > 80) errors.name = 'Name is too long (maximum 80 characters).';

  const shopName = form.shopName.trim();
  if (shopName.length < 2) errors.shopName = 'Enter your shop name.';
  else if (shopName.length > 120) errors.shopName = 'Shop name is too long (maximum 120 characters).';

  if (form.address.trim().length > 200) errors.address = 'Address is too long (maximum 200 characters).';
  if (form.area.trim().length > 80) errors.area = 'Area is too long (maximum 80 characters).';
  return errors;
}

export function RegisterScreen({ navigation }: Props) {
  const [form, setForm] = useState<FormState>({ phone: '', name: '', shopName: '', address: '', area: '' });
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const update = (key: keyof FormState) => (value: string) => {
    const next = key === 'phone' ? value.replace(DIGITS_ONLY, '').slice(0, 10) : value;
    setForm((prev) => ({ ...prev, [key]: next }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
    if (formError) setFormError(null);
  };

  const handleSubmit = async () => {
    if (submitting) return;
    Keyboard.dismiss();
    const nextErrors = validate(form);
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) {
      setFormError('Please fix the highlighted fields and try again.');
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      const payload = {
        phone: form.phone.replace(DIGITS_ONLY, ''),
        name: form.name.trim(),
        shopName: form.shopName.trim(),
        address: form.address.trim() || undefined,
        area: form.area.trim() || undefined,
      };
      await registerRetailer(payload);
      setSubmitted(true);
    } catch (error) {
      if (isNetworkError(error)) {
        setFormError("Can't reach dStore right now. Check your internet connection and try again.");
      } else if (isApiError(error) && error.status === 409) {
        setErrors((prev) => ({ ...prev, phone: 'This number is already registered. Sign in instead.' }));
        setFormError(error.message);
      } else {
        setFormError(errorMessage(error));
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <Screen background={colors.card} edges={['left', 'right', 'bottom']} contentStyle={styles.successContent}>
        <View style={styles.successIcon}>
          <Ionicons name="checkmark-circle" size={44} color={colors.green} />
        </View>
        <Text style={styles.successTitle}>Request received</Text>
        <Text style={styles.successHeadline}>We will call you to activate your shop.</Text>
        <Text style={styles.successBody}>
          Our team checks every new shop before opening the account. Once it is approved, sign in with your mobile
          number{' '}
          <Text style={styles.phoneStrong}>{form.phone}</Text> and we will send you a one-time code.
        </Text>

        <View style={styles.stepsCard}>
          <View style={styles.stepRow}>
            <View style={styles.stepDot}>
              <Text style={styles.stepNum}>1</Text>
            </View>
            <Text style={styles.stepText}>Our office calls you to verify your shop details.</Text>
          </View>
          <View style={styles.stepRow}>
            <View style={styles.stepDot}>
              <Text style={styles.stepNum}>2</Text>
            </View>
            <Text style={styles.stepText}>Your account is activated with a khata limit if needed.</Text>
          </View>
          <View style={[styles.stepRow, { marginBottom: 0 }]}>
            <View style={styles.stepDot}>
              <Text style={styles.stepNum}>3</Text>
            </View>
            <Text style={styles.stepText}>Sign in with your mobile number and start ordering.</Text>
          </View>
        </View>

        <View style={{ flex: 1, minHeight: spacing.xl }} />
        <Button
          title="Back to sign in"
          size="lg"
          fullWidth
          icon="log-in-outline"
          onPress={() => navigation.navigate('SignIn', { notice: 'Account request received. We will call you once it is activated.' })}
        />
      </Screen>
    );
  }

  return (
    <Screen keyboard edges={['left', 'right', 'bottom']}>
      <Text style={type.title}>Request an account</Text>
      <Text style={[type.body, { color: colors.grey, marginTop: spacing.xs, marginBottom: spacing.xl }]}>
        Tell us about your shop. Our office will call you to verify the details before your first order.
      </Text>

      {formError ? <Notice tone="error" message={formError} style={{ marginBottom: spacing.lg }} onDismiss={() => setFormError(null)} /> : null}

      <Input
        label="Mobile number"
        leftIcon="call-outline"
        placeholder="98XXXXXXXX"
        value={form.phone}
        onChangeText={update('phone')}
        keyboardType="number-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
        maxLength={10}
        error={errors.phone}
        hint="10 digits — this is the number you will sign in with."
        editable={!submitting}
      />
      <Input
        label="Owner name"
        leftIcon="person-outline"
        placeholder="e.g. Ramesh Sharma"
        value={form.name}
        onChangeText={update('name')}
        autoCapitalize="words"
        textContentType="name"
        maxLength={80}
        error={errors.name}
        editable={!submitting}
      />
      <Input
        label="Shop name"
        leftIcon="storefront-outline"
        placeholder="e.g. Sharma Kirana Store"
        value={form.shopName}
        onChangeText={update('shopName')}
        autoCapitalize="words"
        maxLength={120}
        error={errors.shopName}
        editable={!submitting}
      />
      <Input
        label="Shop address"
        optional
        leftIcon="location-outline"
        placeholder="Street, chowk, landmark"
        value={form.address}
        onChangeText={update('address')}
        autoCapitalize="words"
        maxLength={200}
        error={errors.address}
        editable={!submitting}
      />
      <Input
        label="Area / ward"
        optional
        leftIcon="map-outline"
        placeholder="e.g. Baneshwor, Kathmandu"
        value={form.area}
        onChangeText={update('area')}
        autoCapitalize="words"
        maxLength={80}
        error={errors.area}
        editable={!submitting}
        containerStyle={{ marginBottom: spacing.xl }}
      />

      <Button
        title={submitting ? 'Sending request…' : 'Send request'}
        size="lg"
        fullWidth
        loading={submitting}
        disabled={submitting}
        onPress={handleSubmit}
        icon="send-outline"
      />

      <Pressable
        accessibilityRole="button"
        onPress={() => navigation.navigate('SignIn')}
        disabled={submitting}
        style={styles.footerLink}
      >
        <Text style={type.body}>
          Already have an account? <Text style={{ color: colors.blue, fontWeight: '700' }}>Sign in</Text>
        </Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  successContent: { flexGrow: 1, paddingTop: spacing.xxl },
  successIcon: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: colors.greenSoft,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  successTitle: { ...type.captionStrong, color: colors.green, textAlign: 'center', marginTop: spacing.lg, textTransform: 'uppercase', letterSpacing: 0.8 },
  successHeadline: { ...type.title, textAlign: 'center', marginTop: spacing.xs },
  successBody: { ...type.body, color: colors.grey, textAlign: 'center', marginTop: spacing.md, lineHeight: 21 },
  phoneStrong: { color: colors.ink, fontWeight: '700' },
  stepsCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    padding: spacing.lg,
    marginTop: spacing.xl,
  },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: spacing.md },
  stepDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  stepNum: { color: colors.white, fontSize: 12, fontWeight: '700' },
  stepText: { ...type.body, flex: 1 },
  footerLink: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: spacing.lg },
});
