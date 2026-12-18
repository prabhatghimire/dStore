import { Platform, Retailer, User } from '../types';
import { api, apiRequest } from './client';

export interface OtpRequestResponse {
  sent: boolean;
  /** Only returned by the API outside production (development convenience code). */
  devCode?: string;
}

export interface VerifyOtpResponse {
  token: string;
  retailer: Retailer;
}

export interface RegisterPayload {
  phone: string;
  name: string;
  shopName: string;
  address?: string;
  area?: string;
}

export interface RegisterResponse {
  status: 'PENDING';
  message: string;
}

export interface MeResponse {
  user: User;
  retailer: Retailer | null;
}

export interface UpdateProfilePayload {
  shopName?: string;
  address?: string;
  area?: string;
}

/** Step 1 of sign in: ask the API to send a 6-digit code to an approved retailer. */
export function requestOtp(phone: string): Promise<OtpRequestResponse> {
  return apiRequest<OtpRequestResponse>('/auth/otp/request', {
    method: 'POST',
    body: { phone },
    auth: false,
  });
}

/** Step 2 of sign in: exchange phone + code for a 7-day retailer token. */
export function verifyOtp(phone: string, code: string): Promise<VerifyOtpResponse> {
  return apiRequest<VerifyOtpResponse>('/auth/otp/verify', {
    method: 'POST',
    body: { phone, code },
    auth: false,
  });
}

/** Request a new retailer account (lands in PENDING until the office approves it). */
export function registerRetailer(payload: RegisterPayload): Promise<RegisterResponse> {
  return apiRequest<RegisterResponse>('/auth/register', {
    method: 'POST',
    body: payload,
    auth: false,
  });
}

/** Validate the stored token and load the current user + retailer status. */
export function fetchMe(): Promise<MeResponse> {
  return api.get<MeResponse>('/auth/me');
}

/** Full shop profile with order stats (includes credit figures). */
export function fetchProfile(): Promise<Retailer> {
  return api.get<Retailer>('/me/profile');
}

/** Shop name, address and area are self-service; PAN/VAT and limits are office-controlled. */
export function updateProfile(payload: UpdateProfilePayload): Promise<Retailer> {
  return api.patch<Retailer>('/me/profile', payload);
}

/** Register a push token for Phase 2 notifications (no-op cost, safe to retry). */
export function saveDeviceToken(token: string, platform: Platform): Promise<{ ok: boolean }> {
  return api.post<{ ok: boolean }>('/auth/device-token', { token, platform });
}
