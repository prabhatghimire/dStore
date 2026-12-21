import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInputInstance, View } from 'react-native';
import { listCategories, listProducts } from '../api/catalog';
import { useSearchHistory } from '../hooks/useSearchHistory';
import { errorMessage } from '../api/client';
import { CartHeaderButton } from '../components/CartHeaderButton';
import { ProductCard } from '../components/ProductCard';
import { useToast } from '../components/Toast';
import { Button, EmptyState, ErrorState, Input, LoadingState, Notice, Screen } from '../components/ui';
import { ShopStackParamList } from '../navigation/types';
import { useTabs } from '../navigation/useTabs';
import { useCart } from '../store/CartContext';
import { colors, radius, spacing, type } from '../theme';
import { Category, Product } from '../types';

type Props = NativeStackScreenProps<ShopStackParamList, 'Catalog'>;

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 350;

export function CatalogScreen({ navigation, route }: Props) {
  const params = route.params ?? {};
  const tabs = useTabs();
  const { showToast } = useToast();
  const { syncProducts } = useCart();
  const searchHistory = useSearchHistory();

  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState<string | undefined>(params.categoryId);
  const [searchInput, setSearchInput] = useState(params.initialSearch ?? '');
  const [query, setQuery] = useState((params.initialSearch ?? '').trim());
  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [moreError, setMoreError] = useState<string | null>(null);
  const searchRef = useRef<TextInputInstance>(null);
  const requestId = useRef(0);
  const featured = params.featured === true;

  // Header: cart shortcut + contextual title.
  useLayoutEffect(() => {
    const activeCategory = categories.find((c) => c.id === categoryId) ?? null;
    let title: string;
    if (query) title = 'Search results';
    else if (activeCategory) title = activeCategory.name;
    else if (params.title) title = params.title;
    else if (featured) title = 'Featured products';
    else title = 'Catalogue';

    navigation.setOptions({
      title,
      headerRight: () => <CartHeaderButton onPress={() => tabs?.navigate('CartTab', { screen: 'Root' })} />,
    });
  }, [navigation, tabs, categories, categoryId, query, params.title, featured]);

  // Focus the search box when arriving from the Home search entry.
  useEffect(() => {
    if (!params.focusSearch) return;
    const timer = setTimeout(() => searchRef.current?.focus(), 350);
    return () => clearTimeout(timer);
    // Only on first mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load category chips once.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await listCategories();
        if (!cancelled) setCategories(res.items);
      } catch {
        // Chips are an optional shortcut; the product list still works without them.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Debounce the typed search before hitting the API.
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === query) return;
    const timer = setTimeout(() => setQuery(trimmed), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput, query]);

  // Remember a search once the shopkeeper stops typing for a while.
  useEffect(() => {
    if (!query) return;
    const timer = setTimeout(() => searchHistory.remember(query), 2000);
    return () => clearTimeout(timer);
    // remember is stable; the history value itself must not re-trigger this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const fetchFirst = useCallback(
    async (mode: 'initial' | 'refresh') => {
      const id = ++requestId.current;
      if (mode === 'refresh') setRefreshing(true);
      else setLoading(true);
      setError(null);
      setMoreError(null);
      try {
        const res = await listProducts({
          search: query || undefined,
          categoryId,
          featured: featured || undefined,
          take: PAGE_SIZE,
          skip: 0,
        });
        if (id !== requestId.current) return;
        setProducts(res.items);
        setTotal(res.total);
        const notices = syncProducts(res.items);
        notices.forEach((message) => showToast(message, 'info'));
      } catch (err) {
        if (id !== requestId.current) return;
        setError(errorMessage(err));
        if (mode !== 'refresh') {
          setProducts([]);
          setTotal(0);
        }
      } finally {
        if (id === requestId.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [query, categoryId, featured, syncProducts, showToast],
  );

  // Reload the first page whenever the search query or category filter changes.
  useEffect(() => {
    void fetchFirst('initial');
  }, [fetchFirst]);

  const handleRefresh = async () => {
    const [cats] = await Promise.allSettled([listCategories()]);
    if (cats.status === 'fulfilled') setCategories(cats.value.items);
    await fetchFirst('refresh');
  };

  const handleLoadMore = async () => {
    if (loadingMore || loading) return;
    setLoadingMore(true);
    setMoreError(null);
    const id = requestId.current;
    try {
      const res = await listProducts({
        search: query || undefined,
        categoryId,
        featured: featured || undefined,
        take: PAGE_SIZE,
        skip: products.length,
      });
      if (id !== requestId.current) return;
      setProducts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...res.items.filter((p) => !seen.has(p.id))];
      });
      setTotal(res.total);
      const notices = syncProducts(res.items);
      notices.forEach((message) => showToast(message, 'info'));
    } catch (err) {
      if (id === requestId.current) setMoreError(errorMessage(err));
    } finally {
      setLoadingMore(false);
    }
  };

  const selectCategory = (next: string | undefined) => {
    if (next === categoryId) return;
    setCategoryId(next);
    setProducts([]);
  };

  const clearSearch = () => {
    setSearchInput('');
    setQuery('');
    searchRef.current?.focus();
  };

  const openProduct = (productId: string) => {
    navigation.navigate('ProductDetail', { productId });
  };

  const visible = products.filter((p) => p.isActive !== false);
  const hasMore = products.length < total;
  const canReset = !!query || !!categoryId;

  return (
    <Screen
      edges={['left', 'right']}
      padded={false}
      refreshing={refreshing}
      onRefresh={handleRefresh}
      contentStyle={{ paddingBottom: spacing.xxxl }}
    >
      {/* Search + category chips */}
      <View style={styles.controls}>
        <Input
          ref={searchRef}
          leftIcon="search-outline"
          placeholder="Search products or brands"
          value={searchInput}
          onChangeText={setSearchInput}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="never"
          autoFocus={params.focusSearch}
          containerStyle={{ marginBottom: spacing.md }}
          style={{ flex: 1 }}
          right={
            searchInput.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                onPress={clearSearch}
                hitSlop={10}
                style={{ padding: 4 }}
              >
                <Ionicons name="close-circle" size={20} color={colors.grey} />
              </Pressable>
            ) : undefined
          }
        />

        {searchInput.length === 0 && searchHistory.history.length > 0 ? (
          <View style={{ marginBottom: spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={type.captionStrong}>Recent searches</Text>
              <Pressable onPress={searchHistory.clear} accessibilityRole="button" hitSlop={8}>
                <Text style={[type.caption, { color: colors.blue, fontWeight: '700' }]}>Clear</Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.xs }}>
              {searchHistory.history.map((term) => (
                <View key={term} style={styles.historyChip}>
                  <Pressable
                    onPress={() => setSearchInput(term)}
                    accessibilityRole="button"
                    accessibilityLabel={`Search ${term}`}
                  >
                    <Text style={styles.historyText} numberOfLines={1}>
                      {term}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => searchHistory.remove(term)}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${term} from recent searches`}
                    hitSlop={6}
                    style={{ marginLeft: 4 }}
                  >
                    <Ionicons name="close" size={13} color={colors.grey} />
                  </Pressable>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {!featured && categories.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -spacing.lg }}
            contentContainerStyle={styles.chipRow}
            keyboardShouldPersistTaps="handled"
          >
            <CategoryChip label="All" active={!categoryId} onPress={() => selectCategory(undefined)} />
            {categories.map((cat) => (
              <CategoryChip
                key={cat.id}
                label={cat.name}
                count={cat.productCount}
                active={categoryId === cat.id}
                onPress={() => selectCategory(cat.id)}
              />
            ))}
          </ScrollView>
        ) : null}
      </View>

      <View style={styles.listWrap}>
        {featured && !query && !categoryId ? (
          <Text style={[type.caption, { marginBottom: spacing.md }]}>Hand-picked products from the office.</Text>
        ) : null}

        {loading ? (
          <LoadingState label="Loading products…" />
        ) : error ? (
          <ErrorState message={error} onRetry={() => fetchFirst('initial')} title="Couldn't load products" compact />
        ) : visible.length === 0 ? (
          query ? (
            <EmptyState
              icon="search-outline"
              title="No products found"
              message={`Nothing matches “${query}”${categoryId ? ' in this category' : ''}. Try a different word or category.`}
              actionLabel={canReset ? 'Clear filters' : undefined}
              onAction={
                canReset
                  ? () => {
                      setSearchInput('');
                      setQuery('');
                      setCategoryId(undefined);
                    }
                  : undefined
              }
            />
          ) : (
            <EmptyState
              icon="pricetags-outline"
              title="No products here yet"
              message="The office has not added products to this category. Pull down to refresh or browse all products."
              actionLabel={categoryId ? 'Show all products' : undefined}
              onAction={categoryId ? () => selectCategory(undefined) : undefined}
            />
          )
        ) : (
          <>
            <Text style={[type.caption, { marginBottom: spacing.sm }]}>
              {total} {total === 1 ? 'product' : 'products'}
              {query ? ` for “${query}”` : ''}
            </Text>

            {visible.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onPress={() => openProduct(product.id)}
                onNotice={(message) => showToast(message, 'info')}
              />
            ))}

            {moreError ? (
              <Notice
                tone="error"
                message={moreError}
                actionLabel="Try again"
                onAction={handleLoadMore}
                style={{ marginBottom: spacing.md }}
              />
            ) : null}

            {hasMore ? (
              <Button
                title={loadingMore ? 'Loading…' : `Load more (${total - products.length} left)`}
                variant="secondary"
                size="lg"
                fullWidth
                loading={loadingMore}
                disabled={loadingMore}
                onPress={handleLoadMore}
                style={{ marginTop: spacing.xs }}
              />
            ) : visible.length > 5 ? (
              <Text style={[type.caption, { textAlign: 'center', marginTop: spacing.md }]}>You have reached the end.</Text>
            ) : null}
          </>
        )}
      </View>
    </Screen>
  );
}

function CategoryChip({
  label,
  count,
  active,
  onPress,
}: {
  label: string;
  count?: number;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={count !== undefined ? `${label}, ${count} products` : label}
      style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && { opacity: 0.8 }]}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>
        {label}
        {count !== undefined ? ` (${count})` : ''}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  controls: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, backgroundColor: colors.bg },
  chipRow: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, paddingRight: spacing.xl },
  chip: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.chip,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  chipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { ...type.body, fontSize: 13, fontWeight: '600', color: colors.ink },
  chipTextActive: { color: colors.white },
  historyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 32,
    paddingHorizontal: spacing.sm,
    marginRight: spacing.sm,
    marginBottom: spacing.xs,
    borderRadius: radius.chip,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  historyText: { ...type.caption, color: colors.ink, maxWidth: 140 },
  listWrap: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
});
