import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, RetailerStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { round2, serializeRetailer, toInt } from '../common/serialize';
import { serializeNotification } from '../notifications/notifications.service';
import {
  ApproveRetailerDto,
  CreateRetailerDto,
  SendNotificationDto,
  UpdateMyProfileDto,
  UpdateRetailerDto,
} from './retailers.dto';

@Injectable()
export class RetailersService {
  constructor(private readonly prisma: PrismaService) {}

  private whereFrom(status?: string, search?: string): Prisma.RetailerWhereInput {
    const where: Prisma.RetailerWhereInput = {};
    const valid: RetailerStatus[] = ['PENDING', 'APPROVED', 'SUSPENDED'];
    if (status && valid.includes(status as RetailerStatus)) where.status = status as RetailerStatus;
    if (search && search.trim()) {
      const term = search.trim();
      where.OR = [
        { shopName: { contains: term, mode: 'insensitive' } },
        { ownerName: { contains: term, mode: 'insensitive' } },
        { area: { contains: term, mode: 'insensitive' } },
        { panVat: { contains: term, mode: 'insensitive' } },
        { user: { phone: { contains: term } } },
      ];
    }
    return where;
  }

  async list(query: { status?: string; search?: string; take?: string; skip?: string }) {
    const take = toInt(query.take, 20, 100) || 20;
    const skip = toInt(query.skip, 0, 1_000_000);
    const where = this.whereFrom(query.status, query.search);

    const [retailers, total, grouped] = await this.prisma.$transaction([
      this.prisma.retailer.findMany({
        where,
        include: { user: true, _count: { select: { orders: true } } },
        orderBy: { createdAt: 'desc' },
        take,
        skip,
      }),
      this.prisma.retailer.count({ where }),
      this.prisma.retailer.groupBy({
        by: ['status'],
        orderBy: { status: 'asc' },
        _count: { _all: true },
      }),
    ]);

    const counts: Record<string, number> = { ALL: 0, PENDING: 0, APPROVED: 0, SUSPENDED: 0 };
    for (const g of grouped) {
      const count = Number((g._count as { _all?: number } | undefined)?._all ?? 0);
      counts[g.status] = count;
      counts.ALL += count;
    }

    return { items: retailers.map((r) => serializeRetailer(r)), total, counts };
  }

  async create(dto: CreateRetailerDto) {
    const existing = await this.prisma.user.findUnique({ where: { phone: dto.phone } });
    if (existing) throw new ConflictException('A user with this phone number already exists');

    const retailer = await this.prisma.retailer.create({
      data: {
        user: { create: { name: dto.name.trim(), phone: dto.phone, role: 'RETAILER' } },
        shopName: dto.shopName.trim(),
        ownerName: dto.name.trim(),
        address: dto.address?.trim() || null,
        area: dto.area?.trim() || null,
        panVat: dto.panVat?.trim() || null,
        status: 'APPROVED',
        creditLimit: dto.creditLimit ?? 0,
      },
      include: { user: true, _count: { select: { orders: true } } },
    });
    return serializeRetailer(retailer);
  }

  async detail(id: string) {
    const retailer = await this.prisma.retailer.findUnique({
      where: { id },
      include: { user: true, _count: { select: { orders: true } } },
    });
    if (!retailer) throw new NotFoundException('Retailer not found');

    const [sales, deliveredCount, lastOrder, pendingCount] = await this.prisma.$transaction([
      this.prisma.order.aggregate({
        where: { retailerId: id, status: { in: ['APPROVED', 'DISPATCHED', 'DELIVERED'] } },
        _sum: { total: true },
      }),
      this.prisma.order.count({ where: { retailerId: id, status: 'DELIVERED' } }),
      this.prisma.order.findFirst({ where: { retailerId: id }, orderBy: { createdAt: 'desc' } }),
      this.prisma.order.count({ where: { retailerId: id, status: { in: ['PLACED', 'ON_HOLD'] } } }),
    ]);

    return serializeRetailer(retailer, {
      stats: {
        totalOrders: retailer._count.orders,
        deliveredOrders: deliveredCount,
        openOrders: pendingCount,
        totalSales: Number(sales._sum.total ?? 0),
        lastOrderAt: lastOrder?.createdAt ?? null,
      },
    });
  }

