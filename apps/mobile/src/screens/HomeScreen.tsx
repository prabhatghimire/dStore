import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { listCategories, listProducts } from '../api/catalog';
import { errorMessage } from '../api/client';
import { getKhata } from '../api/khata';
import { listNotifications } from '../api/notifications';
import { CartHeaderButton } from '../components/CartHeaderButton';
import { NotificationsHeaderButton } from '../components/NotificationsHeaderButton';
import { ProductCard } from '../components/ProductCard';
import { ProductImage } from '../components/ProductImage';
import { useToast } from '../components/Toast';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Notice,
  Screen,
  SectionHeader,
  type IconName,
} from '../components/ui';
import { useBuyAgain } from '../hooks/useBuyAgain';
import { useRecent } from '../store/RecentContext';
import { formatDate, formatNpr } from '../lib/format';
import { stockInfo } from '../lib/products';
import { ShopStackParamList } from '../navigation/types';
import { useTabs } from '../navigation/useTabs';
import { useAuth } from '../store/AuthContext';
import { useCart } from '../store/CartContext';
import { useSettings } from '../store/SettingsContext';
import { cardBase, colors, radius, spacing, TOUCH, type } from '../theme';
import { Category, KhataStatement, Product } from '../types';
import { SafeAreaView } from 'react-native-safe-area-context';

type Props = NativeStackScreenProps<ShopStackParamList, 'Root'>;

const CATEGORY_ICONS: IconName[] = [
  'basket-outline',
  'cafe-outline',
  'water-outline',
  'nutrition-outline',
  'home-outline',
  'cart-outline',
  'pricetag-outline',
  'layers-outline',
];

