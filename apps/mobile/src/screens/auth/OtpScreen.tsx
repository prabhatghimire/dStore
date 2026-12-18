import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInputInstance, View } from 'react-native';
import { requestOtp, verifyOtp } from '../../api/auth';
import { errorMessage, isApiError, isNetworkError } from '../../api/client';
import { Button, Input, Notice, Screen } from '../../components/ui';
import { AuthStackParamList } from '../../navigation/types';
import { useAuth } from '../../store/AuthContext';
import { colors, radius, spacing, type } from '../../theme';

type Props = NativeStackScreenProps<AuthStackParamList, 'Otp'>;

const RESEND_SECONDS = 30;
const DIGITS_ONLY = /[^0-9]/g;

export function OtpScreen({ navigation, route }: Props) {
  const { phone } = route.params;
  const { signInWithToken } = useAuth();
  const [code, setCode] = useState('');
  const [devCode, setDevCode] = useState<string | undefined>(route.params.devCode);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS);
  const inputRef = useRef<TextInputInstance>(null);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  const handleVerify = useCallback(
    async (value?: string) => {
      if (verifying) return;
      const clean = (value ?? code).replace(DIGITS_ONLY, '');
      if (clean.length !== 6) {
        setError('Enter the 6-digit code sent to your phone.');
        return;
      }
      Keyboard.dismiss();
      setVerifying(true);
      setError(null);
      setNotice(null);
      try {
        const res = await verifyOtp(phone, clean);
        await signInWithToken(res.token);
        // On success the root navigator switches to the signed-in tabs automatically.
      } catch (err) {
        if (isNetworkError(err)) {
          setError("Can't reach dStore right now. Check your internet connection and try again.");
        } else if (isApiError(err) && err.status === 400 && /expired/i.test(err.message)) {
          setError(err.message);
          setCode('');
          inputRef.current?.focus();
        } else {
          setError(errorMessage(err));
          setCode('');
          inputRef.current?.focus();
        }
      } finally {
        setVerifying(false);
      }
    },
    [code, phone, signInWithToken, verifying],
  );

  const handleResend = async () => {
    if (resending || secondsLeft > 0) return;
    setResending(true);
    setError(null);
    setNotice(null);
    try {
      const res = await requestOtp(phone);
      setDevCode(res.devCode);
      setCode('');
      setSecondsLeft(RESEND_SECONDS);
      setNotice('A new code has been sent to your phone.');
      inputRef.current?.focus();
    } catch (err) {
      if (isNetworkError(err)) {
        setError("Can't reach dStore right now. Check your internet connection and try again.");
      } else {
        setError(errorMessage(err));
      }
    } finally {
      setResending(false);
    }
  };

  const handleChange = (value: string) => {
    setCode(value.replace(DIGITS_ONLY, '').slice(0, 6));
    if (error) setError(null);
  };

  const formattedPhone = phone.length === 10 ? `${phone.slice(0, 4)} ${phone.slice(4, 7)} ${phone.slice(7)}` : phone;
  const resendLabel = secondsLeft > 0 ? `Resend code in ${secondsLeft}s` : 'Resend code';

  return (
    <Screen keyboard edges={['left', 'right', 'bottom']}>
      <Text style={type.title}>Enter the code</Text>
      <Text style={[type.body, { color: colors.grey, marginTop: spacing.xs }]}>
        We sent a 6-digit code to{' '}
        <Text style={{ color: colors.ink, fontWeight: '700' }}>+977 {formattedPhone}</Text>.
      </Text>

      {devCode ? (
        <Notice
          tone="info"
          icon="construct-outline"
          title="Development mode"
          message={`Your test code is ${devCode}. Enter it below to sign in.`}
          style={{ marginTop: spacing.lg }}
        />
      ) : null}

      {notice ? <Notice tone="success" message={notice} style={{ marginTop: spacing.lg }} /> : null}
      {error ? <Notice tone="error" message={error} style={{ marginTop: spacing.lg }} /> : null}

      <Input
        ref={inputRef}
        containerStyle={{ marginTop: spacing.xl, marginBottom: spacing.xl }}
        label="6-digit code"
        leftIcon="keypad-outline"
        placeholder="••••••"
        value={code}
        onChangeText={handleChange}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={6}
        autoFocus
        editable={!verifying}
        returnKeyType="done"
        onSubmitEditing={() => handleVerify()}
        inputStyle={styles.codeInput}
        style={styles.codeText}
      />

      <Button
        title={verifying ? 'Verifying…' : 'Verify and sign in'}
        size="lg"
        fullWidth
        loading={verifying}
        disabled={verifying || code.length !== 6}
        onPress={() => handleVerify()}
        icon="shield-checkmark-outline"
      />

      <View style={styles.resendRow}>
        <Text style={type.body}>Didn&apos;t get the code? </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: secondsLeft > 0 || resending }}
          onPress={handleResend}
          disabled={secondsLeft > 0 || resending}
          hitSlop={8}
          style={{ minHeight: 32, justifyContent: 'center' }}
        >
          <Text
            style={{
              ...type.body,
              fontWeight: '700',
              color: secondsLeft > 0 || resending ? colors.grey : colors.blue,
            }}
          >
            {resending ? 'Sending…' : resendLabel}
          </Text>
        </Pressable>
      </View>

      <View style={styles.dividerRow}>
        <View style={styles.line} />
        <Text style={type.caption}>Wrong number?</Text>
        <View style={styles.line} />
      </View>

      <Button
        title="Use a different number"
        variant="secondary"
        size="lg"
        fullWidth
        icon="arrow-back"
        disabled={verifying}
        onPress={() => navigation.goBack()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  codeInput: { paddingVertical: 0 },
  codeText: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '700',
    letterSpacing: 8,
    textAlign: 'center',
  },
  resendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    marginTop: spacing.lg,
    minHeight: 44,
  },
  dividerRow: { flexDirection: 'row', alignItems: 'center', marginVertical: spacing.lg },
  line: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginHorizontal: spacing.md },
});
