import { Injectable, NotFoundException } from '@nestjs/common';
import type { Notification } from '@prisma/client';
import { toInt } from '../common/serialize';
import { PrismaService } from '../prisma/prisma.service';

export function serializeNotification(n: Notification) {
  return {
    id: n.id,
    type: n.type,
    title: n.title,
    body: n.body,
    orderId: n.orderId,
    readAt: n.readAt,
    createdAt: n.createdAt,
  };
}

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async listForRetailer(retailerId: string, query: { take?: string; skip?: string }) {
    const take = toInt(query.take, 20, 100) || 20;
    const skip = toInt(query.skip, 0, 1_000_000);
    const where = { retailerId };

    const [items, total, unread] = await this.prisma.$transaction([
      this.prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, take, skip }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { retailerId, readAt: null } }),
    ]);

    return { items: items.map(serializeNotification), total, unread };
  }

  async markRead(retailerId: string, id: string) {
    const found = await this.prisma.notification.findFirst({ where: { id, retailerId } });
    if (!found) throw new NotFoundException('Notification not found');
    const updated = found.readAt
      ? found
      : await this.prisma.notification.update({ where: { id }, data: { readAt: new Date() } });
    return serializeNotification(updated);
  }

  async markAllRead(retailerId: string) {
    const res = await this.prisma.notification.updateMany({
      where: { retailerId, readAt: null },
      data: { readAt: new Date() },
    });
    return { updated: res.count };
  }
}
