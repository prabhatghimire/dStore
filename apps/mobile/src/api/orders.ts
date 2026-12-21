import { Order, OrderListResponse, OrderPaymentMethod, OrderStatus } from '../types';
import { api, buildQuery } from './client';

export interface CreateOrderPayload {
  items: { productId: string; qty: number }[];
  paymentMethod: OrderPaymentMethod;
  notes?: string;
  /** ISO timestamp; the API keeps the UTC date part as the requested delivery date. */
  deliveryDate?: string;
}

export interface OrdersQuery {
  status?: OrderStatus | 'ALL';
  search?: string;
  take?: number;
  skip?: number;
}

/** Place an order. Never optimistic — the server validates stock, MOQ, minimum value and credit. */
export function createOrder(payload: CreateOrderPayload): Promise<Order> {
  return api.post<Order>('/orders', payload);
}

export function listOrders(query: OrdersQuery = {}): Promise<OrderListResponse> {
  const qs = buildQuery({
    status: query.status && query.status !== 'ALL' ? query.status : undefined,
    search: query.search?.trim() || undefined,
    take: query.take,
    skip: query.skip,
  });
  return api.get<OrderListResponse>(`/me/orders${qs}`);
}

export function getOrder(id: string): Promise<Order> {
  return api.get<Order>(`/me/orders/${id}`);
}
