import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { getProduct } from '../api/catalog';
import { isApiError } from '../api/client';
import { roundMoney } from '../lib/format';
import { Product } from '../types';
import { useAuth } from './AuthContext';

const CART_KEY = 'dstore_cart_v1';

export interface CartLine {
  /** Snapshot of the product when it was added; refreshed whenever fresh data arrives. */
  product: Product;
  qty: number;
}

export interface QtyResult {
  ok: boolean;
  message?: string;
}

interface CartContextValue {
  lines: CartLine[];
  hydrated: boolean;
  /** Number of distinct products in the cart (used for the tab badge). */
  lineCount: number;
  /** Sum of quantities across all lines. */
  totalQty: number;
  subtotal: number;
  qtyOf: (productId: string) => number;
  addItem: (product: Product, qty?: number) => QtyResult;
  setQty: (productId: string, qty: number) => QtyResult;
  removeItem: (productId: string) => void;
  clear: () => void;
  /** Merge fresh product data into cart lines, clamping quantities to what is orderable. */
  syncProducts: (products: Product[]) => string[];
  /** Re-fetch every cart product from the API and reconcile stock/availability. */
  refreshFromServer: () => Promise<string[]>;
}

const CartContext = createContext<CartContextValue | null>(null);

function isProductLike(value: unknown): value is Product {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  return (
    typeof p.id === 'string' &&
    typeof p.name === 'string' &&
    typeof p.price === 'number' &&
    typeof p.stockQty === 'number' &&
    typeof p.moq === 'number'
  );
}

function parseStored(raw: string | null): CartLine[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const lines: CartLine[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const { product, qty } = entry as { product?: unknown; qty?: unknown };
      if (!isProductLike(product) || typeof qty !== 'number' || !Number.isFinite(qty) || qty < 1) continue;
      if (lines.some((l) => l.product.id === product.id)) continue;
      lines.push({ product, qty: Math.floor(qty) });
    }
    return lines;
  } catch {
    return [];
  }
}

interface ReconcileResult {
  line: CartLine | null;
  notice?: string;
}

