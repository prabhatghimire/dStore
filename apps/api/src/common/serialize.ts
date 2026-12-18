import { BadRequestException } from '@nestjs/common';

export const num = (value: unknown): number => (value == null ? 0 : Number(value));

export const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

export const toInt = (value: unknown, fallback: number, max = 100): number => {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.min(Math.floor(n), max);
};

export const slugify = (text: string): string =>
  text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

export const requireRetailerId = (retailerId?: string): string => {
  if (!retailerId) throw new BadRequestException('No retailer is linked to this account');
  return retailerId;
};

type WithDates = { createdAt: Date; updatedAt?: Date };

export const iso = (d: Date | null | undefined): string | null => (d ? d.toISOString() : null);

export const serializeCategory = (c: any) => ({
  id: c.id,
  name: c.name,
  slug: c.slug,
  imageUrl: c.imageUrl ?? null,
  sortOrder: c.sortOrder,
  isActive: c.isActive,
  productCount: c._count?.products ?? 0,
});

export const serializeProduct = (p: any) => ({
  id: p.id,
  sku: p.sku,
  name: p.name,
  categoryId: p.categoryId,
  category: p.category ? { id: p.category.id, name: p.category.name, slug: p.category.slug } : undefined,
  brand: p.brand ?? null,
  description: p.description ?? null,
  imageUrl: p.imageUrl ?? null,
  unit: p.unit,
  price: num(p.price),
  mrp: p.mrp == null ? null : num(p.mrp),
  moq: p.moq,
  stockQty: p.stockQty,
  lowStockThreshold: p.lowStockThreshold,
  isActive: p.isActive,
  isFeatured: p.isFeatured,
  createdAt: (p as WithDates).createdAt,
  updatedAt: (p as WithDates).updatedAt,
});

export const serializeRetailer = (r: any, extra: Record<string, unknown> = {}) => {
  const creditLimit = num(r.creditLimit);
  const outstanding = num(r.outstanding);
  return {
    id: r.id,
    userId: r.userId,
    name: r.user?.name ?? r.ownerName,
    phone: r.user?.phone ?? null,
    shopName: r.shopName,
    ownerName: r.ownerName,
    address: r.address ?? null,
    area: r.area ?? null,
    panVat: r.panVat ?? null,
    status: r.status,
    creditLimit,
    outstanding,
    availableCredit: round2(creditLimit - outstanding),
    createdAt: r.createdAt,
    ...(r._count?.orders != null ? { ordersCount: r._count.orders } : {}),
    ...extra,
  };
};

export const serializeUser = (u: any) => ({
  id: u.id,
  name: u.name,
  email: u.email ?? null,
  phone: u.phone ?? null,
  role: u.role,
});

export const serializeOrderSummary = (o: any) => ({
  id: o.id,
  orderNo: o.orderNo,
  status: o.status,
  paymentMethod: o.paymentMethod,
  subtotal: num(o.subtotal),
  deliveryCharge: num(o.deliveryCharge),
  total: num(o.total),
  itemCount: o.items?.length ?? o._count?.items ?? 0,
  totalQty: o.items ? o.items.reduce((s: number, i: any) => s + i.qty, 0) : undefined,
  notes: o.notes ?? null,
  deliveryDate: o.deliveryDate ? o.deliveryDate.toISOString().slice(0, 10) : null,
  cancelReason: o.cancelReason ?? null,
  codCollectedAt: iso(o.codCollectedAt),
  dispatchedAt: iso(o.dispatchedAt),
  deliveredAt: iso(o.deliveredAt),
  createdAt: o.createdAt,
  retailer: o.retailer
    ? {
        id: o.retailer.id,
        shopName: o.retailer.shopName,
        ownerName: o.retailer.ownerName,
        phone: o.retailer.user?.phone ?? null,
        area: o.retailer.area ?? null,
      }
    : undefined,
  items: o.items?.map(serializeOrderItem),
});

export const serializeOrderItem = (i: any) => ({
  id: i.id,
  productId: i.productId,
  productName: i.productName,
  unit: i.unit,
  qty: i.qty,
  unitPrice: num(i.unitPrice),
  lineTotal: num(i.lineTotal),
});

export const serializeOrderEvent = (e: any) => ({
  id: e.id,
  fromStatus: e.fromStatus ?? null,
  toStatus: e.toStatus,
  note: e.note ?? null,
  actorRole: e.actorRole,
  createdAt: e.createdAt,
});

export const serializeOrderDetail = (o: any) => ({
  ...serializeOrderSummary(o),
  events: (o.events ?? []).map(serializeOrderEvent),
  retailer: o.retailer
    ? {
        id: o.retailer.id,
        shopName: o.retailer.shopName,
        ownerName: o.retailer.ownerName,
        phone: o.retailer.user?.phone ?? null,
        area: o.retailer.area ?? null,
        outstanding: num(o.retailer.outstanding),
        creditLimit: num(o.retailer.creditLimit),
      }
    : undefined,
});

export const serializeLedgerEntry = (e: any) => ({
  id: e.id,
  type: e.type,
  direction: e.direction,
  amount: num(e.amount),
  balanceAfter: num(e.balanceAfter),
  refType: e.refType ?? null,
  refId: e.refId ?? null,
  note: e.note ?? null,
  createdAt: e.createdAt,
});

export const serializePayment = (p: any) => ({
  id: p.id,
  amount: num(p.amount),
  method: p.method,
  reference: p.reference ?? null,
  note: p.note ?? null,
  receivedAt: p.receivedAt,
  createdAt: p.createdAt,
});
