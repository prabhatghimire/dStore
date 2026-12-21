import { NavigatorScreenParams } from '@react-navigation/native';

/**
 * Every tab's stack shares this param list. Each stack registers its own root
 * screen under `Root` plus whichever pushed screens make sense from that tab.
 */
export type ShopStackParamList = {
  Root: undefined;
  Catalog: {
    categoryId?: string;
    initialSearch?: string;
    title?: string;
    featured?: boolean;
    focusSearch?: boolean;
  };
  ProductDetail: { productId: string };
  QuickOrder: undefined;
  Notifications: undefined;
  Checkout: undefined;
  OrderPlaced: { orderId: string; orderNo: string };
  OrderDetail: { orderId: string; orderNo?: string };
};

export type TabParamList = {
  HomeTab: NavigatorScreenParams<ShopStackParamList> | undefined;
  OrdersTab: NavigatorScreenParams<ShopStackParamList> | undefined;
  CartTab: NavigatorScreenParams<ShopStackParamList> | undefined;
  KhataTab: undefined;
  AccountTab: undefined;
};

export type AuthStackParamList = {
  Welcome: undefined;
  Register: undefined;
  SignIn: { notice?: string } | undefined;
  Otp: { phone: string; devCode?: string };
};
