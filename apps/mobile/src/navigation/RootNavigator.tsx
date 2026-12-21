import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  DefaultTheme,
  NavigationContainer,
  Theme,
  useNavigationContainerRef,
  type ParamListBase,
} from '@react-navigation/native';
import { createNativeStackNavigator, NativeStackNavigationOptions } from '@react-navigation/native-stack';
import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, type IconName } from '../components/ui';
import { AccountScreen } from '../screens/AccountScreen';
import { CartScreen } from '../screens/CartScreen';
import { CatalogScreen } from '../screens/CatalogScreen';
import { CheckoutScreen } from '../screens/CheckoutScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { KhataScreen } from '../screens/KhataScreen';
import { OrderDetailScreen } from '../screens/OrderDetailScreen';
import { OrderPlacedScreen } from '../screens/OrderPlacedScreen';
import { OrdersScreen } from '../screens/OrdersScreen';
import { ProductDetailScreen } from '../screens/ProductDetailScreen';
import { NotificationsScreen } from '../screens/NotificationsScreen';
import { QuickOrderScreen } from '../screens/QuickOrderScreen';
import { AccountStatusScreen } from '../screens/auth/AccountStatusScreen';
import { OtpScreen } from '../screens/auth/OtpScreen';
import { RegisterScreen } from '../screens/auth/RegisterScreen';
import { SignInScreen } from '../screens/auth/SignInScreen';
import { WelcomeScreen } from '../screens/auth/WelcomeScreen';
import { screenView } from '../lib/analytics';
import { useAuth } from '../store/AuthContext';
import { useCart } from '../store/CartContext';
import { colors, radius, spacing, type } from '../theme';
import { AuthStackParamList, ShopStackParamList, TabParamList } from './types';

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const HomeStack = createNativeStackNavigator<ShopStackParamList>();
const OrdersStack = createNativeStackNavigator<ShopStackParamList>();
const CartStack = createNativeStackNavigator<ShopStackParamList>();
const Tabs = createBottomTabNavigator<TabParamList>();

const navTheme: Theme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.blue,
    background: colors.bg,
    card: colors.card,
    text: colors.ink,
    border: colors.border,
    notification: colors.blue,
  },
};

/** Shared native-stack header look: white bar, ink tint, no shadow, minimal back label. */
const stackScreenOptions: NativeStackNavigationOptions = {
  headerStyle: { backgroundColor: colors.card },
  headerTintColor: colors.ink,
  headerTitleStyle: { fontWeight: '700', fontSize: 16, color: colors.ink },
  headerShadowVisible: false,
  headerBackButtonDisplayMode: 'minimal',
  contentStyle: { backgroundColor: colors.bg },
};

const orderPlacedOptions: NativeStackNavigationOptions = {
  title: 'Order placed',
  headerBackVisible: false,
  gestureEnabled: false,
};

const detailOptions: NativeStackNavigationOptions = { title: 'Order details' };
const productOptions: NativeStackNavigationOptions = { title: 'Product' };
const catalogOptions: NativeStackNavigationOptions = { title: 'Catalogue' };
const checkoutOptions: NativeStackNavigationOptions = { title: 'Checkout' };

function AuthNavigator() {
  return (
    <AuthStack.Navigator screenOptions={stackScreenOptions}>
      <AuthStack.Screen name="Welcome" component={WelcomeScreen} options={{ headerShown: false }} />
      <AuthStack.Screen name="Register" component={RegisterScreen} options={{ title: 'Request an account' }} />
      <AuthStack.Screen name="SignIn" component={SignInScreen} options={{ title: 'Sign in' }} />
      <AuthStack.Screen name="Otp" component={OtpScreen} options={{ title: 'Verify your number' }} />
    </AuthStack.Navigator>
  );
}

