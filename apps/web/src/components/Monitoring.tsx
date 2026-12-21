'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '@/lib/auth';
import { capture, identifyRetailer, resetAnalytics, startAnalytics } from '@/lib/analytics';

/**
 * PostHog wiring: starts the client, captures a pageview per route and keeps
 * the anonymous/identified state in sync with the retailer session.
 */
export function Monitoring() {
  const pathname = usePathname();
  const { status, retailer } = useAuth();

  useEffect(() => {
    startAnalytics();
  }, []);

  useEffect(() => {
    capture('$pageview', { path: pathname });
  }, [pathname]);

  useEffect(() => {
    if (status === 'signedIn' && retailer) {
      identifyRetailer(retailer.id, { role: 'RETAILER', shop_status: retailer.status });
    } else if (status === 'signedOut') {
      resetAnalytics();
    }
  }, [status, retailer]);

  return null;
}
