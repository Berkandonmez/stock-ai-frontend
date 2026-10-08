// Offline API/storage tests. No requests to the running backend or real accounts.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.join(__dirname, '..');
let checks = 0;
function check(value, message) { assert.ok(value, message); checks++; }

function load(file, modules, globals = {}) {
  const output = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(output, {
    module, exports: module.exports, require: (name) => {
      if (!(name in modules)) throw new Error('Unexpected dependency: ' + name);
      return modules[name];
    }, console, setTimeout, clearTimeout, Headers, AbortController, ...globals,
  }, { filename: file });
  return module.exports;
}

function storage() {
  const entries = new Map();
  return { entries, getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value), removeItem: (key) => entries.delete(key) };
}
function session(token = 'a'.repeat(43), id = 2) {
  return { access_token: token, token_type: 'bearer',
    expires_at: new Date(Date.now() + 600000).toISOString(), user: { id, email: 'person@example.com' } };
}

(async () => {
  const webStorage = storage();
  const store = load('src/auth/session.ts', {
    'react-native': { Platform: { OS: 'ios' } },
    'expo-secure-store': {
      getItemAsync: async key => webStorage.getItem(key),
      setItemAsync: async (key, value) => webStorage.setItem(key, value),
      deleteItemAsync: async key => webStorage.removeItem(key),
    },
    '../config': { API_BASE_URL: 'http://offline.test' },
  }, { window: { sessionStorage: webStorage } });
  let calls = [];
  let respond = async () => new Response(JSON.stringify({ watchlist: [] }), { status: 200 });
  const api = load('src/api/client.ts', {
    '../config': { API_BASE_URL: 'http://offline.test' }, '../auth/session': store,
  }, { fetch: async (...args) => { calls.push(args); return respond(...args); } });

  await assert.rejects(api.getWatchlist(2), (error) => error.status === 401);
  check(calls.length === 0, 'guest user requests must not hit backend');
  await api.searchCompanies('ASELS');
  check(!calls.at(-1)[1].headers.has('Authorization'), 'public search does not attach token');
  check(!store.isValidSession({ ...session(), access_token: 'invalid' }), 'invalid tokens rejected');
  check(!store.isValidSession({ ...session(), user: { id: 0, email: 'x' } }), 'invalid user ID rejected');
  await store.saveSession(session());
  check((await store.readSavedSession()).user.id === 2, 'web session round trip');
  await api.getWatchlist(2);
  check(calls.at(-1)[1].headers.get('Authorization') === 'Bearer ' + 'a'.repeat(43), 'private request uses token');
  check(calls.at(-1)[0].endsWith('/users/2/watchlist'), 'authenticated user ID used');
  await api.getDisclosureDetail(1672652);
  check(!calls.at(-1)[1].headers.has('Authorization'), 'KAP detail stays public');

  respond = async () => new Response(JSON.stringify(session()), { status: 200 });
  await api.loginUser('person@example.com', 'not-persisted-password');
  check(!calls.at(-1)[1].headers.has('Authorization'), 'login omits previous token');
  check(JSON.parse(calls.at(-1)[1].body).password === 'not-persisted-password', 'password passed only to login');
  check(![...webStorage.entries.values()].some(value => value.includes('not-persisted-password')), 'password not persisted');
  respond = async () => new Response(null, { status: 204 });
  check(await api.logoutUser('a'.repeat(43)) === undefined, 'logout 204 handled without JSON parse');

  respond = async () => new Response(JSON.stringify({ detail: 'Denied' }), { status: 403 });
  await assert.rejects(api.getWatchlist(1), error => error.status === 403);
  check(store.getAccessToken() === 'a'.repeat(43), '403 does not erase valid session');
  respond = async () => { throw new TypeError('Network unavailable'); };
  await assert.rejects(api.getWatchlist(2));
  check(store.getAccessToken() === 'a'.repeat(43), 'network error does not erase session');

  let release;
  respond = () => new Promise(resolve => { release = resolve; });
  const oldRequest = api.getWatchlist(2);
  await store.saveSession(session('b'.repeat(43), 3));
  release(new Response(JSON.stringify({ detail: 'Expired' }), { status: 401 }));
  await assert.rejects(oldRequest, error => error.status === 401);
  check(store.getAccessToken() === 'b'.repeat(43), 'stale 401 cannot sign out a new session');
  respond = async () => new Response(JSON.stringify({ detail: 'Expired' }), { status: 401 });
  await assert.rejects(api.getWatchlist(3), error => error.status === 401);
  check(store.getAuthSnapshot().session === null, 'current 401 clears session');
  await store.clearSession();
  check(webStorage.entries.size === 0, 'logout removes browser session');

  const key = 'stock_ai_session_v1';
  webStorage.setItem(key, JSON.stringify({ baseUrl: 'http://other.test', session: session() }));
  check(await store.readSavedSession() === null, 'token cannot be restored for another backend');
  webStorage.setItem(key, JSON.stringify({ baseUrl: 'http://offline.test', session: {
    ...session(), expires_at: '2000-01-01T00:00:00Z',
  } }));
  check(await store.readSavedSession() === null, 'expired session discarded');
  webStorage.setItem(key, '{invalid');
  check(await store.readSavedSession() === null, 'corrupted session discarded');
  let nativeStored = null;
  const nativeStore = load('src/auth/session.ts', {
    'react-native': { Platform: { OS: 'ios' } },
    'expo-secure-store': {
      WHEN_UNLOCKED_THIS_DEVICE_ONLY: 6,
      setItemAsync: async (_, value, options) => {
        check(options.keychainAccessible === 6, 'device-only secure storage option'); nativeStored = value;
      }, getItemAsync: async () => nativeStored,
      deleteItemAsync: async () => { nativeStored = null; },
    }, '../config': { API_BASE_URL: 'http://offline.test' },
  });
  await nativeStore.saveSession(session());
  check((await nativeStore.readSavedSession()).user.id === 2, 'native SecureStore API adapter round trip');
  await nativeStore.clearSession();
  check(nativeStored === null, 'native storage removed on logout');
  let rejectRemoval;
  let removalStarted;
  const started = new Promise(resolve => { removalStarted = resolve; });
  const failingStore = load('src/auth/session.ts', {
    'react-native': { Platform: { OS: 'ios' } },
    'expo-secure-store': {
      WHEN_UNLOCKED_THIS_DEVICE_ONLY: 6,
      setItemAsync: async () => {},
      deleteItemAsync: () => new Promise((_, reject) => {
        rejectRemoval = reject; removalStarted();
      }),
    }, '../config': { API_BASE_URL: 'http://offline.test' },
  });
  await failingStore.saveSession(session());
  failingStore.invalidateToken('a'.repeat(43));
  await started;
  check(failingStore.getAccessToken() === null, 'expired session cleared before storage completes');
  failingStore.publishAuth({ session: session('b'.repeat(43), 3), ready: true, error: '' });
  rejectRemoval(new Error('Device storage unavailable'));
  await new Promise(resolve => setTimeout(resolve, 0));
  check(failingStore.getAccessToken() === 'b'.repeat(43), 'late storage failure cannot erase newer login');
  check(failingStore.getAuthSnapshot().error === '', 'old storage error not assigned to new session');
  console.log(`${checks} offline auth API/storage checks passed. No live network or database writes.`);
})().catch(error => { console.error(error); process.exitCode = 1; });
