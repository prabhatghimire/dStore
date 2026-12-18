import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { num, serializeOrderSummary, serializeProduct } from '../common/serialize';
import { startOfDay, startOfMonth } from '../common/util';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async get() {
    const now = new Date();
    const dayStart = startOfDay(now);
    const monthStart = startOfMonth(now);
    const openStatuses: ('PLACED' | 'ON_HOLD')[] = ['PLACED', 'ON_HOLD'];
    const saleStatuses: ('DISPATCHED' | 'DELIVERED')[] = ['DISPATCHED', 'DELIVERED'];

    const [
      ordersToday,
      pendingOrders,
      activeRetailers,
      pendingApprovals,
      outstandingAgg,
      monthSalesAgg,
      deliveredMonth,
      recentOrders,
      actionOrders,
      activeProducts,
      topGrouped,
    ] = await Promise.all([
      this.prisma.order.count({ where: { createdAt: { gte: dayStart } } }),
      this.prisma.order.count({ where: { status: { in: openStatuses } } }),
      this.prisma.retailer.count({ where: { status: 'APPROVED' } }),
      this.prisma.retailer.count({ where: { status: 'PENDING' } }),
      this.prisma.retailer.aggregate({ _sum: { outstanding: true } }),
      this.prisma.order.aggregate({
        where: { createdAt: { gte: monthStart }, status: { in: saleStatuses } },
        _sum: { total: true },
      }),
      this.prisma.order.count({ where: { deliveredAt: { gte: monthStart }, status: 'DELIVERED' } }),
      this.prisma.order.findMany({
        include: { retailer: { include: { user: true } }, items: true },
        orderBy: { createdAt: 'desc' },
        take: 8,
      }),
      this.prisma.order.findMany({
        where: { status: { in: openStatuses } },
        include: { retailer: { include: { user: true } }, items: true },
        orderBy: { createdAt: 'asc' },
        take: 10,
      }),
      this.prisma.product.findMany({
        where: { isActive: true },
        include: { category: true },
        orderBy: [{ stockQty: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.orderItem.groupBy({
        by: ['productId'],
        where: { order: { createdAt: { gte: monthStart }, status: { in: saleStatuses } } },
        _sum: { qty: true, lineTotal: true },
        orderBy: { _sum: { lineTotal: 'desc' } },
        take: 5,
      }),
    ]);

    const lowStockAll = activeProducts.filter((p) => p.stockQty <= p.lowStockThreshold);
    const topIds = topGrouped.map((t) => t.productId);
    const topProducts = topIds.length
      ? await this.prisma.product.findMany({ where: { id: { in: topIds } }, select: { id: true, name: true, unit: true } })
      : [];
    const productById = new Map(topProducts.map((p) => [p.id, p]));

    return {
      kpis: {
        ordersToday,
        pendingOrders,
        activeRetailers,
        pendingApprovals,
        lowStockCount: lowStockAll.length,
        totalOutstanding: num(outstandingAgg._sum.outstanding),
        monthSales: num(monthSalesAgg._sum.total),
        deliveredThisMonth: deliveredMonth,
      },
      recentOrders: recentOrders.map(serializeOrderSummary),
      actionOrders: actionOrders.map(serializeOrderSummary),
      lowStockProducts: lowStockAll.slice(0, 10).map(serializeProduct),
      topProductsMonth: topGrouped.map((t) => ({
        productId: t.productId,
        name: productById.get(t.productId)?.name ?? 'Unknown product',
        unit: productById.get(t.productId)?.unit ?? '',
        qty: t._sum.qty ?? 0,
        sales: num(t._sum.lineTotal),
      })),
    };
  }
}
