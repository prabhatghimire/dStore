import type { Product } from '../types';
import { isProductLike } from './cart';

/** Parses the persisted saved list, dropping malformed entries and duplicates. */
export function parseSaved(raw: string | null): Product[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const items: Product[] = [];
    for (const entry of parsed) {
      if (!isProductLike(entry)) continue;
      if (items.some((p) => p.id === entry.id)) continue;
      items.push(entry);
    }
    return items;
  } catch {
    return [];
  }
}

/** Adds the product to the front of the list, or removes it when already saved. */
export function toggleSaved(items: Product[], product: Product): Product[] {
  return items.some((p) => p.id === product.id)
    ? items.filter((p) => p.id !== product.id)
    : [product, ...items];
}

export function isSaved(items: Product[], productId: string): boolean {
  return items.some((p) => p.id === productId);
}
