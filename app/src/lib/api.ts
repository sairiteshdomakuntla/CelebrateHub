import axios from "axios";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const rawBaseUrl =
  process.env.EXPO_PUBLIC_API_URL ||
  (__DEV__ ? "http://localhost:5000" : "http://54.252.247.23:5000");
// Ensure trailing /api or slashes are stripped so endpoints like /api/auth/login are never duplicated
export const BASE_URL = rawBaseUrl.replace(/\/api\/?$/, "").replace(/\/+$/, "");

/**
 * Base URL used for links shared with guests (WhatsApp, SMS, etc.).
 * Messaging apps such as WhatsApp don't turn bare-IP URLs (http://1.2.3.4:5000/...)
 * into tappable links, so when the API host is a raw IPv4 address we map it to the
 * equivalent sslip.io hostname (1-2-3-4.sslip.io resolves to 1.2.3.4).
 * Set EXPO_PUBLIC_WEB_URL once the server has a real domain.
 */
function toShareableUrl(url: string): string {
  return url.replace(
    /^(https?:\/\/)(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?=[:/]|$)/,
    "$1$2-$3-$4-$5.sslip.io"
  );
}

export const PUBLIC_WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL || toShareableUrl(BASE_URL)).replace(
  /\/+$/,
  ""
);

// ─── Token storage (secure on device, localStorage fallback on web) ──────────

const TOKEN_KEY = "ch_access_token";
const REFRESH_KEY = "ch_refresh_token";
const USER_KEY = "ch_user_profile";

export async function storeTokens(access: string, refresh: string) {
  if (Platform.OS === "web") {
    localStorage.setItem(TOKEN_KEY, access);
    localStorage.setItem(REFRESH_KEY, refresh);
  } else {
    await SecureStore.setItemAsync(TOKEN_KEY, access);
    await SecureStore.setItemAsync(REFRESH_KEY, refresh);
  }
}

export async function getAccessToken(): Promise<string | null> {
  if (Platform.OS === "web") return localStorage.getItem(TOKEN_KEY);
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function getRefreshToken(): Promise<string | null> {
  if (Platform.OS === "web") return localStorage.getItem(REFRESH_KEY);
  return SecureStore.getItemAsync(REFRESH_KEY);
}

export async function clearTokens() {
  if (Platform.OS === "web") {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_KEY);
  } else {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    await SecureStore.deleteItemAsync(REFRESH_KEY);
  }
}

// ─── Persisted user profile (restores role instantly on cold boot) ───────────
// Tokens alone can't tell us the role, so the last known profile is cached.
// Screens re-validate with GET /me and overwrite it on every successful fetch.

export async function storeUserProfile(user: unknown) {
  const raw = JSON.stringify(user);
  if (Platform.OS === "web") {
    localStorage.setItem(USER_KEY, raw);
  } else {
    await SecureStore.setItemAsync(USER_KEY, raw);
  }
}

export async function getStoredUserProfile<T>(): Promise<T | null> {
  try {
    const raw =
      Platform.OS === "web"
        ? localStorage.getItem(USER_KEY)
        : await SecureStore.getItemAsync(USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as T;
    if (!parsed || typeof parsed !== "object" || !(parsed as any).role) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function clearStoredUserProfile() {
  if (Platform.OS === "web") {
    localStorage.removeItem(USER_KEY);
  } else {
    await SecureStore.deleteItemAsync(USER_KEY);
  }
}

// ─── Axios instance ──────────────────────────────────────────────────────────

export const api = axios.create({
  baseURL: BASE_URL,
  timeout: 65_000,
  headers: { "Content-Type": "application/json" },
});

// Inject access token on every request
api.interceptors.request.use(async (config) => {
  const token = await getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Auto-refresh on 401
let isRefreshing = false;
let waitQueue: { resolve: (token: string) => void; reject: (err: unknown) => void }[] = [];

// The auth store registers here so it can sign the user out when the session
// can no longer be refreshed (expired, revoked or account suspended).
let onSessionExpired: (() => void) | null = null;
export function setSessionExpiredHandler(handler: (() => void) | null) {
  onSessionExpired = handler;
}

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && original && !original._retry) {
      original._retry = true;

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          waitQueue.push({
            resolve: (token) => {
              original.headers.Authorization = `Bearer ${token}`;
              resolve(api(original));
            },
            reject,
          });
        });
      }

      isRefreshing = true;
      try {
        const rt = await getRefreshToken();
        if (!rt) throw Object.assign(new Error("No refresh token"), { sessionEnded: true });

        let data;
        try {
          ({ data } = await axios.post(`${BASE_URL}/api/auth/refresh`, { refreshToken: rt }, { timeout: 30_000 }));
        } catch (refreshErr: any) {
          const status = refreshErr?.response?.status;
          // 400/401/403 = the server rejected the session. Anything else (offline,
          // timeout, 5xx, rate limit) is temporary — keep the user signed in.
          if (status === 400 || status === 401 || status === 403) {
            refreshErr.sessionEnded = true;
          }
          throw refreshErr;
        }

        const { accessToken, refreshToken } = data.data;
        await storeTokens(accessToken, refreshToken);

        waitQueue.forEach((p) => p.resolve(accessToken));
        waitQueue = [];

        original.headers.Authorization = `Bearer ${accessToken}`;
        return api(original);
      } catch (refreshErr: any) {
        waitQueue.forEach((p) => p.reject(error));
        waitQueue = [];
        if (refreshErr?.sessionEnded) {
          await clearTokens();
          onSessionExpired?.();
        }
        return Promise.reject(error);
      } finally {
        isRefreshing = false;
      }
    }
    return Promise.reject(error);
  }
);

export default api;
