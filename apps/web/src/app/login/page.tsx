'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { Icon } from '@/components/icons';
import { Button, Input, LoadingState, Notice } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { errorMessage, isApiError, isNetworkError, requestOtp } from '@/lib/api';

const DIGITS_ONLY = /[^0-9]/g;

type AccountIssue = 'NOT_FOUND' | 'PENDING' | 'SUSPENDED' | 'OTHER' | null;

const HIGHLIGHTS: { icon: 'tag' | 'card' | 'book'; text: string }[] = [
  { icon: 'tag', text: 'Live prices and stock from the office' },
  { icon: 'card', text: 'Order on khata credit or cash on delivery' },
  { icon: 'book', text: 'Your khata balance always up to date' },
];

export default function LoginPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading…" />}>
      <LoginContent />
    </Suspense>
  );
}

function LoginContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { notice: authNotice, clearNotice } = useAuth();

  const [carriedNotice, setCarriedNotice] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [issue, setIssue] = useState<AccountIssue>(null);
  const [issueMessage, setIssueMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const queryNotice = params.get('notice');
    const expired = params.get('expired');
    setCarriedNotice(
      queryNotice ?? (expired ? 'Your session has expired. Please sign in again.' : authNotice),
    );
    if (authNotice) clearNotice();
    // Only on first mount: the notice is consumed once shown.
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
      const query = new URLSearchParams({ phone: digits });
      if (res.devCode) query.set('devCode', res.devCode);
      router.push(`/login/verify?${query.toString()}`);
    } catch (error) {
      if (isNetworkError(error)) {
        setIssue('OTHER');
        setIssueMessage("Can't reach dStore right now. Check your internet connection and try again.");
      } else if (isApiError(error) && error.status === 404) {
        setIssue('NOT_FOUND');
        setIssueMessage('No account found for this number. Please request an account first.');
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

  return (
    <div className="grid gap-6 lg:grid-cols-[1.05fr_1fr] lg:items-start lg:gap-8">
      <section>
        <div className="rounded-xl bg-navy px-6 py-10 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-[18px] bg-white/15 text-white">
            <Icon name="storefront" className="h-8 w-8" />
          </div>
          <p className="mt-4 text-[30px] font-extrabold leading-9 tracking-tight text-white">dStore</p>
          <p className="mt-0.5 text-[13px] font-semibold text-[#C9D6EA]">Retailer app</p>
        </div>

        <h1 className="mt-8 text-2xl font-bold leading-[30px] tracking-tight text-ink">
          Stock your shop, the easy way.
        </h1>
        <p className="mt-2 text-sm leading-[21px] text-muted">
          Order wholesale stock for your shop, track deliveries, and keep an eye on your khata — all from your phone.
        </p>

        <ul className="mt-5 space-y-3">
          {HIGHLIGHTS.map((item) => (
            <li key={item.text} className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-brand-50 text-brand">
                <Icon name={item.icon} className="h-[18px] w-[18px]" />
              </span>
              <span className="text-sm font-medium text-ink">{item.text}</span>
            </li>
          ))}
        </ul>

        <p className="mt-5 text-xs leading-[18px] text-muted">
          New accounts are activated by our office before the first sign in. Already requested? Sign in with your
          mobile number to check your status.
        </p>
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="text-[22px] font-bold leading-tight text-ink">Sign in</h2>
        <p className="mt-1 text-sm leading-5 text-muted">
          Enter the mobile number registered with our office. We will send a 6-digit code to confirm it is you.
        </p>

        {carriedNotice && !issue && <Notice tone="info" message={carriedNotice} className="mt-4" />}

        {issue && issueMessage && (
          <Notice
            tone={issueTone}
            title={
              issue === 'PENDING'
                ? 'Waiting for approval'
                : issue === 'SUSPENDED'
                  ? 'Account suspended'
                  : issue === 'NOT_FOUND'
                    ? 'Number not registered'
                    : undefined
            }
            message={issueMessage}
            className="mt-4"
          />
        )}

        <div className="mt-4">
          <Input
            label="Mobile number"
            leftIcon="call"
            placeholder="98XXXXXXXX"
            value={phone}
            onChange={(e) => handleChange(e.target.value)}
            inputMode="numeric"
            autoComplete="tel"
            maxLength={10}
            error={fieldError}
            hint="10 digits, no spaces or country code."
            disabled={submitting}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleContinue();
            }}
          />
        </div>

        <Button
          size="md"
          fullWidth
          iconRight="arrowForward"
          className="mt-4"
          loading={submitting}
          disabled={submitting || phone.length === 0}
          onClick={() => {
            void handleContinue();
          }}
        >
          {submitting ? 'Sending code…' : 'Continue'}
        </Button>

        {issue === 'PENDING' && (
          <div className="mt-4 rounded-xl bg-slate-50 p-4">
            <p className="text-sm font-semibold text-ink">What happens next?</p>
            <p className="mt-1 text-sm leading-[21px] text-muted">
              Our team calls new shops to verify details. Once your account is activated, come back and sign in with
              this same number.
            </p>
          </div>
        )}

        {issue === 'SUSPENDED' && (
          <div className="mt-4 rounded-xl bg-slate-50 p-4">
            <p className="text-sm font-semibold text-ink">Need help?</p>
            <p className="mt-1 text-sm leading-[21px] text-muted">
              Please contact the dStore office to resolve the status of your account.
            </p>
          </div>
        )}

        {issue === 'NOT_FOUND' && (
          <Button
            variant="secondary"
            size="md"
            fullWidth
            icon="addCircle"
            className="mt-3"
            onClick={() => router.push('/login/register')}
          >
            Request an account
          </Button>
        )}

        <p className="mt-5 text-center text-sm text-muted">
          New to dStore?{' '}
          <Link href="/login/register" className="font-bold text-brand hover:underline">
            Request an account
          </Link>
        </p>
      </section>
    </div>
  );
}
