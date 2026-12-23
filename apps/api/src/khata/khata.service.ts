import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, PaymentMethod } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { num, round2, serializeLedgerEntry, serializePayment, toInt } from '../common/serialize';

export interface PaymentInput {
  amount: number;
  method: PaymentMethod;
  reference?: string;
  note?: string;
  receivedAt?: string;
  actorId?: string | null;
  /** Optional override so callers (e.g. COD collection) can point the ledger line at the order. */
  refType?: string;
  refId?: string;
  ledgerNote?: string;
}

@Injectable()
export class KhataService {
  constructor(private readonly prisma: PrismaService) {}

  /** Locks the retailer row for the rest of the transaction and returns fresh money fields. */
  async lockRetailer(tx: Prisma.TransactionClient, retailerId: string) {
    const rows = await tx.$queryRaw<
      { id: string; outstanding: Prisma.Decimal; creditLimit: Prisma.Decimal; status: string }[]
    >`SELECT "id", "outstanding", "creditLimit", "status" FROM "Retailer" WHERE "id" = ${retailerId} FOR UPDATE`;
    const row = rows[0];
    if (!row) throw new NotFoundException('Retailer not found');
    return { id: row.id, outstanding: num(row.outstanding), creditLimit: num(row.creditLimit), status: row.status };
  }

  /**
   * Adds a debit line (the shop owes more). Used for credit sales on dispatch
   * and for COD sales at delivery.
   */
  async postDebit(
    tx: Prisma.TransactionClient,
    retailerId: string,
    amount: number,
    refType: string,
    refId: string,
    note: string,
    actorId?: string | null,
  ) {
    const retailer = await this.lockRetailer(tx, retailerId);
    const balanceAfter = round2(retailer.outstanding + amount);
    const entry = await tx.ledgerEntry.create({
      data: {
        retailerId,
        type: 'CREDIT',
        direction: 'DEBIT',
        amount,
        balanceAfter,
        refType,
        refId,
        note,
        createdById: actorId ?? null,
      },
    });
    await tx.retailer.update({ where: { id: retailerId }, data: { outstanding: balanceAfter } });
    return entry;
  }

  /** Creates a Payment and its matching PAYMENT / CREDIT ledger line inside a transaction. */
  async recordPaymentInTx(tx: Prisma.TransactionClient, retailerId: string, input: PaymentInput) {
    const retailer = await this.lockRetailer(tx, retailerId);
    const amount = round2(input.amount);
    const payment = await tx.payment.create({
      data: {
        retailerId,
        amount,
        method: input.method,
        reference: input.reference?.trim() || null,
        note: input.note?.trim() || null,
        receivedAt: input.receivedAt ? new Date(input.receivedAt) : new Date(),
        createdById: input.actorId ?? null,
      },
    });
    const balanceAfter = round2(retailer.outstanding - amount);
    const entry = await tx.ledgerEntry.create({
      data: {
        retailerId,
        type: 'PAYMENT',
        direction: 'CREDIT',
        amount,
        balanceAfter,
        refType: input.refType ?? 'PAYMENT',
        refId: input.refId ?? payment.id,
        note: input.ledgerNote ?? input.note?.trim() ?? `Payment received (${input.method})`,
        createdById: input.actorId ?? null,
      },
    });
    await tx.retailer.update({ where: { id: retailerId }, data: { outstanding: balanceAfter } });
    return { payment, entry, balanceAfter };
  }

  async recordPayment(retailerId: string, dto: PaymentInput, actorId?: string) {
    return this.prisma.$transaction(async (tx) => {
      const exists = await tx.retailer.findUnique({ where: { id: retailerId } });
      if (!exists) throw new NotFoundException('Retailer not found');
      const { payment, entry, balanceAfter } = await this.recordPaymentInTx(tx, retailerId, { ...dto, actorId });
      const amountText = `NPR ${round2(dto.amount).toFixed(2)} received via ${dto.method}.`;
      const body =
        balanceAfter < 0
          ? `${amountText} Advance balance NPR ${Math.abs(balanceAfter).toFixed(2)}.`
          : `${amountText} Balance NPR ${balanceAfter.toFixed(2)}.`;
      await tx.notification.create({
        data: { retailerId, type: 'PAYMENT', title: 'Payment received', body },
      });
      return {
        payment: serializePayment(payment),
        entry: serializeLedgerEntry(entry),
        outstanding: balanceAfter,
      };
    });
  }

  async getStatement(retailerId: string, takeRaw?: string, skipRaw?: string) {
    const retailer = await this.prisma.retailer.findUnique({ where: { id: retailerId } });
    if (!retailer) throw new NotFoundException('Retailer not found');
    const take = toInt(takeRaw, 20, 100) || 20;
    const skip = toInt(skipRaw, 0, 1_000_000);
    const [entries, total, openCredit] = await this.prisma.$transaction([
      this.prisma.ledgerEntry.findMany({
        where: { retailerId },
        orderBy: { createdAt: 'desc' },
        take,
        skip,
      }),
      this.prisma.ledgerEntry.count({ where: { retailerId } }),
      // Credit orders not yet dispatched have not hit the khata but still hold credit.
      this.prisma.order.aggregate({
        where: {
          retailerId,
          paymentMethod: 'CREDIT',
          status: { in: ['PLACED', 'ON_HOLD', 'APPROVED'] },
        },
        _sum: { total: true },
      }),
    ]);
    const creditLimit = num(retailer.creditLimit);
    const balance = num(retailer.outstanding);
    const pendingCredit = round2(num(openCredit._sum.total));
    return {
      balance,
      creditLimit,
      pendingCredit,
      availableCredit: round2(creditLimit - balance - pendingCredit),
      entries: entries.map(serializeLedgerEntry),
      total,
    };
  }

  async listPayments(retailerId: string, takeRaw?: string, skipRaw?: string) {
    const retailer = await this.prisma.retailer.findUnique({ where: { id: retailerId } });
    if (!retailer) throw new NotFoundException('Retailer not found');
    const take = toInt(takeRaw, 20, 100) || 20;
    const skip = toInt(skipRaw, 0, 1_000_000);
    const [payments, total] = await this.prisma.$transaction([
      this.prisma.payment.findMany({ where: { retailerId }, orderBy: { createdAt: 'desc' }, take, skip }),
      this.prisma.payment.count({ where: { retailerId } }),
    ]);
    return { items: payments.map(serializePayment), total };
  }
}
