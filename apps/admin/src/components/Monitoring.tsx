'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '@/lib/auth';
import { capture, identifyStaff, resetAnalytics, startAnalytics } from '@/lib/analytics';

/**
 * PostHog wiring for the admin panel: starts the client, captures a pageview
 * per route and keeps the anonymous/identified state in sync with the session.
 */
export function Monitoring() {
  const pathname = usePathname();
  const { user, ready } = useAuth();

  useEffect(() => {
    startAnalytics();
  }, []);

  useEffect(() => {
    capture('$pageview', { path: pathname });
  }, [pathname]);

  useEffect(() => {
    if (!ready) return;
    if (user) identifyStaff(user.id, { role: user.role });
    else resetAnalytics();
  }, [ready, user]);

  return null;
}