/** Applies the same MOQ/stock rules the API enforces so the shopkeeper never builds an invalid cart. */
function reconcileLine(line: CartLine, fresh: Product): ReconcileResult {
  const { stockQty, moq, unit, name } = fresh;
  if (stockQty <= 0) {
    return { line: null, notice: `${name} is now out of stock and was removed from your cart.` };
  }
  if (stockQty < moq) {
    return {
      line: null,
      notice: `${name} has only ${stockQty} ${unit} left — below the minimum order of ${moq}. It was removed from your cart.`,
    };
  }
  const clamped = Math.min(Math.max(line.qty, moq), stockQty);
  if (clamped !== line.qty) {
    return {
      line: { product: fresh, qty: clamped },
      notice: `${name}: quantity changed to ${clamped} ${unit} (available stock is ${stockQty}).`,
    };
  }
  return { line: { product: fresh, qty: clamped } };
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  const [lines, setLines] = useState<CartLine[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const linesRef = useRef(lines);
  linesRef.current = lines;

  // Load the persisted cart once.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(CART_KEY);
        if (!cancelled) setLines(parseStored(raw));
      } catch {
        // Corrupt or unavailable storage: start with an empty cart.
      } finally {
        if (!cancelled) setHydrated(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist every change after hydration.
  useEffect(() => {
    if (!hydrated) return;
    AsyncStorage.setItem(CART_KEY, JSON.stringify(lines)).catch(() => {
      // Persistence failure must not break the cart in memory.
    });
  }, [lines, hydrated]);

  // Signing out (or losing approval) empties the cart; `offline` keeps it.
  useEffect(() => {
    if (!hydrated) return;
    if (status === 'signedOut' || status === 'pending' || status === 'suspended') {
      setLines((prev) => (prev.length ? [] : prev));
    }
  }, [status, hydrated]);

  const qtyOf = useCallback(
    (productId: string) => lines.find((l) => l.product.id === productId)?.qty ?? 0,
    [lines],
  );

  /** Synchronous reconcile against the latest lines, then one state update. */
  const reconcile = useCallback((freshProducts: Product[]) => {
    const map = new Map(freshProducts.map((p) => [p.id, p]));
    const notices: string[] = [];
    let changed = false;
    const next: CartLine[] = [];
    for (const line of linesRef.current) {
      const fresh = map.get(line.product.id);
      if (!fresh) {
        next.push(line);
        continue;
      }
      const result = reconcileLine(line, fresh);
      if (result.notice) notices.push(result.notice);
      if (result.line) {
        next.push(result.line);
        if (result.line !== line) changed = true;
      } else {
        changed = true;
      }
    }
    if (changed) {
      linesRef.current = next;
      setLines(next);
    }
    return notices;
  }, []);

  const syncProducts = useCallback(
    (products: Product[]): string[] => {
      if (!products.length) return [];
      return reconcile(products);
    },
    [reconcile],
  );

  const refreshFromServer = useCallback(async (): Promise<string[]> => {
    const snapshot = linesRef.current;
    if (!snapshot.length) return [];
    const notices: string[] = [];
    const fresh: Product[] = [];
    const gone: string[] = [];
    await Promise.all(
      snapshot.map(async (line) => {
        try {
          fresh.push(await getProduct(line.product.id));
        } catch (error) {
          if (isApiError(error) && error.status === 404) {
            gone.push(line.product.id);
            notices.push(`${line.product.name} is no longer available and was removed from your cart.`);
          }
          // Network errors: keep the last known snapshot so the cart still works offline.
        }
      }),
    );
    if (gone.length) {
      const next = linesRef.current.filter((l) => !gone.includes(l.product.id));
      linesRef.current = next;
      setLines(next);
    }
    if (fresh.length) {
      notices.push(...reconcile(fresh));
    }
    return notices;
  }, [reconcile]);

  const addItem = useCallback((product: Product, qty?: number): QtyResult => {
    const { stockQty, moq, unit, name } = product;
    if (stockQty <= 0) {
      return { ok: false, message: `${name} is out of stock right now.` };
    }
    if (stockQty < moq) {
      return {
        ok: false,
        message: `${name}: only ${stockQty} ${unit} available — below the minimum order of ${moq} ${unit}.`,
      };
    }
    const existing = linesRef.current.find((l) => l.product.id === product.id);
    const requested = existing ? existing.qty + (qty ?? moq) : Math.max(qty ?? moq, moq);
    const target = Math.min(requested, stockQty);
    if (existing && existing.qty >= stockQty) {
      return { ok: false, message: `${name}: you already have all ${stockQty} ${unit} available in your cart.` };
    }
    const next = existing
      ? linesRef.current.map((l) =>
          l.product.id === product.id ? { product, qty: target } : l,
        )
      : [...linesRef.current, { product, qty: target }];
    linesRef.current = next;
    setLines(next);
    if (requested > stockQty) {
      return {
        ok: true,
        message: `${name}: only ${stockQty} ${unit} available, so the quantity was set to ${stockQty}.`,
      };
    }
    return { ok: true };
  }, []);

  const setQty = useCallback((productId: string, qty: number): QtyResult => {
    const line = linesRef.current.find((l) => l.product.id === productId);
    if (!line) return { ok: false };
    const { name, unit, moq, stockQty } = line.product;
    if (stockQty < moq) {
      const next = linesRef.current.filter((l) => l.product.id !== productId);
      linesRef.current = next;
      setLines(next);
      return {
        ok: false,
        message: `${name} has only ${stockQty} ${unit} left — below the minimum order of ${moq}. It was removed from your cart.`,
      };
    }
    const rounded = Math.floor(Number.isFinite(qty) ? qty : moq);
    const nextQty = Math.min(Math.max(rounded, moq), stockQty);
    const next = linesRef.current.map((l) => (l.product.id === productId ? { ...l, qty: nextQty } : l));
    linesRef.current = next;
    setLines(next);
    if (rounded > stockQty) {
      return { ok: true, message: `${name}: only ${stockQty} ${unit} available, so the quantity was set to ${stockQty}.` };
    }
    if (rounded < moq) {
      return { ok: true, message: `${name}: minimum order quantity is ${moq} ${unit}.` };
    }
    return { ok: true };
  }, []);

  const removeItem = useCallback((productId: string) => {
    const next = linesRef.current.filter((l) => l.product.id !== productId);
    linesRef.current = next;
    setLines(next);
  }, []);

  const clear = useCallback(() => {
    linesRef.current = [];
    setLines([]);
    AsyncStorage.removeItem(CART_KEY).catch(() => undefined);
  }, []);

  const lineCount = lines.length;
  const totalQty = useMemo(() => lines.reduce((sum, l) => sum + l.qty, 0), [lines]);
  const subtotal = useMemo(
    () => roundMoney(lines.reduce((sum, l) => sum + l.product.price * l.qty, 0)),
    [lines],
  );

  const value = useMemo<CartContextValue>(
    () => ({
      lines,
      hydrated,
      lineCount,
      totalQty,
      subtotal,
      qtyOf,
      addItem,
      setQty,
      removeItem,
      clear,
      syncProducts,
      refreshFromServer,
    }),
    [lines, hydrated, lineCount, totalQty, subtotal, qtyOf, addItem, setQty, removeItem, clear, syncProducts, refreshFromServer],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
