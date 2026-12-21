'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { Button, Input, LoadingState, Notice } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { errorMessage, isApiError, isNetworkError, requestOtp, verifyOtp } from '@/lib/api';

const RESEND_SECONDS = 30;
const DIGITS_ONLY = /[^0-9]/g;

export default function VerifyPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading…" />}>
      <VerifyContent />
    </Suspense>
  );
}

function VerifyContent() {
  const router = useRouter();
  const params = useSearchParams();
  const phone = params.get('phone') ?? '';
  const { signInWithToken } = useAuth();

  const [code, setCode] = useState('');
  const [devCode, setDevCode] = useState<string | undefined>(params.get('devCode') ?? undefined);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = window.setTimeout(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft]);

  const handleVerify = async () => {
    if (verifying) return;
    const clean = code.replace(DIGITS_ONLY, '');
    if (clean.length !== 6) {
      setError('Enter the 6-digit code sent to your phone.');
      return;
    }
    setVerifying(true);
    setError(null);
    setNotice(null);
    try {
      const res = await verifyOtp(phone, clean);
      await signInWithToken(res.token);
      router.replace('/');
    } catch (err) {
      if (isNetworkError(err)) {
        setError("Can't reach dStore right now. Check your internet connection and try again.");
      } else if (isApiError(err) && err.status === 400 && /expired/i.test(err.message)) {
        setError(err.message);
        setCode('');
      } else {
        setError(errorMessage(err));
        setCode('');
      }
    } finally {
      setVerifying(false);
    }
  };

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

  const formattedPhone =
    phone.length === 10 ? `${phone.slice(0, 4)} ${phone.slice(4, 7)} ${phone.slice(7)}` : phone;
  const resendLabel = secondsLeft > 0 ? `Resend code in ${secondsLeft}s` : 'Resend code';

  if (!phone) {
    return (
      <div className="mx-auto max-w-md">
        <Notice
          tone="warn"
          title="No number to verify"
          message="Start again from the sign-in page and enter your mobile number."
        />
        <Button variant="secondary" className="mt-4" icon="back" onClick={() => router.push('/login')}>
          Back to sign in
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-[22px] font-bold leading-tight text-ink">Enter the code</h1>
      <p className="mt-1 text-sm leading-5 text-muted">
        We sent a 6-digit code to <span className="font-bold text-ink">+977 {formattedPhone}</span>.
      </p>

      {devCode && (
        <Notice
          tone="info"
          icon="construct"
          title="Development mode"
          message={`Your test code is ${devCode}. Enter it below to sign in.`}
          className="mt-4"
        />
      )}

      {notice && <Notice tone="success" message={notice} className="mt-4" />}
      {error && <Notice tone="error" message={error} className="mt-4" />}

      <div className="mt-6">
        <Input
          label="6-digit code"
          leftIcon="keypad"
          placeholder="••••••"
          value={code}
          onChange={(e) => {
            setCode(e.target.value.replace(DIGITS_ONLY, '').slice(0, 6));
            if (error) setError(null);
          }}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          autoFocus
          disabled={verifying}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void handleVerify();
          }}
          inputClassName="text-center text-2xl font-bold tracking-[0.4em]"
        />
      </div>

      <Button
        size="md"
        fullWidth
        icon="shieldCheck"
        className="mt-6"
        loading={verifying}
        disabled={verifying || code.length !== 6}
        onClick={() => {
          void handleVerify();
        }}
      >
        {verifying ? 'Verifying…' : 'Verify and sign in'}
      </Button>

      <div className="mt-5 flex min-h-[44px] flex-wrap items-center justify-center text-sm text-muted">
        <span>Didn&apos;t get the code? </span>
        <button
          type="button"
          onClick={() => {
            void handleResend();
          }}
          disabled={secondsLeft > 0 || resending}
          className="ml-1 rounded font-bold text-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:cursor-not-allowed disabled:text-muted"
        >
          {resending ? 'Sending…' : resendLabel}
        </button>
      </div>

      <div className="my-5 flex items-center gap-3">
        <span className="h-px flex-1 bg-slate-200" />
        <span className="text-xs text-muted">Wrong number?</span>
        <span className="h-px flex-1 bg-slate-200" />
      </div>

      <Button variant="secondary" size="md" fullWidth icon="back" disabled={verifying} onClick={() => router.push('/login')}>
        Use a different number
      </Button>
    </div>
  );
}
