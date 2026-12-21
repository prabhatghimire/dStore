'use client';

import { useEffect, useState } from 'react';
import { RetailerStatusBadge } from '@/components/StatusBadge';
import { Icon } from '@/components/icons';
import type { IconName } from '@/components/icons';
import { useToast } from '@/components/Toast';
import {
  Button,
  Card,
  Input,
  KeyValue,
  Modal,
  Notice,
  SectionHeader,
  ScreenTitle,
} from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { formatDate, formatNpr } from '@/lib/format';
import packageJson from '../../../package.json';

interface StatCell {
  icon: IconName;
  label: string;
  value: string;
}

export default function AccountPage() {
  const { user, retailer, profile, updateMyProfile, signOut } = useAuth();
  const { success, error: errorToast } = useToast();
  const shop = profile ?? retailer;

  const [shopName, setShopName] = useState(shop?.shopName ?? '');
  const [area, setArea] = useState(shop?.area ?? '');
  const [address, setAddress] = useState(shop?.address ?? '');
  const [errors, setErrors] = useState<{ shopName?: string; area?: string; address?: string }>({});
  const [saving, setSaving] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [dirty, setDirty] = useState(false);

  // Pick up server-side changes (e.g. from the admin panel) unless the shopkeeper is mid-edit.
  useEffect(() => {
    if (!shop || dirty) return;
    setShopName(shop.shopName ?? '');
    setArea(shop.area ?? '');
    setAddress(shop.address ?? '');
  }, [shop, dirty]);

  if (!shop) {
    return <ScreenTitle title="Account" subtitle="Shop details and settings" />;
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
    setDirty(true);
    setter(value);
  };

  const resetForm = () => {
    setDirty(false);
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
      await updateMyProfile({ shopName: trimmedName, area: trimmedArea, address: trimmedAddress });
      setDirty(false);
      setErrors({});
      success('Shop details saved.');
    } catch (err) {
      errorToast(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const stats = shop.stats;
  const statCells: StatCell[] = stats
    ? [
        { icon: 'receipt', label: 'Total orders', value: String(stats.totalOrders) },
        { icon: 'checkDone', label: 'Delivered', value: String(stats.deliveredOrders) },
        { icon: 'clock', label: 'Open orders', value: String(stats.openOrders) },
        { icon: 'trendingUp', label: 'Total purchases', value: formatNpr(stats.totalSales) },
      ]
    : [];

  return (
    <div className="mx-auto max-w-3xl">
      <ScreenTitle title="Account" subtitle="Shop details and settings" />

      <Card>
        <div className="p-4">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-navy-50 text-navy">
              <Icon name="storefront" className="h-[22px] w-[22px]" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-bold leading-6 text-ink">{shop.shopName}</p>
              <p className="mt-0.5 truncate text-xs text-muted">{shop.ownerName}</p>
            </div>
          </div>
          <div className="mt-3">
            <RetailerStatusBadge status={shop.status} size="sm" />
          </div>
          <hr className="my-3 border-slate-200" />
          <KeyValue label="Phone" value={phone} />
          <KeyValue label="PAN / VAT" value={shop.panVat || 'Not provided'} />
          <KeyValue label="Area" value={shop.area || '—'} />
          <KeyValue label="Address" value={shop.address || '—'} />
          <KeyValue label="Shop since" value={formatDate(shop.createdAt)} />
        </div>
      </Card>

      {statCells.length > 0 && (
        <>
          <SectionHeader title="Your activity" className="mt-8" />
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {statCells.map((cell) => (
              <div key={cell.label} className="rounded-xl border border-slate-200 bg-white p-3 shadow-card">
                <span className="mb-2 flex h-[30px] w-[30px] items-center justify-center rounded-full bg-brand-50 text-brand">
                  <Icon name={cell.icon} className="h-4 w-4" />
                </span>
                <p className="num truncate text-[17px] font-bold leading-[22px] text-ink">{cell.value}</p>
                <p className="mt-0.5 text-xs text-muted">{cell.label}</p>
              </div>
            ))}
          </div>
        </>
      )}

      <SectionHeader title="Edit shop details" subtitle="Keep your delivery address up to date" className="mt-8" />
      <Card className="mt-3">
        <div className="space-y-4 p-4">
          <Input
            label="Shop name"
            value={shopName}
            onChange={(e) => editField(setShopName)(e.target.value)}
            placeholder="e.g. Sharma Kirana Store"
            leftIcon="storefront"
            error={errors.shopName}
            maxLength={120}
            autoComplete="organization"
          />
          <Input
            label="Area"
            value={area}
            onChange={(e) => editField(setArea)(e.target.value)}
            placeholder="e.g. Baneshwor"
            leftIcon="location"
            error={errors.area}
            maxLength={80}
          />
          <Input
            label="Address"
            value={address}
            onChange={(e) => editField(setAddress)(e.target.value)}
            placeholder="Street, landmark, delivery directions"
            leftIcon="map"
            error={errors.address}
            maxLength={200}
            multiline
            optional
          />
          <p className="text-xs leading-4 text-muted">
            To change your phone number, owner name or PAN/VAT, please contact the dStore office.
          </p>
          <div className="flex items-center gap-2">
            {isDirty && (
              <Button variant="ghost" disabled={saving} onClick={resetForm}>
                Reset
              </Button>
            )}
            <Button
              className="flex-1"
              icon="check"
              loading={saving}
              disabled={saving || !isDirty}
              onClick={() => {
                void handleSave();
              }}
            >
              Save changes
            </Button>
          </div>
        </div>
      </Card>

      <SectionHeader title="Session" className="mt-8" />
      <Card className="mt-3">
        <div className="p-4">
          <p className="text-sm text-muted">
            Signed in as {shop.ownerName}
            {user?.phone ? ` (${user.phone})` : phone !== '—' ? ` (${phone})` : ''}.
          </p>
          <Button variant="secondary" icon="logout" className="mt-3" onClick={() => setSignOutOpen(true)}>
            Sign out
          </Button>
        </div>
      </Card>

      <Notice
        tone="info"
        icon="help"
        title="Need help?"
        message="Call the dStore office for account changes, khata payments or delivery questions. Our team can also update your credit limit after reviewing your account."
        className="mt-4"
      />

      <p className="mt-8 text-center text-xs text-muted">
        dStore Retailer v{packageJson.version} · Nepal B2B supply
      </p>

      <Modal
        open={signOutOpen}
        title="Sign out?"
        onClose={() => setSignOutOpen(false)}
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setSignOutOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" size="sm" onClick={() => signOut('You have been signed out.')}>
              Sign out
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">You will need your phone number and an OTP to sign in again.</p>
      </Modal>
    </div>
  );
}
