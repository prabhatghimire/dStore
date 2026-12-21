import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AppShell } from '@/components/AppShell';
import { Monitoring } from '@/components/Monitoring';
import { ToastProvider } from '@/components/Toast';
import { AuthProvider } from '@/lib/auth';
import { CartProvider } from '@/store/CartContext';
import { RecentProvider } from '@/store/RecentContext';
import { SavedProvider } from '@/store/SavedContext';
import { SettingsProvider } from '@/store/SettingsContext';

export const metadata: Metadata = {
  title: 'dStore Retailer',
  description: 'Order wholesale stock, track deliveries and keep an eye on your khata.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ToastProvider>
          <AuthProvider>
            <CartProvider>
              <SavedProvider>
                <RecentProvider>
                  <SettingsProvider>
                    <Monitoring />
                    <AppShell>{children}</AppShell>
                  </SettingsProvider>
                </RecentProvider>
              </SavedProvider>
            </CartProvider>
          </AuthProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
