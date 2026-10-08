import { useSyncExternalStore } from "react";
import {
  clearSession, getAccessToken, getAuthSnapshot, publishAuth,
  readSavedSession, saveSession, subscribeAuth,
} from "../auth/session";
import { ApiError, getCurrentUser, getWebSession, loginUser, logoutUser, registerUser } from "../api/client";
import { USE_WEB_COOKIE } from "../config";
import { disconnectWebPush } from "../notifications/web-push";

let initializing: Promise<void> | null = null;
export function initializeAuth(): Promise<void> {
  if (initializing) return initializing;
  publishAuth({ session: null, ready: false, error: "" });
  initializing = (async () => {
    try {
      const saved = await readSavedSession();
      if (USE_WEB_COOKIE) {
        await saveSession(await getWebSession());
        return;
      }
      if (!saved) { publishAuth({ session: null, ready: true, error: "" }); return; }
      const user = await getCurrentUser(saved.access_token);
      if (user.id !== saved.user.id) { await clearSession(); return; }
      await saveSession({ ...saved, user });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await clearSession().catch(() => {});
      } else {
        publishAuth({ session: null, ready: true,
          error: "Kayıtlı oturum doğrulanamadı. Bağlantını kontrol edip tekrar dene." });
      }
    }
  })().finally(() => { initializing = null; });
  return initializing;
}

async function signIn(email: string, password: string, register = false) {
  const result = register
    ? await registerUser(email, password)
    : await loginUser(email, password);
  try { await saveSession(result); }
  catch {
    await logoutUser(result.access_token).catch(() => {});
    throw new Error("Oturum cihazda saklanamadı. Tarayıcı/cihaz depolama izinlerini kontrol et.");
  }
  return result.user;
}

async function signOut() {
  if (USE_WEB_COOKIE) await disconnectWebPush();
  const token = getAccessToken();
  if (USE_WEB_COOKIE || token) {
    try { await logoutUser(token ?? ""); }
    catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) throw error;
    }
  }
  await clearSession();
}

export function useAuth() {
  const state = useSyncExternalStore(subscribeAuth, getAuthSnapshot, getAuthSnapshot);
  return { ...state, user: state.session?.user ?? null, signIn, signOut };
}
