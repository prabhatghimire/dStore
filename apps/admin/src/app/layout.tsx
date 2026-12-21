import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AuthProvider } from '@/lib/auth';
import { Monitoring } from '@/components/Monitoring';
import { ToastProvider } from '@/components/Toast';

export const metadata: Metadata = {
  title: 'dStore Admin',
  description: 'dStore wholesaler admin panel — orders, catalog, retailers and khata.',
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
            <Monitoring />
            {children}
          </AuthProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