export function HomeScreen({ navigation }: Props) {
  const { retailer } = useAuth();
  const { settings, refresh: refreshSettings } = useSettings();
  const cart = useCart();
  const buyAgain = useBuyAgain();
  const recent = useRecent();
  const tabs = useTabs();
  const { showToast } = useToast();

  const [categories, setCategories] = useState<Category[]>([]);
  const [featured, setFeatured] = useState<Product[]>([]);
  const [khata, setKhata] = useState<KhataStatement | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [unread, setUnread] = useState(0);

  const load = useCallback(
    async (mode: 'initial' | 'refresh' | 'silent') => {
      if (mode === 'initial') setLoading(true);
      if (mode === 'refresh') setRefreshing(true);
      if (mode !== 'refresh') setError(null);
      try {
        const [cats, prods, khataRes] = await Promise.all([
          listCategories(),
          listProducts({ featured: true, take: 8 }),
          getKhata({ take: 1 }).catch(() => null),
        ]);
        setCategories(cats.items);
        setFeatured(prods.items);
        setKhata(khataRes);
        cart.syncProducts(prods.items);
        setError(null);
        setLoadedOnce(true);
      } catch (err) {
        if (mode === 'refresh') {
          setError(errorMessage(err));
        } else if (!loadedOnce) {
          setError(errorMessage(err));
        } else {
          setError(errorMessage(err));
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    // cart is stable (memoised provider value); loadedOnce only guards the initial error text.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    void load('initial');
  }, [load]);

  // Keep the bell badge fresh when the shop returns to Home.
  useFocusEffect(
    useCallback(() => {
      listNotifications({ take: 1 })
        .then((res) => setUnread(res.unread))
        .catch(() => undefined);
    }, []),
  );

  const handleRefresh = async () => {
    await Promise.all([load('refresh'), refreshSettings()]);
  };

  const lowStock = featured.filter((p) => stockInfo(p).level === 'low');
  const available = khata ? khata.availableCredit : retailer ? Math.max(0, retailer.creditLimit - retailer.outstanding) : 0;
  const balance = khata ? khata.balance : retailer?.outstanding ?? 0;
  const shopName = retailer?.shopName ?? 'your shop';

  const openCatalog = (params: ShopStackParamList['Catalog'] = {}) => {
    navigation.navigate('Catalog', params);
  };

  const openProduct = (productId: string) => {
    navigation.navigate('ProductDetail', { productId });
  };

  if (loading && !loadedOnce) {
    return (
      <Screen scroll={false} edges={['left', 'right']}>
        <LoadingState label="Loading your store…" />
      </Screen>
    );
  }

  if (error && !loadedOnce) {
    return (
      <Screen scroll={false} edges={['left', 'right']}>
        <ErrorState message={error} onRetry={() => load('initial')} title="Couldn't load the store" />
      </Screen>
    );
  }

  const catalogEmpty = categories.length === 0 && featured.length === 0;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.blue}
            colors={[colors.blue]}
            progressBackgroundColor={colors.card}
          />
        }
      >
        {/* Top bar */}
        <View style={styles.topBar}>
          <View style={{ flex: 1, marginRight: spacing.md }}>
            <Text style={styles.kicker}>Retailer store</Text>
            <Text style={type.title} numberOfLines={1} accessibilityRole="header">
              {shopName}
            </Text>
            <Text style={type.caption} numberOfLines={1}>
              {formatDate(new Date())}
            </Text>
          </View>
          <Pressable
            onPress={() => tabs?.navigate('KhataTab')}
            accessibilityRole="button"
            accessibilityLabel="Open khata"
            style={styles.khataChip}
          >
            <Ionicons name="book-outline" size={16} color={colors.navy} />
            <View style={{ marginLeft: 6 }}>
              <Text style={styles.khataChipLabel}>Khata due</Text>
              <Text style={styles.khataChipValue}>{formatNpr(Math.max(0, balance))}</Text>
            </View>
          </Pressable>
          <NotificationsHeaderButton unread={unread} onPress={() => navigation.navigate('Notifications')} />
          <CartHeaderButton onPress={() => tabs?.navigate('CartTab')} />
        </View>

        <View style={styles.body}>
          {error ? (
            <Notice
              tone="error"
              message={error}
              actionLabel="Retry"
              onAction={handleRefresh}
              onDismiss={() => setError(null)}
              style={{ marginBottom: spacing.md }}
            />
          ) : null}

          {settings.storeNotice.trim() ? (
            <Notice
              tone="warn"
              icon="megaphone-outline"
              title="Notice from the office"
              message={settings.storeNotice.trim()}
              style={{ marginBottom: spacing.md }}
            />
          ) : null}

          {/* Search entry */}
          <Pressable
            onPress={() => openCatalog({ focusSearch: true })}
            accessibilityRole="search"
            accessibilityLabel="Search products"
            style={({ pressed }) => [styles.searchBox, pressed && { backgroundColor: colors.surface }]}
          >
            <Ionicons name="search-outline" size={20} color={colors.grey} />
            <Text style={styles.searchText}>Search products, brands…</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.grey} />
          </Pressable>

          <Pressable
            onPress={() => navigation.navigate('QuickOrder')}
            accessibilityRole="button"
            accessibilityLabel="Quick order by product code"
            style={({ pressed }) => [styles.quickOrder, pressed && { opacity: 0.85 }]}
          >
            <Ionicons name="barcode-outline" size={16} color={colors.blue} />
            <Text style={styles.quickOrderText}>Quick order by product code</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.grey} />
          </Pressable>

          {/* Credit hint */}
          <Card style={styles.creditCard} onPress={() => tabs?.navigate('KhataTab')} accessibilityLabel="Khata credit summary">
            <View style={styles.creditTop}>
              <View style={styles.creditIcon}>
                <Ionicons name="card-outline" size={20} color={colors.white} />
              </View>
              <View style={{ flex: 1, marginLeft: spacing.md }}>
                <Text style={styles.creditLabel}>Credit available</Text>
                <Text style={styles.creditValue}>{formatNpr(Math.max(0, available))}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#B9C7DE" />
            </View>
            <View style={styles.creditMetaRow}>
              <Text style={styles.creditMeta}>
                Limit {formatNpr(khata ? khata.creditLimit : retailer?.creditLimit ?? 0)}
              </Text>
              <Text style={styles.creditMeta}>
                {khata && khata.pendingCredit > 0
                  ? `${formatNpr(khata.pendingCredit)} pending dispatch`
                  : `Due ${formatNpr(Math.max(0, balance))}`}
              </Text>
            </View>
          </Card>

          {buyAgain.items.length > 0 ? (
            <View style={{ marginBottom: spacing.xl }}>
              <SectionHeader title="Buy again" subtitle="From your last order" />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginHorizontal: -spacing.lg }}
                contentContainerStyle={{ paddingHorizontal: spacing.lg }}
              >
                {buyAgain.items.map(({ product }) => (
                  <View key={product.id} style={styles.buyAgainCard}>
                    <Pressable
                      onPress={() => openProduct(product.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`View ${product.name}`}
                      style={({ pressed }) => [pressed && { opacity: 0.85 }]}
                    >
                      <ProductImage uri={product.imageUrl} size={56} />
                      <Text style={styles.buyAgainName} numberOfLines={2}>
                        {product.name}
                      </Text>
                    </Pressable>
                    <Text style={styles.buyAgainPrice} numberOfLines={1}>
                      {formatNpr(product.price)}
                    </Text>
                    <Button
                      title="Add"
                      size="sm"
                      icon="add"
                      onPress={() => {
                        const result = cart.addItem(product, product.moq);
                        showToast(
                          result.ok ? `${product.name} added to cart.` : result.message ?? 'Could not add this product.',
                          result.ok ? 'success' : 'error',
                        );
                      }}
                      style={{ marginTop: spacing.xs }}
                    />
                  </View>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {catalogEmpty ? (
            <EmptyState
              icon="storefront-outline"
              title="Catalogue is being stocked"
              message="Products will appear here as soon as the office publishes them. Pull down to refresh."
            />
          ) : (
            <>
              {lowStock.length > 0 ? (
                <Notice
                  tone="warn"
                  icon="hourglass-outline"
                  message={`Running low: ${lowStock
                    .slice(0, 3)
                    .map((p) => p.name)
                    .join(', ')}${lowStock.length > 3 ? ' and more' : ''}. Order soon while stock lasts.`}
                  style={{ marginBottom: spacing.lg }}
                />
              ) : null}

              {/* Categories */}
              {categories.length > 0 ? (
                <>
                  <SectionHeader
                    title="Shop by category"
                    actionLabel="See all"
                    onAction={() => openCatalog({ title: 'All products' })}
                  />
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={{ marginHorizontal: -spacing.lg }}
                    contentContainerStyle={styles.categoryRow}
                  >
                    {categories.map((cat, index) => {
                      const icon = CATEGORY_ICONS[index % CATEGORY_ICONS.length];
                      return (
                        <Pressable
                          key={cat.id}
                          onPress={() => openCatalog({ categoryId: cat.id, title: cat.name })}
                          accessibilityRole="button"
                          accessibilityLabel={`${cat.name}, ${cat.productCount} products`}
                          style={({ pressed }) => [styles.categoryTile, pressed && { backgroundColor: colors.surface }]}
                        >
                          <View style={styles.categoryIcon}>
                            <Ionicons name={icon} size={22} color={colors.blue} />
                          </View>
                          <Text style={styles.categoryName} numberOfLines={2}>
                            {cat.name}
                          </Text>
                          <Text style={type.caption}>{cat.productCount} items</Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </>
              ) : null}

              {/* Recently viewed */}
              {recent.items.length > 0 ? (
                <View style={{ marginTop: spacing.md }}>
                  <SectionHeader title="Recently viewed" subtitle="Pick up where you left off" />
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={{ marginHorizontal: -spacing.lg }}
                    contentContainerStyle={{ paddingHorizontal: spacing.lg }}
                  >
                    {recent.items.map((product) => (
                      <Pressable
                        key={product.id}
                        onPress={() => openProduct(product.id)}
                        accessibilityRole="button"
                        accessibilityLabel={`View ${product.name}`}
                        style={({ pressed }) => [styles.recentCard, pressed && { opacity: 0.85 }]}
                      >
                        <ProductImage uri={product.imageUrl} size={56} />
                        <Text style={styles.buyAgainName} numberOfLines={2}>
                          {product.name}
                        </Text>
                        <Text style={styles.buyAgainPrice} numberOfLines={1}>
                          {formatNpr(product.price)}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>
              ) : null}

              {/* Featured products */}
              {featured.length > 0 ? (
                <>
                  <SectionHeader
                    title="Featured for your shop"
                    subtitle="Popular picks from the office"
                    style={{ marginTop: spacing.md }}
                  />
                  {featured.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onPress={() => openProduct(product.id)}
                      onNotice={(msg) => showToast(msg, 'info')}
                    />
                  ))}
                </>
              ) : (
                <View style={{ marginTop: spacing.md }}>
                  <EmptyState
                    icon="pricetags-outline"
                    title="Browse the full catalogue"
                    message="See every product the office has available right now."
                    actionLabel="Open catalogue"
                    onAction={() => openCatalog({ title: 'All products' })}
                  />
                </View>
              )}

              {cart.lineCount > 0 ? (
                <Button
                  title={`View cart · ${cart.lineCount} ${cart.lineCount === 1 ? 'product' : 'products'}`}
                  variant="secondary"
                  size="lg"
                  fullWidth
                  icon="cart-outline"
                  onPress={() => tabs?.navigate('CartTab')}
                  style={{ marginTop: spacing.sm }}
                />
              ) : null}
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: spacing.xxxl },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    backgroundColor: colors.bg,
  },
  kicker: { ...type.captionStrong, color: colors.blue, textTransform: 'uppercase', letterSpacing: 0.6 },
  khataChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.navySoft,
    borderRadius: radius.button,
    paddingHorizontal: spacing.md,
    minHeight: TOUCH,
    marginRight: spacing.xs,
  },
  khataChipLabel: { ...type.caption, fontSize: 10, lineHeight: 12, color: colors.navy },
  khataChipValue: { fontSize: 13, lineHeight: 17, fontWeight: '700', color: colors.navy },
  body: { paddingHorizontal: spacing.lg },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: spacing.md,
    minHeight: 48,
    marginBottom: spacing.lg,
  },
  searchText: { ...type.body, color: colors.grey, flex: 1, marginLeft: spacing.sm },
  quickOrder: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 40,
    paddingHorizontal: spacing.md,
    marginTop: -spacing.sm,
    marginBottom: spacing.lg,
    borderRadius: radius.button,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  quickOrderText: { ...type.body, flex: 1, marginLeft: spacing.sm, color: colors.ink, fontWeight: '600' },
  creditCard: { backgroundColor: colors.navy, borderColor: colors.navy, padding: spacing.lg, marginBottom: spacing.xl },
  creditTop: { flexDirection: 'row', alignItems: 'center' },
  creditIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  creditLabel: { color: '#C9D6EA', fontSize: 12, lineHeight: 16, fontWeight: '600' },
  creditValue: { color: colors.white, fontSize: 22, lineHeight: 28, fontWeight: '700', marginTop: 1 },
  creditMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.18)',
  },
  creditMeta: { color: '#C9D6EA', fontSize: 12, lineHeight: 16, fontWeight: '500' },
  categoryRow: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xs },
  categoryTile: {
    ...cardBase,
    width: 118,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    marginRight: spacing.md,
    alignItems: 'center',
  },
  categoryIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.blueSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  categoryName: { ...type.bodyStrong, fontSize: 13, lineHeight: 18, textAlign: 'center' },
  buyAgainCard: {
    width: 132,
    marginRight: spacing.md,
    padding: spacing.sm,
    borderRadius: radius.card,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  buyAgainName: { ...type.bodyStrong, fontSize: 13, lineHeight: 17, marginTop: spacing.sm, minHeight: 34 },
  buyAgainPrice: { ...type.caption, marginTop: 2, color: colors.ink, fontWeight: '700' },
  recentCard: {
    width: 120,
    marginRight: spacing.md,
    padding: spacing.sm,
    borderRadius: radius.card,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
