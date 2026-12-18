import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastProvider } from './src/components/Toast';
import { installNotificationHandler } from './src/lib/notifications';
import { RootNavigator } from './src/navigation/RootNavigator';
import { AuthProvider } from './src/store/AuthContext';
import { CartProvider } from './src/store/CartContext';
import { SettingsProvider } from './src/store/SettingsContext';

// Show order-update notifications as banners while the app is open (no-op on web).
installNotificationHandler();

export default function App() {
  useEffect(() => {
    installNotificationHandler();
  }, []);

  return (
    <SafeAreaProvider>
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <SettingsProvider>
              <RootNavigator />
              <StatusBar style="dark" />
            </SettingsProvider>
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </SafeAreaProvider>
  );
}
