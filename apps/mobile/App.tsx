import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Monitoring } from './src/components/Monitoring';
import { ToastProvider } from './src/components/Toast';
import { installNotificationHandler } from './src/lib/notifications';
import { RootNavigator } from './src/navigation/RootNavigator';
import { AuthProvider } from './src/store/AuthContext';
import { CartProvider } from './src/store/CartContext';
import { RecentProvider } from './src/store/RecentContext';
import { SavedProvider } from './src/store/SavedContext';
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
          <Monitoring />
          <CartProvider>
            <SavedProvider>
              <RecentProvider>
                <SettingsProvider>
                <RootNavigator />
                <StatusBar style="dark" />
                </SettingsProvider>
              </RecentProvider>
            </SavedProvider>
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </SafeAreaProvider>
  );
}
