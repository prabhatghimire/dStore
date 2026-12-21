import { CategoryListResponse, Product, ProductListResponse, Settings } from '../types';
import { api, buildQuery } from './client';

export interface ProductQuery {
  search?: string;
  categoryId?: string;
  featured?: boolean;
  take?: number;
  skip?: number;
}

/** Active categories with product counts. */
export async function listCategories(): Promise<CategoryListResponse> {
  return api.get<CategoryListResponse>('/categories');
}

export async function listProducts(query: ProductQuery = {}): Promise<ProductListResponse> {
  const qs = buildQuery({
    search: query.search?.trim() || undefined,
    categoryId: query.categoryId || undefined,
    featured: query.featured ? 'true' : undefined,
    take: query.take,
    skip: query.skip,
  });
  return api.get<ProductListResponse>(`/products${qs}`);
}

export async function getProduct(id: string): Promise<Product> {
  return api.get<Product>(`/products/${id}`);
}

/** Store-wide numbers: delivery charge, free-delivery threshold, minimum order value, notice. */
export async function getSettings(): Promise<Settings> {
  return api.get<Settings>('/settings');
}

export const DEFAULT_SETTINGS: Settings = {
  deliveryCharge: 100,
  freeDeliveryAbove: 5000,
  minOrderValue: 1000,
  storeNotice: '',
  officePhone: '',
};