function HomeStackNavigator() {
  return (
    <HomeStack.Navigator screenOptions={stackScreenOptions}>
      <HomeStack.Screen name="Root" component={HomeScreen} options={{ headerShown: false }} />
      <HomeStack.Screen name="Catalog" component={CatalogScreen} options={catalogOptions} />
      <HomeStack.Screen name="ProductDetail" component={ProductDetailScreen} options={productOptions} />
      <HomeStack.Screen name="QuickOrder" component={QuickOrderScreen} options={{ title: 'Quick order' }} />
      <HomeStack.Screen name="Notifications" component={NotificationsScreen} options={{ title: 'Notifications' }} />
      <HomeStack.Screen name="Checkout" component={CheckoutScreen} options={checkoutOptions} />
      <HomeStack.Screen name="OrderPlaced" component={OrderPlacedScreen} options={orderPlacedOptions} />
      <HomeStack.Screen name="OrderDetail" component={OrderDetailScreen} options={detailOptions} />
    </HomeStack.Navigator>
  );
}

function OrdersStackNavigator() {
  return (
    <OrdersStack.Navigator screenOptions={stackScreenOptions}>
      <OrdersStack.Screen name="Root" component={OrdersScreen} options={{ headerShown: false }} />
      <OrdersStack.Screen name="OrderDetail" component={OrderDetailScreen} options={detailOptions} />
      <OrdersStack.Screen name="OrderPlaced" component={OrderPlacedScreen} options={orderPlacedOptions} />
    </OrdersStack.Navigator>
  );
}

function CartStackNavigator() {
  return (
    <CartStack.Navigator screenOptions={stackScreenOptions}>
      <CartStack.Screen name="Root" component={CartScreen} options={{ headerShown: false }} />
      <CartStack.Screen name="Checkout" component={CheckoutScreen} options={checkoutOptions} />
      <CartStack.Screen name="OrderPlaced" component={OrderPlacedScreen} options={orderPlacedOptions} />
      <CartStack.Screen name="OrderDetail" component={OrderDetailScreen} options={detailOptions} />
      <CartStack.Screen name="ProductDetail" component={ProductDetailScreen} options={productOptions} />
    </CartStack.Navigator>
  );
}

const TAB_ICONS: Record<keyof TabParamList, { active: IconName; inactive: IconName }> = {
  HomeTab: { active: 'home', inactive: 'home-outline' },
  OrdersTab: { active: 'receipt', inactive: 'receipt-outline' },
  CartTab: { active: 'cart', inactive: 'cart-outline' },
  KhataTab: { active: 'book', inactive: 'book-outline' },
  AccountTab: { active: 'person-circle', inactive: 'person-circle-outline' },
};

function MainTabs() {
  const { lineCount } = useCart();
  return (
    <Tabs.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.navy,
        tabBarInactiveTintColor: colors.grey,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          borderTopWidth: StyleSheet.hairlineWidth,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarIcon: ({ focused, color, size }) => {
          const icons = TAB_ICONS[route.name];
          return <Ionicons name={focused ? icons.active : icons.inactive} size={size} color={color} />;
        },
      })}
    >
      <Tabs.Screen name="HomeTab" component={HomeStackNavigator} options={{ title: 'Home' }} />
      <Tabs.Screen name="OrdersTab" component={OrdersStackNavigator} options={{ title: 'Orders' }} />
      <Tabs.Screen
        name="CartTab"
        component={CartStackNavigator}
        options={{
          title: 'Cart',
          tabBarBadge: lineCount > 0 ? (lineCount > 99 ? '99+' : lineCount) : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.blue, color: colors.white, fontSize: 10, fontWeight: '700' },
          tabBarAccessibilityLabel: lineCount > 0 ? `Cart, ${lineCount} ${lineCount === 1 ? 'product' : 'products'}` : 'Cart',
        }}
      />
      <Tabs.Screen name="KhataTab" component={KhataScreen} options={{ title: 'Khata' }} />
      <Tabs.Screen name="AccountTab" component={AccountScreen} options={{ title: 'Account' }} />
    </Tabs.Navigator>
  );
}

