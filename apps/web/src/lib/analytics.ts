'use client';

import posthog from 'posthog-js';

const TOKEN = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN ?? '';
const HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com';

let started = false;

export function analyticsEnabled(): boolean {
  return TOKEN.length > 0;
}

/**
 * Initialises PostHog once in the browser. Pageviews, identity and product
 * events are captured explicitly from `Monitoring` and the screens; element
 * autocapture and session recording stay off so shop data is not collected by
 * accident.
 */
export function startAnalytics(): void {
  if (started || !analyticsEnabled() || typeof window === 'undefined') return;
  posthog.init(TOKEN, {
    api_host: HOST,
    capture_pageview: false,
    capture_pageleave: true,
    autocapture: false,
    person_profiles: 'identified_only',
    disable_session_recording: true,
    persistence: 'localStorage',
  });
  started = true;
}

type Props = Record<string, string | number | boolean | null>;

export function capture(event: string, props?: Props): void {
  if (!started) return;
  posthog.capture(event, props);
}

/** Identifies the shop by id only — never send names, phones or addresses. */
export function identifyRetailer(retailerId: string, props?: Props): void {
  if (!started) return;
  posthog.identify(retailerId, props);
}

export function resetAnalytics(): void {
  if (!started) return;
  posthog.reset();
}
