/* Push only: no fetch handler and no app/API caching. */
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const data = event.notification.data?.FCM_MSG?.data ?? event.notification.data ?? {};
  const index = String(data.disclosure_index ?? "");
  const target = /^[1-9][0-9]*$/.test(index) && Number.isSafeInteger(Number(index))
    ? `/kap/${index}` : "/notifications";
  const url = new URL(target, self.location.origin).href;
  event.stopImmediatePropagation();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin) {
        await client.navigate(url); return client.focus();
      }
    }
    return self.clients.openWindow(url);
  })());
});
importScripts("https://www.gstatic.com/firebasejs/12.19.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/12.19.0/firebase-messaging-compat.js");
firebase.initializeApp({
  apiKey: "AIzaSyBAb2RWyyNUalRdXzojp-X3D1qZIVAMK6o",
  authDomain: "stock-ai-15c3d.firebaseapp.com",
  projectId: "stock-ai-15c3d",
  storageBucket: "stock-ai-15c3d.firebasestorage.app",
  messagingSenderId: "615074668235",
  appId: "1:615074668235:web:51ec7c69ca579b7978854e",
});
firebase.messaging();
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
