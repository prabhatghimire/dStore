import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { saveDeviceToken } from '../api/auth';
import { Platform as ApiPlatform } from '../types';

const CHANNEL_ID = 'orders';

let handlerInstalled = false;
let lastPostedToken: string | null = null;

/** Show order updates as banners while the app is open. */
export function installNotificationHandler(): void {
  if (handlerInstalled || Platform.OS === 'web') return;
  handlerInstalled = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

function expoProjectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  const id = extra?.eas?.projectId;
  return typeof id === 'string' && id.length > 0 ? id : undefined;
}

function toApiPlatform(): ApiPlatform {
  if (Platform.OS === 'ios') return 'IOS';
  if (Platform.OS === 'android') return 'ANDROID';
  return 'WEB';
}

/**
 * Obtain the Expo push token and register it with the API after sign in.
 * Sending is a Phase 2 feature; this makes sure every signed-in device is on file.
 * Failures are swallowed — notifications must never block the shopkeeper.
 */
export async function registerDeviceForPush(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    if (!Device.isDevice) return;

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'Order updates',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    let permissions = await Notifications.getPermissionsAsync();
    if (!permissions.granted && permissions.canAskAgain) {
      permissions = await Notifications.requestPermissionsAsync();
    }
    if (!permissions.granted) return;

    const projectId = expoProjectId();
    if (!projectId) return; // No EAS project linked yet (placeholder app.json).

    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    if (!token || token === lastPostedToken) return;

    await saveDeviceToken(token, toApiPlatform());
    lastPostedToken = token;
  } catch {
    // Expo Go on Android cannot fetch push tokens; ignore and retry next sign in.
  }
}

/** Test seam — lets a fresh sign in re-post the token. */
export function resetPushRegistration(): void {
  lastPostedToken = null;
}
