import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { requestOtp } from '../../api/auth';
import { errorMessage, isApiError, isNetworkError } from '../../api/client';
import { Button, Input, Notice, Screen } from '../../components/ui';
import { AuthStackParamList } from '../../navigation/types';
import { useAuth } from '../../store/AuthContext';
import { colors, spacing, type } from '../../theme';

type Props = NativeStackScreenProps<AuthStackParamList, 'SignIn'>;

const DIGITS_ONLY = /[^0-9]/g;

type AccountIssue = 'NOT_FOUND' | 'PENDING' | 'SUSPENDED' | 'OTHER' | null;

export function SignInScreen({ navigation, route }: Props) {
  const { notice: authNotice, clearNotice } = useAuth();
  const carriedNotice = route.params?.notice ?? authNotice ?? null;
  const [phone, setPhone] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [issue, setIssue] = useState<AccountIssue>(null);
  const [issueMessage, setIssueMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // The notice is consumed once shown; clear it so it does not reappear later.
  useEffect(() => {
    if (authNotice) clearNotice();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleChange = (value: string) => {
    setPhone(value.replace(DIGITS_ONLY, '').slice(0, 10));
    if (fieldError) setFieldError(null);
    if (issue) {
      setIssue(null);
      setIssueMessage(null);
    }
  };

  const handleContinue = async () => {
    if (submitting) return;
    Keyboard.dismiss();
    const digits = phone.replace(DIGITS_ONLY, '');
    if (!digits) {
      setFieldError('Enter your mobile number.');
      return;
    }
    if (digits.length !== 10) {
      setFieldError('Enter a valid 10-digit mobile number.');
      return;
    }
    if (!digits.startsWith('9')) {
      setFieldError('A Nepali mobile number starts with 9.');
      return;
    }
    setSubmitting(true);
    setIssue(null);
    setIssueMessage(null);
    try {
      const res = await requestOtp(digits);
      navigation.navigate('Otp', { phone: digits, devCode: res.devCode });
    } catch (error) {
      if (isNetworkError(error)) {
        setIssue('OTHER');
        setIssueMessage("Can't reach dStore right now. Check your internet connection and try again.");
      } else if (isApiError(error) && error.status === 404) {
        setIssue('NOT_FOUND');
        setIssueMessage("No account found for this number. Please request an account first.");
      } else if (isApiError(error) && error.status === 403) {
        const lower = error.message.toLowerCase();
        if (lower.includes('suspend')) {
          setIssue('SUSPENDED');
          setIssueMessage(error.message);
        } else if (lower.includes('approval') || lower.includes('waiting')) {
          setIssue('PENDING');
          setIssueMessage(error.message);
        } else {
          setIssue('OTHER');
          setIssueMessage(error.message);
        }
      } else {
        setIssue('OTHER');
        setIssueMessage(errorMessage(error));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const issueTone = issue === 'NOT_FOUND' || issue === 'PENDING' ? 'warn' : 'error';
  const canRequestAccount = issue === 'NOT_FOUND';

  return (
    <Screen keyboard edges={['left', 'right', 'bottom']}>
      <Text style={type.title}>Sign in</Text>
      <Text style={[type.body, { color: colors.grey, marginTop: spacing.xs, marginBottom: spacing.xl }]}>
        Enter the mobile number registered with our office. We will send a 6-digit code to confirm it is you.
      </Text>

      {carriedNotice && !issue ? (
        <Notice tone="info" message={carriedNotice} style={{ marginBottom: spacing.lg }} />
      ) : null}

      {issue && issueMessage ? (
        <Notice
          tone={issueTone}
          title={issue === 'PENDING' ? 'Waiting for approval' : issue === 'SUSPENDED' ? 'Account suspended' : issue === 'NOT_FOUND' ? 'Number not registered' : undefined}
          message={issueMessage}
          style={{ marginBottom: spacing.lg }}
        />
      ) : null}

      <Input
        label="Mobile number"
        leftIcon="call-outline"
        placeholder="98XXXXXXXX"
        value={phone}
        onChangeText={handleChange}
        keyboardType="number-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
        maxLength={10}
        error={fieldError}
        hint="10 digits, no spaces or country code."
        editable={!submitting}
        returnKeyType="done"
        onSubmitEditing={handleContinue}
        autoFocus={!carriedNotice}
      />

      <Button
        title={submitting ? 'Sending code…' : 'Continue'}
        size="lg"
        fullWidth
        loading={submitting}
        disabled={submitting || phone.length === 0}
        onPress={handleContinue}
        iconRight="arrow-forward"
      />

      {issue === 'PENDING' ? (
        <View style={styles.helpBox}>
          <Text style={styles.helpTitle}>What happens next?</Text>
          <Text style={styles.helpText}>
            Our team calls new shops to verify details. Once your account is activated, come back and sign in with this
            same number.
          </Text>
        </View>
      ) : null}

      {issue === 'SUSPENDED' ? (
        <View style={styles.helpBox}>
          <Text style={styles.helpTitle}>Need help?</Text>
          <Text style={styles.helpText}>Please contact the dStore office to resolve the status of your account.</Text>
        </View>
      ) : null}

      {canRequestAccount ? (
        <Button
          title="Request an account"
          variant="secondary"
          size="lg"
          fullWidth
          icon="add-circle-outline"
          onPress={() => navigation.navigate('Register')}
          style={{ marginTop: spacing.md }}
        />
      ) : null}

      <Pressable
        accessibilityRole="button"
        onPress={() => navigation.navigate('Register')}
        disabled={submitting}
        style={styles.footerLink}
      >
        <Text style={type.body}>
          New to dStore? <Text style={{ color: colors.blue, fontWeight: '700' }}>Request an account</Text>
        </Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  helpBox: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: spacing.lg,
    marginTop: spacing.lg,
  },
  helpTitle: { ...type.bodyStrong, marginBottom: spacing.xs },
  helpText: { ...type.body, color: colors.grey, lineHeight: 21 },
  footerLink: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: spacing.lg },
});