function BootSplash() {
  return (
    <SafeAreaView style={styles.splash} edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.logo}>
        <Text style={styles.logoText}>d</Text>
      </View>
      <Text style={styles.brand}>dStore</Text>
      <Text style={styles.brandCaption}>Retailer ordering</Text>
      <ActivityIndicator color={colors.blue} style={{ marginTop: spacing.xxl }} />
      <Text style={[type.caption, { marginTop: spacing.md, color: '#B9C8E0' }]}>Checking your session…</Text>
    </SafeAreaView>
  );
}

function OfflineGate() {
  const { error, retryBootstrap, signOut } = useAuth();
  const [retrying, setRetrying] = React.useState(false);

  const handleRetry = async () => {
    if (retrying) return;
    setRetrying(true);
    try {
      await retryBootstrap();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <SafeAreaView style={styles.gate} edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.gateContent}>
        <View style={styles.gateIcon}>
          <Ionicons name="cloud-offline-outline" size={36} color={colors.navy} />
        </View>
        <Text style={styles.gateTitle}>Can&apos;t reach dStore</Text>
        <Text style={styles.gateMessage}>
          Check your internet connection and try again. Your cart is saved on this phone and will be here when you are
          back online.
        </Text>
        {error ? <Text style={styles.gateDetail}>{error}</Text> : null}
        <Button
          title={retrying ? 'Trying again…' : 'Try again'}
          size="lg"
          fullWidth
          icon="refresh"
          loading={retrying}
          disabled={retrying}
          onPress={() => {
            void handleRetry();
          }}
          style={{ marginTop: spacing.xl }}
        />
        <Button
          title="Sign in with another number"
          variant="ghost"
          size="lg"
          fullWidth
          disabled={retrying}
          onPress={() => {
            void signOut();
          }}
          style={{ marginTop: spacing.sm }}
        />
      </View>
    </SafeAreaView>
  );
}

export function RootNavigator() {
  const { status } = useAuth();
  const navigationRef = useNavigationContainerRef<ParamListBase>();

  const trackScreen = React.useCallback(() => {
    const route = navigationRef.getCurrentRoute();
    if (route) screenView(route.name);
  }, [navigationRef]);

  if (status === 'bootstrapping') return <BootSplash />;
  if (status === 'offline') return <OfflineGate />;
  if (status === 'pending' || status === 'suspended') return <AccountStatusScreen />;

  return (
    <NavigationContainer ref={navigationRef} theme={navTheme} onReady={trackScreen} onStateChange={trackScreen}>
      {status === 'signedIn' ? <MainTabs /> : <AuthNavigator />}
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xxl,
  },
  logo: {
    width: 68,
    height: 68,
    borderRadius: 20,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: { color: colors.navy, fontSize: 40, lineHeight: 46, fontWeight: '800' },
  brand: { color: colors.white, fontSize: 28, lineHeight: 34, fontWeight: '800', marginTop: spacing.md },
  brandCaption: { color: '#C9D6EA', fontSize: 13, lineHeight: 18, fontWeight: '600', marginTop: 2 },
  gate: { flex: 1, backgroundColor: colors.bg },
  gateContent: { flex: 1, justifyContent: 'center', paddingHorizontal: spacing.xxl },
  gateIcon: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: colors.navySoft,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  gateTitle: { ...type.title, fontSize: 22, textAlign: 'center', marginTop: spacing.xl },
  gateMessage: { ...type.body, color: colors.grey, textAlign: 'center', marginTop: spacing.sm },
  gateDetail: {
    ...type.caption,
    color: colors.red,
    textAlign: 'center',
    marginTop: spacing.md,
    backgroundColor: colors.redSoft,
    borderRadius: radius.card,
    padding: spacing.md,
    overflow: 'hidden',
  },
});
