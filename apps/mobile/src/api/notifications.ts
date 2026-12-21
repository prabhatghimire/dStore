import { AppNotification, NotificationListResponse } from '../types';
import { api, buildQuery } from './client';

export function listNotifications(query: { take?: number; skip?: number } = {}): Promise<NotificationListResponse> {
  const qs = buildQuery({ take: query.take, skip: query.skip });
  return api.get<NotificationListResponse>(`/me/notifications${qs}`);
}

export function markNotificationRead(id: string): Promise<AppNotification> {
  return api.patch<AppNotification>(`/me/notifications/${id}/read`, {});
}

export function markAllNotificationsRead(): Promise<{ updated: number }> {
  return api.post<{ updated: number }>('/me/notifications/read-all', {});
}
