import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../src/prisma/prisma.service';
import { KhataService } from '../../src/khata/khata.service';
import { SettingsService } from '../../src/settings/settings.service';
import { OrdersService } from '../../src/orders/orders.service';
import { CatalogService } from '../../src/catalog/catalog.service';
import { RetailersService } from '../../src/retailers/retailers.service';
import { DashboardService } from '../../src/dashboard/dashboard.service';
import { NotificationsService } from '../../src/notifications/notifications.service';
import { AuthService } from '../../src/auth/auth.service';
import { AuthUser } from '../../src/common/decorators';

/** Every table in prisma/schema.prisma, child-first so a single TRUNCATE resets the test DB. */
export const TRUNCATE_SQL = `TRUNCATE TABLE "OrderItem","OrderEvent","Order","LedgerEntry","Payment","StockMovement","Product","Category","DeviceToken","OtpCode","Retailer","User","Setting","Counter" RESTART IDENTITY CASCADE`;

export async function connectCleanDb(): Promise<PrismaService> {
  const prisma = new PrismaService();
  await prisma.$connect();
  await prisma.$executeRawUnsafe(TRUNCATE_SQL);
  return prisma;
}

export function buildServices(prisma: PrismaService) {
  const settings = new SettingsService(prisma);
  const khata = new KhataService(prisma);
  const orders = new OrdersService(prisma, khata, settings);
  const catalog = new CatalogService(prisma);
  const retailers = new RetailersService(prisma);
  const dashboard = new DashboardService(prisma);
  const notifications = new NotificationsService(prisma);
  const jwt = new JwtService({ secret: process.env.JWT_SECRET || 'test-secret' });
  const auth = new AuthService(prisma, jwt);
  return { settings, khata, orders, catalog, retailers, dashboard, notifications, auth, jwt };
}

export async function seedAdmin(prisma: PrismaService) {
  const user = await prisma.user.create({
    data: { name: 'Integration Admin', email: 'integration-admin@test.local', passwordHash: 'x', role: 'ADMIN' },
  });
  const actor: AuthUser = { sub: user.id, role: 'ADMIN' };
  return { user, actor };
}

export async function seedRetailer(
  prisma: PrismaService,
  opts: {
    phone: string;
    shopName?: string;
    status?: 'PENDING' | 'APPROVED' | 'SUSPENDED';
    creditLimit?: number;
    outstanding?: number;
    name?: string;
  },
) {
  const user = await prisma.user.create({
    data: {
      name: opts.name ?? `Owner ${opts.phone.slice(-4)}`,
      phone: opts.phone,
      role: 'RETAILER',
      retailer: {
        create: {
          shopName: opts.shopName ?? `Shop ${opts.phone.slice(-4)}`,
          ownerName: opts.name ?? `Owner ${opts.phone.slice(-4)}`,
          area: 'Test Area',
          status: opts.status ?? 'APPROVED',
          creditLimit: opts.creditLimit ?? 0,
          outstanding: opts.outstanding ?? 0,
        },
      },
    },
    include: { retailer: true },
  });
  const retailer = user.retailer!;
  const actor: AuthUser = { sub: user.id, role: 'RETAILER', retailerId: retailer.id };
  return { user, retailer, actor };
}

export async function seedCatalog(prisma: PrismaService) {
  const category = await prisma.category.create({
    data: { name: 'Integration Staples', slug: 'integration-staples', sortOrder: 1 },
  });
  const make = (data: {
    sku: string;
    name: string;
    price: number;
    stockQty: number;
    moq?: number;
    isFeatured?: boolean;
    isActive?: boolean;
  }) =>
    prisma.product.create({
      data: {
        sku: data.sku,
        name: data.name,
        categoryId: category.id,
        unit: 'bag',
        price: data.price,
        moq: data.moq ?? 1,
        stockQty: data.stockQty,
        lowStockThreshold: 3,
        isFeatured: data.isFeatured ?? false,
        isActive: data.isActive ?? true,
      },
    });
  const productA = await make({ sku: 'INT-A', name: 'Int Rice', price: 600, stockQty: 20, isFeatured: true });
  const productB = await make({ sku: 'INT-B', name: 'Int Oil', price: 100, stockQty: 5 });
  const productM = await make({ sku: 'INT-M', name: 'Int MOQ Item', price: 200, stockQty: 10, moq: 3 });
  return { category, productA, productB, productM };
}

/** Configures test-friendly commercial settings: charge 100, free above 5000, minimum 1000. */
export async function seedSettings(settings: SettingsService) {
  return settings.update({ deliveryCharge: 100, freeDeliveryAbove: 5000, minOrderValue: 1000, storeNotice: 'Integration notice' });
}
