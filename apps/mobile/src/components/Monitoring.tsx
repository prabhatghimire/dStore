import { useEffect } from 'react';
import { identifyRetailer, resetAnalytics, startAnalytics } from '../lib/analytics';
import { useAuth } from '../store/AuthContext';

/** Keeps the PostHog identity in sync with the retailer session. */
export function Monitoring() {
  const { status, retailer } = useAuth();

  useEffect(() => {
    startAnalytics();
  }, []);

  useEffect(() => {
    if (status === 'signedIn' && retailer) {
      identifyRetailer(retailer.id, { role: 'RETAILER', shop_status: retailer.status });
    } else if (status === 'signedOut') {
      resetAnalytics();
    }
  }, [status, retailer]);

  return null;
}
