import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../src/prisma/prisma.service';
import { buildServices, connectCleanDb, seedRetailer } from '../helpers/fixtures';

describe('KhataService against PostgreSQL (integration)', () => {
  let prisma: PrismaService;
  let svc: ReturnType<typeof buildServices>;
  let retailerId: string;
  let userId: string;

  beforeAll(async () => {
    prisma = await connectCleanDb();
    svc = buildServices(prisma);
    const seeded = await seedRetailer(prisma, { phone: '9822222222', creditLimit: 5000 });
    retailerId = seeded.retailer.id;
    userId = seeded.user.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('starts with a clean statement and zero pending credit', async () => {
    const stmt = await svc.khata.getStatement(retailerId);
    expect(stmt).toMatchObject({ balance: 0, creditLimit: 5000, pendingCredit: 0, availableCredit: 5000, total: 0 });
    expect(stmt.entries).toEqual([]);
  });

  it('posts debits through the transaction client and keeps balanceAfter chained', async () => {
    await prisma.$transaction(async (tx) => {
      await svc.khata.postDebit(tx, retailerId, 1200.5, 'ORDER', 'order-1', 'Sale 1', userId);
      await svc.khata.postDebit(tx, retailerId, 800.25, 'ORDER', 'order-2', 'Sale 2', userId);
    });
    const stmt = await svc.khata.getStatement(retailerId);
    expect(stmt.balance).toBe(2000.75);
    expect(stmt.total).toBe(2);
    // newest first
    expect(stmt.entries.map((e: any) => [e.amount, e.balanceAfter, e.refId])).toEqual([
      [800.25, 2000.75, 'order-2'],
      [1200.5, 1200.5, 'order-1'],
    ]);
    expect(stmt.entries[0]).toMatchObject({
      type: 'CREDIT',
      direction: 'DEBIT',
      refType: 'ORDER',
      note: 'Sale 2',
    });
  });

  it('rolls the debit back when the surrounding transaction aborts', async () => {
    await expect(
      prisma.$transaction(async (tx) => {
        await svc.khata.postDebit(tx, retailerId, 999, 'ORDER', 'order-x', 'Will roll back', userId);
        throw new Error('abort me');
      }),
    ).rejects.toThrow('abort me');

    const retailer = await prisma.retailer.findUniqueOrThrow({ where: { id: retailerId } });
    expect(Number(retailer.outstanding)).toBe(2000.75);
    expect(await prisma.ledgerEntry.count({ where: { refId: 'order-x' } })).toBe(0);
  });

  it('records a payment with a default PAYMENT reference and lets the balance go negative on overpayment', async () => {
    const result = await svc.khata.recordPayment(
      retailerId,
      { amount: 1500.5, method: 'CASH', note: '  Partial payment  ', receivedAt: '2026-12-10T09:00:00.000Z' },
      userId,
    );
    expect(result.outstanding).toBe(500.25);
    expect(result.payment).toMatchObject({ amount: 1500.5, method: 'CASH', note: 'Partial payment' });
    expect(new Date(result.payment.receivedAt as unknown as Date).toISOString()).toBe('2026-12-10T09:00:00.000Z');
    expect(result.entry).toMatchObject({
      type: 'PAYMENT',
      direction: 'CREDIT',
      amount: 1500.5,
      balanceAfter: 500.25,
      refType: 'PAYMENT',
      refId: result.payment.id,
      note: 'Partial payment',
    });
    expect(result.entry.createdAt).toBeTruthy();

    const over = await svc.khata.recordPayment(retailerId, { amount: 800, method: 'BANK', reference: '  ' });
    expect(over.outstanding).toBe(-299.75);
    expect(over.entry.balanceAfter).toBe(-299.75);
    expect(over.payment.reference).toBeNull();
    expect(over.entry.refType).toBe('PAYMENT');
    // no actor supplied
    const storedEntry = await prisma.ledgerEntry.findUniqueOrThrow({ where: { id: over.entry.id } });
    expect(storedEntry.createdById).toBeNull();
  });

  it('rejects payments for unknown retailers', async () => {
    await expect(
      svc.khata.recordPayment('00000000-0000-4000-8000-000000000000', { amount: 100, method: 'CASH' }),
    ).rejects.toThrow(NotFoundException);
    await expect(svc.khata.getStatement('00000000-0000-4000-8000-000000000000')).rejects.toThrow('Retailer not found');
    await expect(svc.khata.listPayments('00000000-0000-4000-8000-000000000000')).rejects.toThrow(NotFoundException);
  });

  it('keeps the ledger consistent under concurrent payments (row lock)', async () => {
    const before = (await prisma.retailer.findUniqueOrThrow({ where: { id: retailerId } })).outstanding;
    await Promise.all([
      svc.khata.recordPayment(retailerId, { amount: 100, method: 'CASH' }),
      svc.khata.recordPayment(retailerId, { amount: 200, method: 'ESEWA' }),
      svc.khata.recordPayment(retailerId, { amount: 50.5, method: 'KHALTI' }),
    ]);
    const after = (await prisma.retailer.findUniqueOrThrow({ where: { id: retailerId } })).outstanding;
    expect(Number(after)).toBeCloseTo(Number(before) - 350.5, 2);

    // the lowest balanceAfter equals the final outstanding after all three commits
    const lowest = await prisma.ledgerEntry.findFirstOrThrow({
      where: { retailerId },
      orderBy: { balanceAfter: 'asc' },
    });
    expect(Number(lowest.balanceAfter)).toBeCloseTo(Number(after), 2);
  });

  it('paginates statement entries and payments newest first', async () => {
    const all = await svc.khata.getStatement(retailerId);
    // 2 debits + 1 payment + 1 overpayment + 3 concurrent payments
    expect(all.total).toBe(7);
    expect(all.entries).toHaveLength(7);

    const page1 = await svc.khata.getStatement(retailerId, '2', '0');
    const page2 = await svc.khata.getStatement(retailerId, '2', '2');
    expect(page1.entries).toHaveLength(2);
    expect(page2.entries).toHaveLength(2);
    expect(page1.entries[0].id).not.toBe(page2.entries[0].id);
    expect(page1.total).toBe(7);

    const clamped = await svc.khata.getStatement(retailerId, '999');
    expect(clamped.entries).toHaveLength(7);

    const fallback = await svc.khata.getStatement(retailerId, 'abc', 'xyz');
    expect(fallback.entries).toHaveLength(7);

    const payments = await svc.khata.listPayments(retailerId, '2', '1');
    expect(payments.total).toBe(5);
    expect(payments.items).toHaveLength(2);
    const allPayments = await svc.khata.listPayments(retailerId);
    expect(allPayments.items).toHaveLength(5);
    expect(allPayments.items[0].receivedAt! >= allPayments.items[4].receivedAt!).toBe(true);
  });

  it('holds credit for open CREDIT orders in pendingCredit but not in balance', async () => {
    const orderTotal = 3200;
    await prisma.order.createMany({
      data: [
        {
          orderNo: 'DS-TEST-OPEN-1',
          retailerId,
          paymentMethod: 'CREDIT',
          status: 'PLACED',
          subtotal: 3200,
          deliveryCharge: 0,
          total: orderTotal,
        },
        {
          orderNo: 'DS-TEST-OPEN-2',
          retailerId,
          paymentMethod: 'CREDIT',
          status: 'CANCELLED',
          subtotal: 9999,
          deliveryCharge: 0,
          total: 9999,
        },
        {
          orderNo: 'DS-TEST-OPEN-3',
          retailerId,
          paymentMethod: 'COD',
          status: 'PLACED',
          subtotal: 1500,
          deliveryCharge: 0,
          total: 1500,
        },
      ],
    });

    const stmt = await svc.khata.getStatement(retailerId);
    const outstanding = Number((await prisma.retailer.findUniqueOrThrow({ where: { id: retailerId } })).outstanding);
    expect(stmt.balance).toBeCloseTo(outstanding, 2);
    expect(stmt.pendingCredit).toBe(3200);
    expect(stmt.availableCredit).toBeCloseTo(5000 - outstanding - 3200, 2);

    // Pending credit does not alter the stored ledger or balance.
    expect(stmt.total).toBe(7);
  });
});
