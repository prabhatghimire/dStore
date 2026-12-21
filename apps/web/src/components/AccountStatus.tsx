'use client';

import { useState } from 'react';
import { formatNpr } from '@/lib/format';
import { useAuth } from '@/lib/auth';
import { Icon } from './icons';
import { Button, Notice } from './ui';

/** Shown when a signed-in account is PENDING approval or SUSPENDED by the office. */
export function AccountStatus() {
  const { status, retailer, signOut, refreshSession } = useAuth();
  const [checking, setChecking] = useState(false);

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

  return (
    <div className="flex min-h-screen justify-center bg-white px-4 py-10 sm:px-6">
      <div className="flex w-full max-w-lg flex-col">
        <div className="flex flex-1 flex-col">
          <div
            className={`mx-auto flex h-[88px] w-[88px] items-center justify-center rounded-full ${
              pending ? 'bg-warn-50 text-warn' : 'bg-danger-50 text-danger'
            }`}
          >
            <Icon name={pending ? 'hourglass' : 'pauseCircle'} className="h-10 w-10" />
          </div>

          <p
            className={`mt-6 text-center text-xs font-bold uppercase tracking-[0.08em] ${
              pending ? 'text-warn' : 'text-danger'
            }`}
          >
            {pending ? 'Pending approval' : 'Account suspended'}
          </p>
          <h1 className="mt-1 text-center text-2xl font-bold leading-[30px] text-ink">
            {pending ? 'Your account is waiting for approval' : 'Your account is on hold'}
          </h1>
          <p className="mt-4 text-center text-sm leading-[21px] text-muted">
            {pending
              ? 'We have your shop request. Our team will call you to verify the details, and then activate your account. You can sign in again as soon as it is approved.'
              : 'Your shop account has been temporarily suspended. Please contact the dStore office so we can resolve it and turn ordering back on.'}
          </p>

          {retailer && (
            <div className="mt-6 rounded-xl bg-slate-50 p-4">
              <div className="flex items-center">
                <div className="mr-3 flex h-[38px] w-[38px] items-center justify-center rounded-[10px] bg-white text-navy shadow-sm">
                  <Icon name="storefront" className="h-[18px] w-[18px]" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{retailer.shopName}</p>
                  <p className="truncate text-xs text-muted">
                    {retailer.ownerName}
                    {retailer.phone ? ` · ${retailer.phone}` : ''}
                  </p>
                </div>
              </div>
              {!pending && (
                <div className="mt-3 border-t border-slate-200 pt-3">
                  <p className="text-xs text-muted">Outstanding khata balance</p>
                  <p className="num mt-0.5 text-base font-bold text-ink">{formatNpr(retailer.outstanding)}</p>
                </div>
              )}
            </div>
          )}

          {pending ? (
            <div className="mt-6">
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.06em] text-slate-500">While you wait</p>
              <div className="mb-2 flex items-start gap-2">
                <Icon name="call" className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                <p className="flex-1 text-sm leading-5 text-muted">
                  Keep your phone nearby — the office will call to confirm your shop.
                </p>
              </div>
              <div className="flex items-start gap-2">
                <Icon name="document" className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                <p className="flex-1 text-sm leading-5 text-muted">
                  Have your PAN/VAT details ready if you plan to order on credit.
                </p>
              </div>
            </div>
          ) : (
            <Notice
              tone="warn"
              title="Need to settle a balance?"
              message="Contact the office to clear any outstanding amount. Once the account is reactivated, sign in again to see your shop and khata."
              className="mt-6"
            />
          )}
        </div>

        <div className="mt-8">
          <Button
            variant="secondary"
            size="md"
            fullWidth
            icon="refresh"
            loading={checking}
            disabled={checking}
            onClick={() => {
              void handleCheck();
            }}
          >
            {checking ? 'Checking…' : 'Check again'}
          </Button>
          <Button
            variant="ghost"
            size="md"
            fullWidth
            className="mt-2"
            disabled={checking}
            onClick={() => signOut()}
          >
            Sign out
          </Button>
        </div>
      </div>
    </div>
  );
}