  async update(id: string, dto: UpdateRetailerDto) {
    const existing = await this.prisma.retailer.findUnique({ where: { id }, include: { user: true } });
    if (!existing) throw new NotFoundException('Retailer not found');

    const data: Prisma.RetailerUpdateInput = {};
    if (dto.shopName !== undefined) data.shopName = dto.shopName.trim();
    if (dto.ownerName !== undefined) data.ownerName = dto.ownerName.trim();
    if (dto.address !== undefined) data.address = dto.address.trim() || null;
    if (dto.area !== undefined) data.area = dto.area.trim() || null;
    if (dto.panVat !== undefined) data.panVat = dto.panVat.trim() || null;
    if (dto.creditLimit !== undefined) data.creditLimit = dto.creditLimit;
    if (dto.status !== undefined) data.status = dto.status;

    await this.prisma.$transaction(async (tx) => {
      await tx.retailer.update({ where: { id }, data });
      if (dto.ownerName !== undefined && dto.ownerName.trim() !== existing.user.name) {
        await tx.user.update({ where: { id: existing.userId }, data: { name: dto.ownerName.trim() } });
      }
    });

    return this.detail(id);
  }

  async approve(id: string, dto: ApproveRetailerDto) {
    const existing = await this.prisma.retailer.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Retailer not found');
    if (existing.status === 'APPROVED') throw new BadRequestException('This retailer is already approved');

    const data: Prisma.RetailerUpdateInput = { status: 'APPROVED' };
    if (dto.creditLimit !== undefined) data.creditLimit = dto.creditLimit;
    const creditLimit = dto.creditLimit ?? round2(existing.creditLimit.toNumber());
    const retailer = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.retailer.update({
        where: { id },
        data,
        include: { user: true, _count: { select: { orders: true } } },
      });
      await tx.notification.create({
        data: {
          retailerId: id,
          type: 'ACCOUNT',
          title: 'Account approved',
          body:
            creditLimit > 0
              ? `Your shop is active with a credit limit of NPR ${creditLimit.toFixed(2)}.`
              : 'Your shop is now active. You can start placing orders.',
        },
      });
      return updated;
    });
    return serializeRetailer(retailer);
  }

  async suspend(id: string) {
    const existing = await this.prisma.retailer.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Retailer not found');
    if (existing.status !== 'APPROVED') {
      throw new BadRequestException('Only an approved retailer can be suspended');
    }
    const retailer = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.retailer.update({
        where: { id },
        data: { status: 'SUSPENDED' },
        include: { user: true, _count: { select: { orders: true } } },
      });
      await tx.notification.create({
        data: {
          retailerId: id,
          type: 'ACCOUNT',
          title: 'Account suspended',
          body: 'Ordering is paused. Please contact the office.',
        },
      });
      return updated;
    });
    return serializeRetailer(retailer);
  }

  /** Sends an office message to one shop's in-app notification list. */
  async sendNotification(id: string, dto: SendNotificationDto) {
    const retailer = await this.prisma.retailer.findUnique({ where: { id } });
    if (!retailer) throw new NotFoundException('Retailer not found');
    const notification = await this.prisma.notification.create({
      data: {
        retailerId: id,
        type: 'MESSAGE',
        title: dto.title.trim(),
        body: dto.body.trim(),
      },
    });
    return serializeNotification(notification);
  }

  // ------------------------------------------------------------ retailer self

  async myProfile(retailerId: string) {
    return this.detail(retailerId);
  }

  async updateMyProfile(retailerId: string, dto: UpdateMyProfileDto) {
    const existing = await this.prisma.retailer.findUnique({ where: { id: retailerId } });
    if (!existing) throw new NotFoundException('Retailer not found');
    const data: Prisma.RetailerUpdateInput = {};
    if (dto.shopName !== undefined) data.shopName = dto.shopName.trim();
    if (dto.address !== undefined) data.address = dto.address.trim() || null;
    if (dto.area !== undefined) data.area = dto.area.trim() || null;
    const retailer = await this.prisma.retailer.update({
      where: { id: retailerId },
      data,
      include: { user: true, _count: { select: { orders: true } } },
    });
    return serializeRetailer(retailer);
  }
}

export const roundMoney = round2;
