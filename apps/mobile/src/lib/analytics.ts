import PostHog from 'posthog-react-native';

const TOKEN = process.env.EXPO_PUBLIC_POSTHOG_PROJECT_TOKEN ?? '';
const HOST = process.env.EXPO_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com';

let client: PostHog | null = null;

export function analyticsEnabled(): boolean {
  return TOKEN.length > 0;
}

/**
 * Starts PostHog once. Screens and product events are captured explicitly;
 * screen autocapture and session replay stay off so shop data is not collected
 * by accident.
 */
export function startAnalytics(): void {
  if (client || !analyticsEnabled()) return;
  client = new PostHog(TOKEN, {
    host: HOST,
    captureAppLifecycleEvents: true,
    enableSessionReplay: false,
  });
}

type Props = Record<string, string | number | boolean | null>;

export function capture(event: string, props?: Props): void {
  client?.capture(event, props);
}

export function screenView(name: string, props?: Props): void {
  client?.screen(name, props);
}

/** Identifies the shop by id only — never send names, phones or addresses. */
export function identifyRetailer(retailerId: string, props?: Props): void {
  client?.identify(retailerId, props);
}

export function resetAnalytics(): void {
  client?.reset();
}
