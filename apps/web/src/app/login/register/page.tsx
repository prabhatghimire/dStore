'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Icon } from '@/components/icons';
import { Button, Input, Notice } from '@/components/ui';
import { errorMessage, isApiError, isNetworkError, registerRetailer } from '@/lib/api';

const DIGITS_ONLY = /[^0-9]/g;

interface FormState {
  phone: string;
  name: string;
  shopName: string;
  address: string;
  area: string;
}

type FormErrors = Partial<Record<keyof FormState, string>>;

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

export default function RegisterPage() {
  const router = useRouter();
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
    const nextErrors = validate(form);
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) {
      setFormError('Please fix the highlighted fields and try again.');
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      await registerRetailer({
        phone: form.phone.replace(DIGITS_ONLY, ''),
        name: form.name.trim(),
        shopName: form.shopName.trim(),
        address: form.address.trim() || undefined,
        area: form.area.trim() || undefined,
      });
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
      <div className="mx-auto flex max-w-lg flex-col">
        <div className="mx-auto flex h-[84px] w-[84px] items-center justify-center rounded-full bg-success-50 text-success">
          <Icon name="checkCircle" className="h-11 w-11" />
        </div>
        <p className="mt-5 text-center text-xs font-bold uppercase tracking-[0.08em] text-success">Request received</p>
        <h1 className="mt-1 text-center text-[22px] font-bold leading-tight text-ink">
          We will call you to activate your shop.
        </h1>
        <p className="mt-3 text-center text-sm leading-[21px] text-muted">
          Our team checks every new shop before opening the account. Once it is approved, sign in with your mobile
          number <span className="font-bold text-ink">{form.phone}</span> and we will send you a one-time code.
        </p>

        <div className="mt-5 rounded-xl bg-slate-50 p-4">
          {[
            'Our office calls you to verify your shop details.',
            'Your account is activated with a khata limit if needed.',
            'Sign in with your mobile number and start ordering.',
          ].map((step, index) => (
            <div key={step} className={index === 2 ? 'flex items-start' : 'mb-3 flex items-start'}>
              <span className="mr-3 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy text-xs font-bold text-white">
                {index + 1}
              </span>
              <p className="flex-1 text-sm leading-5 text-ink">{step}</p>
            </div>
          ))}
        </div>

        <Button
          size="md"
          fullWidth
          icon="login"
          className="mt-8"
          onClick={() =>
            router.push('/login?notice=' + encodeURIComponent('Account request received. We will call you once it is activated.'))
          }
        >
          Back to sign in
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-[22px] font-bold leading-tight text-ink">Request an account</h1>
      <p className="mt-1 text-sm leading-5 text-muted">
        Tell us about your shop. Our office will call you to verify the details before your first order.
      </p>

      {formError && <Notice tone="error" message={formError} onDismiss={() => setFormError(null)} className="mt-4" />}

      <div className="mt-4 space-y-4">
        <Input
          label="Mobile number"
          leftIcon="call"
          placeholder="98XXXXXXXX"
          value={form.phone}
          onChange={(e) => update('phone')(e.target.value)}
          inputMode="numeric"
          autoComplete="tel"
          maxLength={10}
          error={errors.phone}
          hint="10 digits — this is the number you will sign in with."
          disabled={submitting}
        />
        <Input
          label="Owner name"
          leftIcon="person"
          placeholder="e.g. Ramesh Sharma"
          value={form.name}
          onChange={(e) => update('name')(e.target.value)}
          autoCapitalize="words"
          autoComplete="name"
          maxLength={80}
          error={errors.name}
          disabled={submitting}
        />
        <Input
          label="Shop name"
          leftIcon="storefront"
          placeholder="e.g. Sharma Kirana Store"
          value={form.shopName}
          onChange={(e) => update('shopName')(e.target.value)}
          autoCapitalize="words"
          maxLength={120}
          error={errors.shopName}
          disabled={submitting}
        />
        <Input
          label="Shop address"
          optional
          leftIcon="location"
          placeholder="Street, chowk, landmark"
          value={form.address}
          onChange={(e) => update('address')(e.target.value)}
          autoCapitalize="words"
          maxLength={200}
          error={errors.address}
          disabled={submitting}
        />
        <Input
          label="Area / ward"
          optional
          leftIcon="map"
          placeholder="e.g. Baneshwor, Kathmandu"
          value={form.area}
          onChange={(e) => update('area')(e.target.value)}
          autoCapitalize="words"
          maxLength={80}
          error={errors.area}
          disabled={submitting}
        />
      </div>

      <Button
        size="md"
        fullWidth
        icon="send"
        className="mt-6"
        loading={submitting}
        disabled={submitting}
        onClick={() => {
          void handleSubmit();
        }}
      >
        {submitting ? 'Sending request…' : 'Send request'}
      </Button>

      <p className="mt-5 text-center text-sm text-muted">
        Already have an account?{' '}
        <button
          type="button"
          onClick={() => router.push('/login')}
          disabled={submitting}
          className="rounded font-bold text-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
        >
          Sign in
        </button>
      </p>
    </div>
  );
}
