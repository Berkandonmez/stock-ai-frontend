import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { API_BASE_URL } from "../config";

export type AuthUser = { id: number; email: string };
export type Session = {
  access_token: string;
  token_type: string;
  expires_at: string;
  user: AuthUser;
};
type Snapshot = { session: Session | null; ready: boolean; error: string };
const KEY = "stock_ai_session_v1";
let snapshot: Snapshot = { session: null, ready: false, error: "" };
const listeners = new Set<() => void>();
let writes = Promise.resolve();

export const getAuthSnapshot = () => snapshot;
export const getAccessToken = () => snapshot.session?.access_token ?? null;
export function subscribeAuth(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function publishAuth(next: Snapshot) {
  snapshot = next;
  listeners.forEach((listener) => listener());
}

function persist(session: Session | null): Promise<void> {
  const value = session ? JSON.stringify({ baseUrl: API_BASE_URL, session }) : null;
  const operation = writes.catch(() => {}).then(async () => {
    if (Platform.OS === "web") {
      if (typeof window === "undefined") return;
      if (value === null) window.sessionStorage.removeItem(KEY);
      else window.sessionStorage.setItem(KEY, value);
    } else if (value === null) {
      await SecureStore.deleteItemAsync(KEY);
    } else {
      await SecureStore.setItemAsync(KEY, value, {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      });
    }
  });
  writes = operation;
  return operation;
}

export function isValidSession(value: unknown): value is Session {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<Session>;
  return typeof item.access_token === "string"
    && /^[A-Za-z0-9_-]{43}$/.test(item.access_token)
    && item.token_type === "bearer"
    && typeof item.expires_at === "string"
    && Number.isFinite(Date.parse(item.expires_at))
    && !!item.user && Number.isSafeInteger(item.user.id) && item.user.id > 0
    && typeof item.user.email === "string";
}

export async function readSavedSession(): Promise<Session | null> {
  const value = Platform.OS === "web"
    ? (typeof window === "undefined" ? null : window.sessionStorage.getItem(KEY))
    : await SecureStore.getItemAsync(KEY);
  if (!value) return null;
  let stored;
  try { stored = JSON.parse(value); } catch { await persist(null); return null; }
  if (stored?.baseUrl !== API_BASE_URL || !isValidSession(stored?.session)
      || Date.parse(stored.session.expires_at) <= Date.now()) {
    await persist(null);
    return null;
  }
  return stored.session;
}

export async function saveSession(session: Session): Promise<void> {
  if (!isValidSession(session)) throw new Error("Sunucunun oturum yanıtı geçersiz.");
  await persist(session);
  publishAuth({ session, ready: true, error: "" });
}

export async function clearSession(): Promise<void> {
  publishAuth({ session: null, ready: true, error: "" });
  await persist(null);
}

export function invalidateToken(token: string): void {
  if (getAccessToken() !== token) return;
  void clearSession().catch(() => {
    // A delayed storage error belongs to the cleared session, not a newer login.
    if (getAccessToken() !== null) return;
    publishAuth({ session: null, ready: true, error: "Cihazdaki oturum kaydı temizlenemedi." });
  });
}
