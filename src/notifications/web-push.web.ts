import { getApp, getApps, initializeApp } from "firebase/app";
import { deleteToken, getMessaging, getToken, isSupported, onMessage } from "firebase/messaging";
import { registerDeviceToken, unregisterDeviceToken } from "../api/client";
import { getAuthSnapshot } from "../auth/session";
import { firebaseConfig, vapidKey } from "./firebase-config";

type State = { busy: boolean; enabled: boolean; message: string };
const initial: State = { busy: false, enabled: false, message: "Telefon bildirimleri kapalı." };
let state = initial;
const listeners = new Set<() => void>();
const key = "stock_ai_web_push_v1";
type Registration = { userId: number; token: string; enabled: boolean };
let queue: Promise<unknown> = Promise.resolve();
function serialized<T>(work: () => Promise<T>): Promise<T> {
  const next = queue.then(work, work);
  queue = next.catch(() => {});
  return next;
}
function publish(value: State) { state = value; listeners.forEach(listener => listener()); }
export const getPushState = () => state;
export const getServerPushState = () => initial;
export function subscribePush(listener: () => void) {
  listeners.add(listener); return () => { listeners.delete(listener); };
}
function readRegistration(): Registration | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "null");
    return value && Number.isSafeInteger(value.userId) && value.userId > 0 &&
      typeof value.token === "string" && value.token.length > 0 &&
      typeof value.enabled === "boolean" ? value : null;
  } catch { return null; }
}
export function getCurrentWebPushToken(): string | null {
  const saved = readRegistration();
  const userId = getAuthSnapshot().session?.user.id;
  return state.enabled && saved?.enabled && saved.userId === userId
    ? saved.token : null;
}
function storeRegistration(value: Registration) {
  // FCM device identifier only; login credentials remain in HttpOnly cookies.
  localStorage.setItem(key, JSON.stringify(value));
}
function hasSupport() {
  return typeof window !== "undefined" && window.isSecureContext &&
    "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;
}
function unsupportedMessage() {
  return "iPhone’da iOS 16.4 veya üstü gerekir. Uygulamayı Safari’den ana ekrana ekleyip simgesinden aç.";
}
async function messaging() {
  if (!hasSupport() || !(await isSupported())) throw new Error(unsupportedMessage());
  return getMessaging(getApps().length ? getApp() : initializeApp(firebaseConfig));
}
async function worker() {
  const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js", { scope: "/" });
  // Wait for activation, without waiting indefinitely for a failed install.
  if (!registration.active) await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Bildirim servisi hazırlanamadı. Tekrar dene.")), 15000)),
  ]);
  return registration;
}
function currentUser(userId: number) { return getAuthSnapshot().session?.user.id === userId; }
async function register(userId: number, renew: boolean) {
  const client = await messaging();
  const serviceWorkerRegistration = await worker();
  if (!currentUser(userId)) return;
  if (renew) await deleteToken(client);
  const token = await getToken(client, { vapidKey, serviceWorkerRegistration });
  if (!token) throw new Error("Bildirim cihaz kaydı alınamadı.");
  if (!currentUser(userId)) { await deleteToken(client); return; }
  storeRegistration({ userId, token, enabled: false });
  await registerDeviceToken(userId, token);
  if (!currentUser(userId)) {
    await deleteToken(client); return;
  }
  storeRegistration({ userId, token, enabled: true });
  publish({ busy: false, enabled: true, message: "Telefon bildirimleri açık. Yeni KAP bildirimleri bu cihaza gönderilecek." });
}
export function enableWebPush(): Promise<void> {
  const userId = getAuthSnapshot().session?.user.id;
  if (!userId) return Promise.reject(new Error("Önce hesabına giriş yap."));
  if (!hasSupport()) {
    publish({ ...initial, message: unsupportedMessage() }); return Promise.resolve();
  }
  // Must happen synchronously inside the user's tap, before any network await.
  const permission = Notification.requestPermission();
  publish({ busy: true, enabled: false, message: "Bildirim izni ve cihaz kaydı hazırlanıyor…" });
  return serialized(async () => {
    try {
      if (await permission !== "granted") throw new Error("Bildirim izni verilmedi. Cihaz ayarlarından izin verebilirsin.");
      if (currentUser(userId)) await register(userId, true);
    } catch (error) {
      publish({ ...initial, message: error instanceof Error ? error.message : "Bildirim kaydı yapılamadı." });
    }
  });
}
export function restoreWebPush(userId: number): Promise<void> {
  return serialized(async () => {
    publish(initial);
    const saved = readRegistration();
    if (!hasSupport() || Notification.permission !== "granted" ||
        !saved?.enabled || saved.userId !== userId || !currentUser(userId)) return;
    try { await register(userId, false); }
    catch { publish({ ...initial, message: "Bildirim kaydı doğrulanamadı. Telefon bildirimlerini yeniden aç." }); }
  });
}
export function disconnectWebPush(): Promise<void> {
  return serialized(async () => {
    const userId = getAuthSnapshot().session?.user.id;
    const saved = readRegistration();
    if (saved && userId === saved.userId) {
      // Do not silently finish logout if the server registration cannot be removed.
      await unregisterDeviceToken(userId, saved.token);
    }
    if (hasSupport() && Notification.permission === "granted") await deleteToken(await messaging());
    localStorage.removeItem(key);
    publish(initial);
  });
}
export async function listenForeground(userId: number, isActive: () => boolean) {
  if (!hasSupport() || Notification.permission !== "granted") return () => {};
  const client = await messaging();
  return onMessage(client, async payload => {
    if (!isActive() || !currentUser(userId) || !readRegistration()?.enabled) return;
    const registration = await worker();
    await registration.showNotification(payload.notification?.title ?? "Yeni KAP bildirimi", {
      body: payload.notification?.body ?? "Takip ettiğin hisse için yeni açıklama var.",
      icon: "/app-icon.png", tag: `kap-${payload.data?.disclosure_index ?? "new"}`,
      data: payload.data,
    });
  });
}
