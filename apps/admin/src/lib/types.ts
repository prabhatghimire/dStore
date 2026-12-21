export type Role = 'ADMIN' | 'MANAGER' | 'RETAILER';
export type OrderStatus = 'PLACED' | 'APPROVED' | 'ON_HOLD' | 'DISPATCHED' | 'DELIVERED' | 'CANCELLED';
export type OrderPaymentMethod = 'COD' | 'CREDIT';
export type PaymentMethod = 'CASH' | 'ESEWA' | 'KHALTI' | 'BANK' | 'CHEQUE';
export type RetailerStatus = 'PENDING' | 'APPROVED' | 'SUSPENDED';

export interface AdminUser {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: Role;
}

export interface LoginResponse {
  token: string;
  user: AdminUser;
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

export interface CategoryList {
  items: Category[];
  total: number;
}

export interface ProductList {
  items: Product[];
  total: number;
}

export interface StockMovement {
  id: string;
  type: 'PURCHASE_IN' | 'ORDER_OUT' | 'ADJUSTMENT' | 'RETURN';
  qtyChange: number;
  note: string | null;
  refType: string | null;
  refId: string | null;
  createdAt: string;
}

export interface MovementList {
  items: StockMovement[];
  total: number;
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
}

export interface RetailerDetail extends Retailer {
  stats: {
    totalOrders: number;
    deliveredOrders: number;
    openOrders: number;
    totalSales: number;
    lastOrderAt: string | null;
  };
}

export interface RetailerList {
  items: Retailer[];
  total: number;
  counts: Record<string, number>;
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

export interface OrderSummary {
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
  deliveryDate: string | null;
  cancelReason: string | null;
  codCollectedAt: string | null;
  dispatchedAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
  retailer?: OrderRetailer;
  items?: OrderItem[];
}

export interface OrderDetail extends OrderSummary {
  events: OrderEvent[];
}

export interface OrderList {
  items: OrderSummary[];
  total: number;
  counts: Record<string, number>;
}

export interface LedgerEntry {
  id: string;
  type: 'CREDIT' | 'PAYMENT' | 'ADJUSTMENT';
  direction: 'DEBIT' | 'CREDIT';
  amount: number;
  balanceAfter: number;
  refType: string | null;
  refId: string | null;
  note: string | null;
  createdAt: string;
}

export interface LedgerStatement {
  balance: number;
  creditLimit: number;
  pendingCredit: number;
  availableCredit: number;
  entries: LedgerEntry[];
  total: number;
}

export interface Payment {
  id: string;
  amount: number;
  method: PaymentMethod;
  reference: string | null;
  note: string | null;
  receivedAt: string;
  createdAt: string;
}

export interface PaymentList {
  items: Payment[];
  total: number;
}

export interface Dashboard {
  kpis: {
    ordersToday: number;
    pendingOrders: number;
    activeRetailers: number;
    pendingApprovals: number;
    lowStockCount: number;
    totalOutstanding: number;
    monthSales: number;
    deliveredThisMonth: number;
  };
  recentOrders: OrderSummary[];
  actionOrders: OrderSummary[];
  lowStockProducts: Product[];
  topProductsMonth: { productId: string; name: string; unit: string; qty: number; sales: number }[];
}

export interface Settings {
  deliveryCharge: number;
  freeDeliveryAbove: number;
  minOrderValue: number;
  storeNotice: string;
  officePhone: string;
}
