/** Shapes returned by the dStore API (see apps/api/src/common/serialize.ts). */

export type Role = 'ADMIN' | 'MANAGER' | 'RETAILER';
export type RetailerStatus = 'PENDING' | 'APPROVED' | 'SUSPENDED';
export type OrderStatus = 'PLACED' | 'APPROVED' | 'ON_HOLD' | 'DISPATCHED' | 'DELIVERED' | 'CANCELLED';
export type OrderPaymentMethod = 'COD' | 'CREDIT';
export type PaymentMethod = 'CASH' | 'ESEWA' | 'KHALTI' | 'BANK' | 'CHEQUE';
export type LedgerType = 'CREDIT' | 'PAYMENT' | 'ADJUSTMENT';
export type LedgerDirection = 'DEBIT' | 'CREDIT';
export type Platform = 'IOS' | 'ANDROID' | 'WEB';

export interface User {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: Role;
}

export interface RetailerStats {
  totalOrders: number;
  deliveredOrders: number;
  openOrders: number;
  totalSales: number;
  lastOrderAt: string | null;
}

export interface Retailer {
  id: string;
  userId: string;
  name: string;
  phone: string | null;
  shopName: string;
  ownerName: string;
  address: string | null;
  area: string | null;
  panVat: string | null;
  status: RetailerStatus;
  creditLimit: number;
  outstanding: number;
  availableCredit: number;
  createdAt: string;
  ordersCount?: number;
  stats?: RetailerStats;
}

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  orderId: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationListResponse {
  items: AppNotification[];
  total: number;
  unread: number;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  productCount: number;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  categoryId: string;
  category?: { id: string; name: string; slug: string };
  brand: string | null;
  description: string | null;
  imageUrl: string | null;
  unit: string;
  price: number;
  mrp: number | null;
  moq: number;
  stockQty: number;
  lowStockThreshold: number;
  isActive: boolean;
  isFeatured: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Settings {
  deliveryCharge: number;
  freeDeliveryAbove: number;
  minOrderValue: number;
  storeNotice: string;
  officePhone: string;
}

export interface OrderItem {
  id: string;
  productId: string;
  productName: string;
  unit: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
}

export interface OrderEvent {
  id: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  note: string | null;
  actorRole: string;
  createdAt: string;
}

export interface OrderRetailer {
  id: string;
  shopName: string;
  ownerName: string;
  phone: string | null;
  area: string | null;
  outstanding?: number;
  creditLimit?: number;
}

export interface Order {
  id: string;
  orderNo: string;
  status: OrderStatus;
  paymentMethod: OrderPaymentMethod;
  subtotal: number;
  deliveryCharge: number;
  total: number;
  itemCount: number;
  totalQty?: number;
  notes: string | null;
  /** YYYY-MM-DD (UTC date as serialized by the API). */
  deliveryDate: string | null;
  cancelReason: string | null;
  codCollectedAt: string | null;
  dispatchedAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
  retailer?: OrderRetailer;
  items?: OrderItem[];
  events?: OrderEvent[];
}

export interface OrderCounts {
  ALL: number;
  PLACED: number;
  APPROVED: number;
  ON_HOLD: number;
  DISPATCHED: number;
  DELIVERED: number;
  CANCELLED: number;
}

export interface OrderListResponse {
  items: Order[];
  total: number;
  counts: OrderCounts;
}

export interface LedgerEntry {
  id: string;
  type: LedgerType;
  direction: LedgerDirection;
  amount: number;
  balanceAfter: number;
  refType: string | null;
  refId: string | null;
  note: string | null;
  createdAt: string;
}

export interface KhataStatement {
  balance: number;
  creditLimit: number;
  pendingCredit: number;
  availableCredit: number;
  entries: LedgerEntry[];
  total: number;
}

export interface CategoryListResponse {
  items: Category[];
  total: number;
}

export interface ProductListResponse {
  items: Product[];
  total: number;
}
