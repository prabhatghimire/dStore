'use client';

import { useEffect, useState } from 'react';
import { useToast } from '@/components/Toast';
import {
  Button,
  Card,
  ErrorState,
  Field,
  InlineError,
  PageHeader,
  Skeleton,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatNPR } from '@/lib/format';
import { useResource } from '@/lib/hooks';
import type { Settings } from '@/lib/types';

interface FormState {
  deliveryCharge: string;
  freeDeliveryAbove: string;
  minOrderValue: string;
  storeNotice: string;
  officePhone: string;
}

function toForm(s: Settings): FormState {
  return {
    deliveryCharge: String(s.deliveryCharge),
    freeDeliveryAbove: String(s.freeDeliveryAbove),
    minOrderValue: String(s.minOrderValue),
    storeNotice: s.storeNotice ?? '',
    officePhone: s.officePhone ?? '',
  };
}

function validate(form: FormState): string | null {
  const deliveryCharge = Number(form.deliveryCharge);
  if (form.deliveryCharge.trim() === '' || !Number.isFinite(deliveryCharge) || deliveryCharge < 0) {
    return 'Delivery charge must be zero or more.';
  }
  const freeDeliveryAbove = Number(form.freeDeliveryAbove);
  if (form.freeDeliveryAbove.trim() === '' || !Number.isFinite(freeDeliveryAbove) || freeDeliveryAbove < 0) {
    return 'Free delivery threshold must be zero or more.';
  }
  const minOrderValue = Number(form.minOrderValue);
  if (form.minOrderValue.trim() === '' || !Number.isFinite(minOrderValue) || minOrderValue < 0) {
    return 'Minimum order value must be zero or more.';
  }
  if (form.storeNotice.length > 300) {
    return 'Store notice must be 300 characters or fewer.';
  }
  if (form.officePhone.trim().length > 20) {
    return 'Office phone must be 20 characters or fewer.';
  }
  if (form.officePhone.trim() && !/^[0-9+\-\s()]+$/.test(form.officePhone.trim())) {
    return 'Office phone can only contain digits, spaces, +, -, ( and ).';
  }
  return null;
}

function SettingsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
      <div className="card space-y-4 p-5 lg:col-span-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
      <div className="card h-64 p-5">
        <Skeleton className="h-full w-full" />
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const { success } = useToast();
  const { data: settings, loading, error, reload, setData } = useResource<Settings>(
    () => api.get<Settings>('/settings'),
    [],
  );

  const [form, setForm] = useState<FormState>({
    deliveryCharge: '',
    freeDeliveryAbove: '',
    minOrderValue: '',
    storeNotice: '',
    officePhone: '',
  });
  const [dirty, setDirty] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Hydrate the form once the settings arrive (or after a reload).
  useEffect(() => {
    if (settings) {
      setForm(toForm(settings));
      setDirty(false);
    }
  }, [settings]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setDirty(true);
    setSaveError(null);
  };

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    const problem = validate(form);
    if (problem) {
      setSaveError(problem);
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const updated = await api.patch<Settings>('/settings', {
        deliveryCharge: Number(form.deliveryCharge),
        freeDeliveryAbove: Number(form.freeDeliveryAbove),
        minOrderValue: Number(form.minOrderValue),
        storeNotice: form.storeNotice.trim(),
        officePhone: form.officePhone.trim(),
      });
      setData(updated);
      setForm(toForm(updated));
      setDirty(false);
      success('Store settings saved. New orders will use these rules right away.');
    } catch (err) {
      setSaveError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  function reset() {
    if (settings) {
      setForm(toForm(settings));
      setDirty(false);
      setSaveError(null);
    }
  }

  if (loading && !settings) {
    return (
      <>
        <PageHeader
          title="Settings"
          subtitle="Delivery charge, free delivery threshold, minimum order value, store notice and office phone"
        />
        <SettingsSkeleton />
      </>
    );
  }

  if (error && !settings) {
    return (
      <>
        <PageHeader
          title="Settings"
          subtitle="Delivery charge, free delivery threshold, minimum order value, store notice and office phone"
        />
        <div className="card">
          <ErrorState message={error} onRetry={reload} />
        </div>
      </>
    );
  }

  const deliveryCharge = Number(form.deliveryCharge);
  const freeDeliveryAbove = Number(form.freeDeliveryAbove);
  const minOrderValue = Number(form.minOrderValue);
  const numbersOk =
    form.deliveryCharge.trim() !== '' &&
    form.freeDeliveryAbove.trim() !== '' &&
    form.minOrderValue.trim() !== '' &&
    [deliveryCharge, freeDeliveryAbove, minOrderValue].every((n) => Number.isFinite(n) && n >= 0);
  const thresholdBelowMin = numbersOk && freeDeliveryAbove > 0 && freeDeliveryAbove < minOrderValue;

  return (
    <>
      <PageHeader
        title="Settings"
        subtitle="Delivery charge, free delivery threshold, minimum order value, store notice and office phone"
      />

      <form onSubmit={onSubmit} noValidate>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="space-y-5 lg:col-span-2">
            <Card title="Order rules" subtitle="Applied to every new order placed from the retailer app">
              <div className="grid grid-cols-1 gap-4 px-4 py-4 sm:grid-cols-2 sm:px-5">
                <Field
                  label="Delivery charge (NPR)"
                  required
                  hint="Added to orders below the free delivery threshold"
                >
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    value={form.deliveryCharge}
                    onChange={(e) => set('deliveryCharge', e.target.value)}
                    className="input num"
                    disabled={saving}
                  />
                </Field>

                <Field
                  label="Free delivery above (NPR)"
                  required
                  hint="Orders with a subtotal at or above this amount pay no delivery charge"
                >
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    value={form.freeDeliveryAbove}
                    onChange={(e) => set('freeDeliveryAbove', e.target.value)}
                    className="input num"
                    disabled={saving}
                  />
                </Field>

                <Field
                  label="Minimum order value (NPR)"
                  required
                  hint="Retailers cannot place an order below this subtotal"
                  className="sm:col-span-2 sm:max-w-[calc(50%-0.5rem)]"
                >
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    value={form.minOrderValue}
                    onChange={(e) => set('minOrderValue', e.target.value)}
                    className="input num"
                    disabled={saving}
                  />
                </Field>
              </div>
            </Card>

            <Card title="Office contact" subtitle="Used by the Call office actions in the retailer app and web app">
              <div className="space-y-3 px-4 py-4 sm:px-5">
                <Field
                  label="Office phone number"
                  hint="Optional — leave blank and the apps will show a 'not configured' message instead of dialing."
                >
                  <input
                    type="tel"
                    value={form.officePhone}
                    onChange={(e) => set('officePhone', e.target.value)}
                    maxLength={20}
                    className="input num"
                    placeholder="e.g. 01-4444444 or +977 9800000000"
                    disabled={saving}
                  />
                </Field>
              </div>
            </Card>

            <Card title="Store notice" subtitle="Shown as a banner on the retailer home screen">
              <div className="space-y-3 px-4 py-4 sm:px-5">
                <Field
                  label="Notice text"
                  hint="Optional — leave blank to hide the banner. Up to 300 characters."
                >
                  <textarea
                    rows={3}
                    value={form.storeNotice}
                    onChange={(e) => set('storeNotice', e.target.value)}
                    maxLength={300}
                    className="input resize-none"
                    placeholder="e.g. Dashain holiday: no deliveries from 3–5 October."
                    disabled={saving}
                  />
                </Field>
                <p className="num text-right text-xs text-muted">{form.storeNotice.length}/300</p>
              </div>
            </Card>
          </div>

          <div className="space-y-5">
            <Card title="How this plays out">
              <div className="space-y-3 px-4 py-4 text-sm sm:px-5">
                {numbersOk ? (
                  <>
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-muted">Minimum order</span>
                      <span className="num text-right font-semibold text-ink">
                        {formatNPR(minOrderValue)}
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-muted">Delivery charge</span>
                      <span className="num text-right font-semibold text-ink">
                        {formatNPR(deliveryCharge)}
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-muted">Free delivery from</span>
                      <span className="num text-right font-semibold text-ink">
                        {freeDeliveryAbove > 0 ? formatNPR(freeDeliveryAbove) : 'Never'}
                      </span>
                    </div>
                    <div className="rounded-lg bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-600">
                      {thresholdBelowMin ? (
                        <span className="text-warn">
                          The free delivery threshold is below the minimum order value, so every valid order
                          qualifies for free delivery.
                        </span>
                      ) : freeDeliveryAbove > 0 ? (
                        <>
                          A {formatNPR(minOrderValue)} order pays {formatNPR(deliveryCharge)} delivery. Orders of{' '}
                          {formatNPR(freeDeliveryAbove)} or more are delivered free.
                        </>
                      ) : (
                        <>Every order pays {formatNPR(deliveryCharge)} delivery.</>
                      )}
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-muted">Enter valid amounts to preview how orders will be charged.</p>
                )}
              </div>
            </Card>

            <Card title="Save">
              <div className="space-y-3 px-4 py-4 sm:px-5">
                <InlineError message={saveError} />
                <Button type="submit" loading={saving} disabled={!dirty} className="w-full">
                  {dirty ? 'Save settings' : 'All changes saved'}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full"
                  disabled={!dirty || saving}
                  onClick={reset}
                >
                  Discard changes
                </Button>
                <p className="text-xs leading-relaxed text-muted">
                  Changes apply to new orders only. Orders already placed keep the charges that were shown when
                  they were placed.
                </p>
              </div>
            </Card>
          </div>
        </div>
      </form>
    </>
  );
}
