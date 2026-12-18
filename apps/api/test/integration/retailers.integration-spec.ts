import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../src/prisma/prisma.service';
import { buildServices, connectCleanDb, seedRetailer } from '../helpers/fixtures';

describe('RetailersService against PostgreSQL (integration)', () => {
  let prisma: PrismaService;
  let svc: ReturnType<typeof buildServices>;
  let seq = 30;

  const phone = () => `98510000${String(++seq).padStart(2, '0')}`;

  beforeAll(async () => {
    prisma = await connectCleanDb();
    svc = buildServices(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('create', () => {
    it('creates an APPROVED retailer + linked login, trimming fields', async () => {
      const created = await svc.retailers.create({
        phone: '9851000001',
        name: '  Hari Prasad  ',
        shopName: '  Hari Kirana  ',
        address: '  Main Road  ',
        area: '  Bagbazar  ',
        panVat: '  123456789  ',
        creditLimit: 7500.5,
      });
      expect(created).toMatchObject({
        name: 'Hari Prasad',
        phone: '9851000001',
        shopName: 'Hari Kirana',
        ownerName: 'Hari Prasad',
        address: 'Main Road',
        area: 'Bagbazar',
        panVat: '123456789',
        status: 'APPROVED',
        creditLimit: 7500.5,
        outstanding: 0,
        availableCredit: 7500.5,
        ordersCount: 0,
      });
      expect(created.userId).toBeTruthy();

      const user = await prisma.user.findUniqueOrThrow({ where: { id: created.userId } });
      expect(user).toMatchObject({ name: 'Hari Prasad', phone: '9851000001', role: 'RETAILER', isActive: true });
    });

    it('defaults creditLimit to 0 and optional fields to null', async () => {
      const created = await svc.retailers.create({
        phone: phone(),
        name: 'Sita',
        shopName: 'Sita Store',
        address: '   ',
        area: '',
        panVat: '  ',
      });
      expect(created).toMatchObject({ creditLimit: 0, availableCredit: 0, address: null, area: null, panVat: null });
    });

    it('rejects a phone number already used by another user', async () => {
      await expect(
        svc.retailers.create({ phone: '9851000001', name: 'Copycat', shopName: 'Copy Store' }),
      ).rejects.toThrow(ConflictException);
      await expect(
        svc.retailers.create({ phone: '9851000001', name: 'Copycat', shopName: 'Copy Store' }),
      ).rejects.toThrow('A user with this phone number already exists');
    });
  });

  describe('list, filters and counts', () => {
    beforeAll(async () => {
      await prisma.retailer.deleteMany({});
      await prisma.user.deleteMany({ where: { role: 'RETAILER' } });
      await seedRetailer(prisma, { phone: '9861000001', shopName: 'Alpha Store', name: 'Amit', status: 'PENDING' });
      const beta = await seedRetailer(prisma, { phone: '9861000002', shopName: 'Beta Traders', name: 'Bina', status: 'APPROVED' });
      await seedRetailer(prisma, { phone: '9861000003', shopName: 'Gamma Shop', name: 'Gita', status: 'SUSPENDED' });
      await seedRetailer(prisma, { phone: '9861000004', shopName: 'Delta Bhandar', name: 'Dipak', status: 'APPROVED' });
      await prisma.retailer.update({
        where: { id: beta.retailer.id },
        data: { area: 'Pokhara Lakeside', panVat: 'PAN-ALPHA-9' },
      });
    });

    it('returns all retailers with status counts', async () => {
      const res = await svc.retailers.list({});
      expect(res.total).toBe(4);
      expect(res.items).toHaveLength(4);
      expect(res.counts).toEqual({ ALL: 4, PENDING: 1, APPROVED: 2, SUSPENDED: 1 });
      expect(res.items[0]).not.toHaveProperty('passwordHash');
      expect(res.items.map((r: any) => r.shopName)).toEqual(
        expect.arrayContaining(['Alpha Store', 'Beta Traders', 'Gamma Shop', 'Delta Bhandar']),
      );
    });

    it('filters by status and ignores unknown status values', async () => {
      const approved = await svc.retailers.list({ status: 'APPROVED' });
      expect(approved.total).toBe(2);
      expect(approved.items.map((r: any) => r.shopName).sort()).toEqual(['Beta Traders', 'Delta Bhandar']);
      expect(approved.counts.ALL).toBe(4);

      const bogus = await svc.retailers.list({ status: 'DELETED' });
      expect(bogus.total).toBe(4);
    });

    it('searches shop, owner, area, PAN and phone case-insensitively', async () => {
      expect((await svc.retailers.list({ search: ' beta ' })).items.map((r: any) => r.shopName)).toEqual(['Beta Traders']);
      expect((await svc.retailers.list({ search: 'amit' })).items.map((r: any) => r.shopName)).toEqual(['Alpha Store']);
      expect((await svc.retailers.list({ search: 'lakeside' })).items.map((r: any) => r.shopName)).toEqual(['Beta Traders']);
      expect((await svc.retailers.list({ search: 'pan-alpha' })).items.map((r: any) => r.shopName)).toEqual(['Beta Traders']);
      expect((await svc.retailers.list({ search: '0003' })).items.map((r: any) => r.shopName)).toEqual(['Gamma Shop']);
      // search combines with status
      expect((await svc.retailers.list({ search: 'a', status: 'PENDING' })).items.map((r: any) => r.shopName)).toEqual([
        'Alpha Store',
      ]);
    });

    it('paginates with clamped take/skip', async () => {
      const page1 = await svc.retailers.list({ take: '2', skip: '0' });
      const page2 = await svc.retailers.list({ take: '2', skip: '2' });
      expect(page1.items).toHaveLength(2);
      expect(page2.items).toHaveLength(2);
      const ids = new Set([...page1.items, ...page2.items].map((r: any) => r.id));
      expect(ids.size).toBe(4);
      expect(page1.total).toBe(4);

      const clamped = await svc.retailers.list({ take: '999', skip: 'abc' });
      expect(clamped.items.length).toBeLessThanOrEqual(100);
      expect(clamped.total).toBe(4);
    });
  });

  describe('detail, update, approve and suspend', () => {
    it('computes order stats in detail and throws for unknown retailers', async () => {
      const seeded = await seedRetailer(prisma, { phone: '9871000001', shopName: 'Stats Store', creditLimit: 4000 });
      const rid = seeded.retailer.id;
      const base = { retailerId: rid, deliveryCharge: 0, subtotal: 100, total: 100 };
      await prisma.order.createMany({
        data: [
          { ...base, orderNo: 'R-1', total: 1000, paymentMethod: 'COD', status: 'PLACED' },
          { ...base, orderNo: 'R-2', total: 500, paymentMethod: 'COD', status: 'ON_HOLD' },
          { ...base, orderNo: 'R-3', total: 2000, paymentMethod: 'CREDIT', status: 'APPROVED' },
          { ...base, orderNo: 'R-4', total: 3000, paymentMethod: 'CREDIT', status: 'DISPATCHED' },
          { ...base, orderNo: 'R-5', total: 4000, paymentMethod: 'COD', status: 'DELIVERED', deliveredAt: new Date() },
          { ...base, orderNo: 'R-6', total: 9999, paymentMethod: 'COD', status: 'CANCELLED' },
        ],
      });

      const detail = await svc.retailers.detail(rid);
      expect(detail).toMatchObject({ id: rid, shopName: 'Stats Store', creditLimit: 4000 });
      expect((detail as any).stats).toMatchObject({
        totalOrders: 6,
        deliveredOrders: 1,
        openOrders: 2,
        totalSales: 9000,
      });
      expect(new Date((detail as any).stats.lastOrderAt).getTime()).toBeGreaterThan(0);

      await expect(svc.retailers.detail('00000000-0000-4000-8000-000000000000')).rejects.toThrow(
        'Retailer not found',
      );
    });

    it('updates profile fields and syncs ownerName to the linked user name', async () => {
      const seeded = await seedRetailer(prisma, { phone: '9871000002', shopName: 'Before', name: 'Old Owner' });
      const updated = await svc.retailers.update(seeded.retailer.id, {
        shopName: '  After Shop  ',
        ownerName: '  New Owner  ',
        address: '  New Road  ',
        area: '  Lalitpur  ',
        panVat: '  PAN-77  ',
        creditLimit: 12000.25,
        status: 'SUSPENDED',
      });
      expect(updated).toMatchObject({
        shopName: 'After Shop',
        ownerName: 'New Owner',
        address: 'New Road',
        area: 'Lalitpur',
        panVat: 'PAN-77',
        creditLimit: 12000.25,
        status: 'SUSPENDED',
      });
      const user = await prisma.user.findUniqueOrThrow({ where: { id: seeded.user.id } });
      expect(user.name).toBe('New Owner');

      // blank optional fields become null; unchanged owner name is kept when omitted
      const cleared = await svc.retailers.update(seeded.retailer.id, { address: '   ', panVat: '' });
      expect(cleared).toMatchObject({ ownerName: 'New Owner', address: null, panVat: null, shopName: 'After Shop' });
      expect((await prisma.user.findUniqueOrThrow({ where: { id: seeded.user.id } })).name).toBe('New Owner');

      await expect(
        svc.retailers.update('00000000-0000-4000-8000-000000000000', { shopName: 'Ghost' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('approves a pending retailer and sets its credit limit', async () => {
      const seeded = await seedRetailer(prisma, { phone: '9871000003', status: 'PENDING' });
      const approved = await svc.retailers.approve(seeded.retailer.id, { creditLimit: 25000 });
      expect(approved).toMatchObject({ id: seeded.retailer.id, status: 'APPROVED', creditLimit: 25000 });

      // without a limit keeps the stored one
      const another = await seedRetailer(prisma, { phone: '9871000004', status: 'PENDING', creditLimit: 1234 });
      const kept = await svc.retailers.approve(another.retailer.id, {});
      expect(kept).toMatchObject({ status: 'APPROVED', creditLimit: 1234 });

      await expect(svc.retailers.approve(seeded.retailer.id, {})).rejects.toThrow(BadRequestException);
      await expect(svc.retailers.approve(seeded.retailer.id, {})).rejects.toThrow('This retailer is already approved');
      await expect(
        svc.retailers.approve('00000000-0000-4000-8000-000000000000', {}),
      ).rejects.toThrow('Retailer not found');
    });

    it('suspends only approved retailers', async () => {
      const approved = await seedRetailer(prisma, { phone: '9871000005', status: 'APPROVED' });
      const suspended = await svc.retailers.suspend(approved.retailer.id);
      expect(suspended).toMatchObject({ id: approved.retailer.id, status: 'SUSPENDED' });

      await expect(svc.retailers.suspend(approved.retailer.id)).rejects.toThrow(
        'Only an approved retailer can be suspended',
      );
      const pending = await seedRetailer(prisma, { phone: '9871000006', status: 'PENDING' });
      await expect(svc.retailers.suspend(pending.retailer.id)).rejects.toThrow(BadRequestException);
      await expect(svc.retailers.suspend('00000000-0000-4000-8000-000000000000')).rejects.toThrow(
        'Retailer not found',
      );
    });
  });

  describe('retailer self-service', () => {
    it('reads own profile with stats and updates only shop, address and area', async () => {
      const seeded = await seedRetailer(prisma, {
        phone: '9881000001',
        shopName: 'Self Store',
        name: 'Self Owner',
        status: 'APPROVED',
        creditLimit: 9000,
        outstanding: 450,
      });

      const profile = await svc.retailers.myProfile(seeded.retailer.id);
      expect(profile).toMatchObject({
        id: seeded.retailer.id,
        shopName: 'Self Store',
        creditLimit: 9000,
        outstanding: 450,
        availableCredit: 8550,
      });
      expect((profile as any).stats).toMatchObject({ totalOrders: 0, totalSales: 0, openOrders: 0 });

      const updated = await svc.retailers.updateMyProfile(seeded.retailer.id, {
        shopName: '  Self Store Renamed ',
        address: '  Lakeside Road ',
        area: '  Pokhara ',
      });
      expect(updated).toMatchObject({
        shopName: 'Self Store Renamed',
        ownerName: 'Self Owner',
        address: 'Lakeside Road',
        area: 'Pokhara',
        creditLimit: 9000,
        outstanding: 450,
        status: 'APPROVED',
      });

      const cleared = await svc.retailers.updateMyProfile(seeded.retailer.id, { address: '  ', area: '' });
      expect(cleared).toMatchObject({ address: null, area: null, shopName: 'Self Store Renamed' });

      await expect(
        svc.retailers.updateMyProfile('00000000-0000-4000-8000-000000000000', { shopName: 'Ghost' }),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
