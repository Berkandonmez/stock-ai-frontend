// Offline push tests: no Firebase/network/real account mutations.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.join(__dirname, '..');
let checks = 0;
function check(value, name) { assert.ok(value, name); checks++; }
function fixture() {
  let userId = 2, registered = 0, removed = 0, deleted = 0, prompted = 0;
  let rejectRemove = false;
  const entries = new Map();
  const worker = { active: {}, showNotification: async () => {} };
  const notification = { permission: 'default', requestPermission() {
    prompted++; this.permission = 'granted'; return Promise.resolve('granted');
  } };
  const modules = {
    'firebase/app': { getApp: () => ({}), getApps: () => [{}], initializeApp: () => ({}) },
    'firebase/messaging': {
      getMessaging: () => ({}), isSupported: async () => true,
      getToken: async () => 'fake-fcm-device', deleteToken: async () => { deleted++; return true; },
      onMessage: () => () => {},
    },
    '../api/client': {
      registerDeviceToken: async id => { assert.equal(id, userId); registered++; },
      unregisterDeviceToken: async id => {
        assert.equal(id, userId); if (rejectRemove) throw Error('offline'); removed++;
      },
    },
    '../auth/session': { getAuthSnapshot: () => ({ session: userId ? { user: { id: userId } } : null }) },
    './firebase-config': { firebaseConfig: {}, vapidKey: 'public-key' },
  };
  const output = ts.transpileModule(fs.readFileSync(path.join(root, 'src/notifications/web-push.web.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(output, {
    module, exports: module.exports, require: name => modules[name], console, setTimeout,
    window: { isSecureContext: true, Notification: notification, PushManager: {} },
    Notification: notification, navigator: { serviceWorker: { register: async () => worker } },
    localStorage: { getItem: key => entries.get(key) ?? null,
      setItem: (key, value) => entries.set(key, value), removeItem: key => entries.delete(key) },
  });
  return { api: module.exports, entries, notification,
    stats: () => ({ registered, removed, deleted, prompted }),
    user: id => { userId = id; }, failRemoval: () => { rejectRemove = true; } };
}
(async () => {
  const f = fixture();
  await f.api.restoreWebPush(2);
  check(f.api.getCurrentWebPushToken() === null, 'disabled device code cannot be copied');
  check(f.stats().prompted === 0 && f.stats().registered === 0, 'startup never asks permission');
  const enable = f.api.enableWebPush();
  check(f.stats().prompted === 1, 'permission requested synchronously on tap');
  await enable;
  check(f.api.getCurrentWebPushToken() === 'fake-fcm-device', 'own active device code available for test');
  check(f.api.getPushState().enabled && f.stats().registered === 1, 'granted token registered to authenticated account');
  const saved = JSON.parse([...f.entries.values()][0]);
  check(saved.userId === 2 && !('access_token' in saved), 'only device identifier stored, never login secret');
  f.failRemoval();
  await assert.rejects(f.api.disconnectWebPush(), /offline/);
  check(f.entries.size === 1 && f.api.getPushState().enabled, 'failed unregister does not claim successful logout');
  const g = fixture();
  await g.api.enableWebPush();
  await g.api.disconnectWebPush();
  check(g.api.getCurrentWebPushToken() === null, 'logout removes copy access');
  check(g.stats().removed === 1 && g.entries.size === 0 && !g.api.getPushState().enabled, 'logout removes backend and local device registration');
  const h = fixture();
  await h.api.enableWebPush();
  h.user(3);
  check(h.api.getCurrentWebPushToken() === null, 'another account cannot copy previous device code');
  await h.api.restoreWebPush(3);
  check(h.stats().registered === 1 && !h.api.getPushState().enabled, 'different account not automatically bound to prior device record');
  h.user(null);
  await assert.rejects(h.api.enableWebPush(), /giriş/);
  check(h.stats().prompted === 1, 'guest cannot request or register push');
  const sw = fs.readFileSync(path.join(root, 'public/firebase-messaging-sw.js'), 'utf8');
  const listeners = {};
  let opened;
  vm.runInNewContext(sw, {
    importScripts() {}, firebase: { initializeApp() {}, messaging() {} }, URL,
    self: { location: { origin: 'https://example.com' },
      addEventListener: (type, listener) => { listeners[type] = listener; },
      clients: { matchAll: async () => [], openWindow: async url => { opened = url; } } },
  });
  for (const [index, expected] of [['123', '/kap/123'], ['https://evil.com', '/notifications'], ['0', '/notifications']]) {
    let finished;
    listeners.notificationclick({ notification: { close() {}, data: { FCM_MSG: { data: { disclosure_index: index } } } },
      stopImmediatePropagation() {}, waitUntil: promise => { finished = promise; } });
    await finished;
    check(opened === `https://example.com${expected}`, 'push click stays on same origin and validates KAP ID');
  }
  check(!listeners.fetch, 'service worker does not cache private API/app responses');
  console.log(`${checks} offline web-push checks passed.`);
})().catch(error => { console.error(error); process.exitCode = 1; });
