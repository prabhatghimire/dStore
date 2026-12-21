import type { Product } from '../types';
import { isProductLike } from './cart';

export const MAX_RECENT = 10;

/** Parses the persisted recently-viewed list, dropping malformed entries and duplicates. */
export function parseRecent(raw: string | null): Product[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const items: Product[] = [];
    for (const entry of parsed) {
      if (!isProductLike(entry)) continue;
      if (items.some((p) => p.id === entry.id)) continue;
      items.push(entry);
      if (items.length >= MAX_RECENT) break;
    }
    return items;
  } catch {
    return [];
  }
}

/** Puts the product first, drops older copies and caps the list. */
export function pushRecent(items: Product[], product: Product, max = MAX_RECENT): Product[] {
  const cap = Math.max(1, Math.floor(max));
  return [product, ...items.filter((p) => p.id !== product.id)].slice(0, cap);
}
