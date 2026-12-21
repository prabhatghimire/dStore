import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../src/prisma/prisma.service';
import { SETTING_DEFAULTS } from '../../src/settings/settings.service';
import { buildServices, connectCleanDb } from '../helpers/fixtures';

describe('SettingsService against PostgreSQL (integration)', () => {
  let prisma: PrismaService;
  let svc: ReturnType<typeof buildServices>;

  beforeAll(async () => {
    prisma = await connectCleanDb();
    svc = buildServices(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('falls back to defaults when no rows exist', async () => {
    expect(await svc.settings.getRaw()).toEqual(SETTING_DEFAULTS);
    expect(await svc.settings.getNumbers()).toEqual({
      deliveryCharge: 100,
      freeDeliveryAbove: 5000,
      minOrderValue: 1000,
      storeNotice: '',
      officePhone: '',
    });
    expect(await prisma.setting.count()).toBe(0);
  });

  it('persists only the supplied override and merges with defaults', async () => {
    const updated = await svc.settings.update({ storeNotice: '  Dashain hours: 9am–6pm  ' });
    expect(updated).toEqual({
      deliveryCharge: 100,
      freeDeliveryAbove: 5000,
      minOrderValue: 1000,
      storeNotice: 'Dashain hours: 9am–6pm',
      officePhone: '',
    });

    const rows = await prisma.setting.findMany({ orderBy: { key: 'asc' } });
    expect(rows.map((r) => ({ key: r.key, value: r.value }))).toEqual([
      { key: 'store_notice', value: 'Dashain hours: 9am–6pm' },
    ]);
  });

  it('updates multiple keys in one transaction and returns recomputed numbers', async () => {
    const updated = await svc.settings.update({
      deliveryCharge: 150,
      freeDeliveryAbove: 8000,
      minOrderValue: 2000,
    });
    expect(updated).toEqual({
      deliveryCharge: 150,
      freeDeliveryAbove: 8000,
      minOrderValue: 2000,
      storeNotice: 'Dashain hours: 9am–6pm',
      officePhone: '',
    });
    expect(await prisma.setting.count()).toBe(4);

    // partial update keeps the rest
    const partial = await svc.settings.update({ minOrderValue: 500 });
    expect(partial).toMatchObject({ deliveryCharge: 150, freeDeliveryAbove: 8000, minOrderValue: 500 });
  });

  it('accepts zero and empty-string overrides', async () => {
    const zeroed = await svc.settings.update({ deliveryCharge: 0, freeDeliveryAbove: 0, storeNotice: '   ' });
    expect(zeroed).toEqual({
      deliveryCharge: 0,
      freeDeliveryAbove: 0,
      minOrderValue: 500,
      storeNotice: '',
      officePhone: '',
    });
    const stored = await prisma.setting.findUniqueOrThrow({ where: { key: 'store_notice' } });
    expect(stored.value).toBe('');
  });

  it('falls back to defaults when a stored numeric value is corrupt', async () => {
    await prisma.setting.upsert({
      where: { key: 'delivery_charge' },
      create: { key: 'delivery_charge', value: 'not-a-number' },
      update: { value: 'not-a-number' },
    });
    const numbers = await svc.settings.getNumbers();
    expect(numbers.deliveryCharge).toBe(100);
    expect((await svc.settings.getRaw()).delivery_charge).toBe('not-a-number');
  });

  it('stores and trims the office phone used by the call actions', async () => {
    const updated = await svc.settings.update({ officePhone: '  +977 9800 000 000  ' });
    expect(updated.officePhone).toBe('+977 9800 000 000');
    expect((await prisma.setting.findUniqueOrThrow({ where: { key: 'office_phone' } })).value).toBe(
      '+977 9800 000 000',
    );

    const cleared = await svc.settings.update({ officePhone: '   ' });
    expect(cleared.officePhone).toBe('');
  });

  it('rejects an empty update without touching stored rows', async () => {
    const before = await prisma.setting.findMany({ orderBy: { key: 'asc' } });
    await expect(svc.settings.update({})).rejects.toThrow(NotFoundException);
    await expect(svc.settings.update({})).rejects.toThrow('Nothing to update');
    const after = await prisma.setting.findMany({ orderBy: { key: 'asc' } });
    expect(after).toEqual(before);
  });
});
