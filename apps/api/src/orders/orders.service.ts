import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { OrderStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { KhataService } from '../khata/khata.service';
import { SettingsService } from '../settings/settings.service';
import { AuthUser } from '../common/decorators';
import { num, round2, serializeOrderDetail, serializeOrderSummary, toInt } from '../common/serialize';
import { npr } from '../common/util';
import { CreateOrderDto, RecordCodPaymentDto, UpdateOrderStatusDto } from './orders.dto';

export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PLACED: ['APPROVED', 'ON_HOLD', 'CANCELLED'],
  ON_HOLD: ['APPROVED', 'CANCELLED'],
  APPROVED: ['DISPATCHED', 'CANCELLED'],
  DISPATCHED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

const STATUS_LABEL: Record<OrderStatus, string> = {
  PLACED: 'Placed',
  APPROVED: 'Approved',
  ON_HOLD: 'On hold',
  DISPATCHED: 'Dispatched',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};

const ALL_STATUSES: OrderStatus[] = ['PLACED', 'APPROVED', 'ON_HOLD', 'DISPATCHED', 'DELIVERED', 'CANCELLED'];

const emptyCounts = (): Record<string, number> => {
  const c: Record<string, number> = { ALL: 0 };
  for (const s of ALL_STATUSES) c[s] = 0;
  return c;
};

@Injectable()
export class OrdersService {
  private readonly summaryInclude: Prisma.OrderInclude = {
    items: true,
    retailer: { include: { user: true } },
  };

  private readonly detailInclude: Prisma.OrderInclude = {
    items: true,
    events: { orderBy: { createdAt: 'asc' } },
    retailer: { include: { user: true } },
  };

  constructor(
    private readonly prisma: PrismaService,
    private readonly khata: KhataService,
    private readonly settings: SettingsService,
  ) {}

  // ------------------------------------------------------------- place order

  async create(retailerId: string, actorUserId: string, dto: CreateOrderDto) {
    const cfg = await this.settings.getNumbers();

    return this.prisma.$transaction(async (tx) => {
      const retailer = await tx.retailer.findUnique({
        where: { id: retailerId },
        include: { user: true },
      });
      if (!retailer) throw new NotFoundException('Retailer account not found');
      if (retailer.status !== 'APPROVED' || !retailer.user.isActive) {
        throw new ForbiddenException('Your account is not active. Please contact the office.');
      }

      // Merge duplicate lines for the same product.
      const wanted = new Map<string, number>();
      for (const item of dto.items) {
        wanted.set(item.productId, (wanted.get(item.productId) ?? 0) + item.qty);
      }
      const ids = [...wanted.keys()];
      const products = await tx.product.findMany({ where: { id: { in: ids } } });
      const productById = new Map(products.map((p) => [p.id, p]));

      const lines: {
        productId: string;
        productName: string;
        unit: string;
        qty: number;
        unitPrice: Prisma.Decimal;
        lineTotal: number;
      }[] = [];
      let subtotal = 0;

      for (const [productId, qty] of wanted) {
        const product = productById.get(productId);
        if (!product || !product.isActive) {
          throw new BadRequestException('One or more items in your cart are no longer available. Please refresh your cart.');
        }
        if (!Number.isInteger(qty) || qty < product.moq) {
          throw new BadRequestException(
            `${product.name}: minimum order quantity is ${product.moq} ${product.unit}.`,
          );
        }
        if (product.stockQty <= 0) {
          throw new BadRequestException(`${product.name} is out of stock. Remove it from your cart to continue.`);
        }
        if (qty > product.stockQty) {
          throw new BadRequestException(
            `${product.name}: only ${product.stockQty} ${product.unit} available (you asked for ${qty}).`,
          );
        }
        const lineTotal = round2(num(product.price) * qty);
        subtotal = round2(subtotal + lineTotal);
        lines.push({
          productId: product.id,
          productName: product.name,
          unit: product.unit,
          qty,
          unitPrice: product.price,
          lineTotal,
        });
      }

      if (subtotal < cfg.minOrderValue) {
        throw new BadRequestException(
          `Minimum order value is ${npr(cfg.minOrderValue)}. Add ${npr(round2(cfg.minOrderValue - subtotal))} more to place the order.`,
        );
      }

      const deliveryCharge = subtotal >= cfg.freeDeliveryAbove ? 0 : cfg.deliveryCharge;
      const total = round2(subtotal + deliveryCharge);

      if (dto.paymentMethod === 'CREDIT') {
        const locked = await this.khata.lockRetailer(tx, retailerId);
        // Credit orders are only debited to the khata at dispatch, so open credit
        // orders (not yet dispatched) also count against the limit at placement.
        const openCredit = await tx.order.aggregate({
          where: {
            retailerId,
            paymentMethod: 'CREDIT',
            status: { in: ['PLACED', 'ON_HOLD', 'APPROVED'] },
          },
          _sum: { total: true },
        });
        const available = round2(locked.creditLimit - locked.outstanding - num(openCredit._sum.total));
        if (total > available) {
          throw new BadRequestException(
            available <= 0
              ? `Your credit limit (${npr(locked.creditLimit)}) is fully used. Choose Cash on Delivery or pay your khata first.`
              : `Credit limit exceeded. You can order up to ${npr(available)} on credit, but this order is ${npr(total)}. Choose Cash on Delivery or pay your khata first.`,
          );
        }
      }

      const orderNo = await this.nextOrderNo(tx);
      const order = await tx.order.create({
        data: {
          orderNo,
          retailerId,
          paymentMethod: dto.paymentMethod,
          subtotal,
          deliveryCharge,
          total,
          notes: dto.notes?.trim() || null,
          deliveryDate: dto.deliveryDate ? new Date(dto.deliveryDate) : null,
          items: { create: lines },
          events: {
            create: {
              toStatus: 'PLACED',
              actorId: actorUserId,
              actorRole: 'RETAILER',
              note: 'Order placed',
            },
          },
        },
        include: this.detailInclude,
      });
      return serializeOrderDetail(order);
    });
  }

  private async nextOrderNo(tx: Prisma.TransactionClient): Promise<string> {
    const year = new Date().getFullYear();
    const key = `order-${year}`;
    const counter = await tx.counter.upsert({
      where: { key },
      create: { key, value: 1 },
      update: { value: { increment: 1 } },
    });
    return `DS-${year}-${String(counter.value).padStart(6, '0')}`;
  }

  // ------------------------------------------------------------------ reads

  async listForRetailer(
    retailerId: string,
    query: { status?: string; search?: string; take?: string; skip?: string },
  ) {
    const take = toInt(query.take, 20, 100) || 20;
    const skip = toInt(query.skip, 0, 1_000_000);
    const status = ALL_STATUSES.includes(query.status as OrderStatus)
      ? (query.status as OrderStatus)
      : undefined;
    const baseWhere: Prisma.OrderWhereInput = { retailerId };
    if (query.search && query.search.trim()) {
      baseWhere.orderNo = { contains: query.search.trim(), mode: 'insensitive' };
    }
    const where: Prisma.OrderWhereInput = { ...baseWhere, ...(status ? { status } : {}) };

    const [orders, total, grouped] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        include: this.summaryInclude,
        orderBy: { createdAt: 'desc' },
        take,
        skip,
      }),
      this.prisma.order.count({ where }),
      this.prisma.order.groupBy({
        by: ['status'],
        where: baseWhere,
        orderBy: { status: 'asc' },
        _count: { _all: true },
      }),
    ]);

    const counts = emptyCounts();
    for (const g of grouped) {
      const count = Number((g._count as { _all?: number } | undefined)?._all ?? 0);
      counts[g.status] = count;
      counts.ALL += count;
    }
    return { items: orders.map(serializeOrderSummary), total, counts };
  }

  async getForRetailer(retailerId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, retailerId },
      include: this.detailInclude,
    });
    if (!order) throw new NotFoundException('Order not found');
    return serializeOrderDetail(order);
  }

  async listAdmin(query: {
    status?: string;
    retailerId?: string;
    search?: string;
    take?: string;
    skip?: string;
  }) {
    const take = toInt(query.take, 20, 100) || 20;
    const skip = toInt(query.skip, 0, 1_000_000);

    const baseWhere: Prisma.OrderWhereInput = {};
    if (query.retailerId) baseWhere.retailerId = query.retailerId;
    if (query.search && query.search.trim()) {
      const term = query.search.trim();
      baseWhere.OR = [
        { orderNo: { contains: term, mode: 'insensitive' } },
        { retailer: { shopName: { contains: term, mode: 'insensitive' } } },
        { retailer: { ownerName: { contains: term, mode: 'insensitive' } } },
        { retailer: { user: { phone: { contains: term } } } },
      ];
    }
    const status = ALL_STATUSES.includes(query.status as OrderStatus)
      ? (query.status as OrderStatus)
      : undefined;
    const where: Prisma.OrderWhereInput = { ...baseWhere, ...(status ? { status } : {}) };

    const [orders, total, grouped] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        include: this.summaryInclude,
        orderBy: { createdAt: 'desc' },
        take,
        skip,
      }),
      this.prisma.order.count({ where }),
      this.prisma.order.groupBy({
        by: ['status'],
        where: baseWhere,
        orderBy: { status: 'asc' },
        _count: { _all: true },
      }),
    ]);

    const counts = emptyCounts();
    for (const g of grouped) {
      const count = Number((g._count as { _all?: number } | undefined)?._all ?? 0);
      counts[g.status] = count;
      counts.ALL += count;
    }
    return { items: orders.map(serializeOrderSummary), total, counts };
  }

  async getAdmin(orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: this.detailInclude,
    });
    if (!order) throw new NotFoundException('Order not found');
    return serializeOrderDetail(order);
  }

  // --------------------------------------------------------------- lifecycle

  async changeStatus(orderId: string, dto: UpdateOrderStatusDto, actor: AuthUser) {
    const note = dto.note?.trim() || undefined;

    return this.prisma.$transaction(async (tx) => {
      const lock = await tx.$queryRaw<{ status: OrderStatus }[]>`
        SELECT "status" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
      if (!lock[0]) throw new NotFoundException('Order not found');

      const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
      if (!order) throw new NotFoundException('Order not found');

      const from = order.status;
      const to = dto.status;
      if (from === to) throw new BadRequestException(`This order is already ${STATUS_LABEL[to].toLowerCase()}.`);
      if (!ORDER_TRANSITIONS[from].includes(to)) {
        throw new BadRequestException(
          `An order that is ${STATUS_LABEL[from].toLowerCase()} cannot be moved to ${STATUS_LABEL[to].toLowerCase()}.`,
        );
      }
      if (to === 'CANCELLED' && !note) {
        throw new BadRequestException('Please give a reason for cancelling this order.');
      }

      const now = new Date();
      const data: Prisma.OrderUpdateInput = { status: to };

      if (to === 'DISPATCHED') {
        // 1. Check stock for every line while holding row locks, before changing anything.
        for (const item of order.items) {
          const rows = await tx.$queryRaw<{ stockQty: number }[]>`
            SELECT "stockQty" FROM "Product" WHERE "id" = ${item.productId} FOR UPDATE`;
          const available = rows[0]?.stockQty ?? 0;
          if (available < item.qty) {
            throw new BadRequestException(
              `Not enough stock for ${item.productName}: available ${available}, needed ${item.qty}. Adjust stock or keep the order on hold.`,
            );
          }
        }
        // 2. Deduct stock and write movements.
        for (const item of order.items) {
          await tx.product.update({
            where: { id: item.productId },
            data: { stockQty: { decrement: item.qty } },
          });
          await tx.stockMovement.create({
            data: {
              productId: item.productId,
              type: 'ORDER_OUT',
              qtyChange: -item.qty,
              refType: 'ORDER',
              refId: order.id,
              note: `Order ${order.orderNo}`,
              createdById: actor.sub,
            },
          });
        }
        // 3. Credit sales hit the khata at dispatch.
        if (order.paymentMethod === 'CREDIT') {
          await this.khata.postDebit(
            tx,
            order.retailerId,
            num(order.total),
            'ORDER',
            order.id,
            `Credit sale — order ${order.orderNo}`,
            actor.sub,
          );
        }
        data.dispatchedAt = now;
      }

      if (to === 'DELIVERED') {
        // COD goods leave the shop with a cash receivable: post the sale debit now,
        // and the collection entry offsets it when cash is recorded.
        if (order.paymentMethod === 'COD') {
          await this.khata.postDebit(
            tx,
            order.retailerId,
            num(order.total),
            'ORDER',
            order.id,
            `Cash on delivery sale — order ${order.orderNo}`,
            actor.sub,
          );
        }
        data.deliveredAt = now;
      }

      if (to === 'CANCELLED') {
        data.cancelReason = note;
      }

      await tx.order.update({ where: { id: orderId }, data });

      const defaultNote: Record<OrderStatus, string> = {
        PLACED: 'Order placed',
        APPROVED: 'Order approved',
        ON_HOLD: 'Order put on hold',
        DISPATCHED: 'Order dispatched',
        DELIVERED: 'Order delivered',
        CANCELLED: 'Order cancelled',
      };
      await tx.orderEvent.create({
        data: {
          orderId,
          fromStatus: from,
          toStatus: to,
          note: note ?? defaultNote[to],
          actorId: actor.sub,
          actorRole: actor.role,
        },
      });

      // The shop sees every status change in its notification list.
      await tx.notification.create({
        data: {
          retailerId: order.retailerId,
          type: 'ORDER_STATUS',
          title: `Order ${order.orderNo} is now ${STATUS_LABEL[to].toLowerCase()}`,
          body: note ?? defaultNote[to],
          orderId: order.id,
        },
      });

      const updated = await tx.order.findUnique({ where: { id: orderId }, include: this.detailInclude });
      return serializeOrderDetail(updated);
    });
  }

  async recordCodPayment(orderId: string, dto: RecordCodPaymentDto, actor: AuthUser) {
    return this.prisma.$transaction(async (tx) => {
      const lock = await tx.$queryRaw<{ status: OrderStatus; paymentMethod: string }[]>`
        SELECT "status", "paymentMethod" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
      if (!lock[0]) throw new NotFoundException('Order not found');

      const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
      if (!order) throw new NotFoundException('Order not found');

      if (order.paymentMethod !== 'COD') {
        throw new BadRequestException('Only cash-on-delivery orders record a delivery payment. Credit orders are billed to the khata on dispatch.');
      }
      if (order.status !== 'DELIVERED') {
        throw new BadRequestException('Mark the order as delivered before recording the COD collection.');
      }
      if (order.codCollectedAt) {
        throw new BadRequestException('The COD payment for this order has already been recorded.');
      }

      const method = dto.method ?? 'CASH';
      const { payment } = await this.khata.recordPaymentInTx(tx, order.retailerId, {
        amount: num(order.total),
        method,
        reference: dto.reference,
        note: dto.note,
        actorId: actor.sub,
        refType: 'ORDER',
        refId: order.id,
        ledgerNote: `COD collected — order ${order.orderNo}`,
      });

      await tx.order.update({ where: { id: orderId }, data: { codCollectedAt: new Date() } });
      await tx.orderEvent.create({
        data: {
          orderId,
          fromStatus: 'DELIVERED',
          toStatus: 'DELIVERED',
          note: `COD payment recorded (${payment.method})`,
          actorId: actor.sub,
          actorRole: actor.role,
        },
      });

      const updated = await tx.order.findUnique({ where: { id: orderId }, include: this.detailInclude });
      return serializeOrderDetail(updated);
    });
  }
}
