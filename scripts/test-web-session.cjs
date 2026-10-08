// Offline browser-cookie regression tests; never contacts real accounts.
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
    module, exports: module.exports,
    require: name => { if (!(name in modules)) throw new Error(name); return modules[name]; },
    console, setTimeout, clearTimeout, Headers, AbortController, ...globals,
  });
  return module.exports;
}
const metadata = { user: { id: 2, email: 'person@example.com' },
  expires_at: new Date(Date.now() + 600000).toISOString() };
const cookieSession = { ...metadata, token_type: 'cookie', access_token: '' };
const key = 'stock_ai_session_v1';
function browser() {
  const oldSession = new Map([[key, 'legacy-bearer-token']]);
  const oldLocal = new Map([[key, 'legacy-bearer-token']]);
  const wrap = entries => ({
    removeItem: key => entries.delete(key),
    setItem: () => { throw new Error('Web credentials must not be persisted'); },
    getItem: () => { throw new Error('Web credentials must not be read'); },
  });
  return { oldSession, oldLocal, window: {
    sessionStorage: wrap(oldSession), localStorage: wrap(oldLocal),
  } };
}
function newStore(surface) {
  return load('src/auth/session.ts', {
    'react-native': { Platform: { OS: 'web' } }, 'expo-secure-store': {},
    '../config': { API_BASE_URL: '/api', USE_WEB_COOKIE: true },
  }, { window: surface.window });
}
(async () => {
  const surface = browser();
  const store = newStore(surface);
  check(await store.readSavedSession() === null, 'web storage never restores bearer credentials');
  check(surface.oldSession.size === 0 && surface.oldLocal.size === 0, 'legacy credentials removed');
  check(store.isValidSession(cookieSession), 'cookie metadata accepted');
  check(!store.isValidSession({ ...cookieSession, access_token: 'a'.repeat(43) }), 'web bearer token rejected');
  await assert.rejects(store.saveSession({ ...cookieSession, expires_at: '2000-01-01T00:00:00Z' }));
  let calls = [];
  let respond = async () => new Response(JSON.stringify(metadata), { status: 200 });
  const api = load('src/api/client.ts', {
    '../config': { API_BASE_URL: '/api', USE_WEB_COOKIE: true }, '../auth/session': store,
  }, { fetch: async (...args) => { calls.push(args); return respond(...args); } });
  await assert.rejects(api.getWatchlist(2), error => error.status === 401);
  check(calls.length === 0, 'guest private requests rejected');
  const result = await api.loginUser('person@example.com', 'not-stored-password');
  check(calls.at(-1)[0] === '/api/auth/web/login', 'login uses same-origin web endpoint');
  check(calls.at(-1)[1].credentials === 'same-origin', 'cookie credentials enabled');
  check(calls.at(-1)[1].cache === 'no-store', 'private responses not cached');
  check(calls.at(-1)[1].headers.get('X-Stock-Web') === '1', 'CSRF header present');
  check(!calls.at(-1)[1].headers.has('Authorization'), 'no bearer header exposed');
  await store.saveSession(result);
  check(!store.getAccessToken(), 'web snapshot contains no token');
  check(surface.oldSession.size === 0 && surface.oldLocal.size === 0, 'web login writes no storage');
  await api.getWebSession();
  check(calls.at(-1)[0] === '/api/auth/web/session', 'cookie restored through backend');
  await api.getWatchlist(2);
  check(!calls.at(-1)[1].headers.has('Authorization'), 'private web request uses cookie only');
  respond = async () => { throw new TypeError('Network unavailable'); };
  await assert.rejects(api.getWatchlist(2));
  check(store.getAuthSnapshot().session !== null, 'network failure does not sign out');
  let release;
  respond = () => new Promise(resolve => { release = resolve; });
  const pending = api.getWatchlist(2);
  await store.saveSession({ ...cookieSession, user: { id: 3, email: 'other@example.com' } });
  release(new Response(JSON.stringify({ detail: 'Expired' }), { status: 401 }));
  await assert.rejects(pending);
  check(store.getAuthSnapshot().session.user.id === 3, 'stale 401 cannot erase new account');
  respond = async () => new Response(JSON.stringify({ detail: 'Expired' }), { status: 401 });
  await assert.rejects(api.getWatchlist(3));
  check(store.getAuthSnapshot().session === null, 'current 401 clears in-memory identity');
  respond = async () => new Response(null, { status: 204 });
  await api.logoutUser('');
  check(calls.at(-1)[0] === '/api/auth/web/logout', 'logout uses server cookie deletion');
  const restarted = newStore(browser());
  check(restarted.getAuthSnapshot().session === null, 'new process starts without local credential');
  // Simulated backend still owns its cookie; metadata restores a fresh process.
  const restartedApi = load('src/api/client.ts', {
    '../config': { API_BASE_URL: '/api', USE_WEB_COOKIE: true }, '../auth/session': restarted,
  }, { fetch: async () => new Response(JSON.stringify(metadata), { status: 200 }) });
  await restarted.saveSession(await restartedApi.getWebSession());
  check(restarted.getAuthSnapshot().session.user.id === 2, 'restarted process restores server session');
  check(!restarted.getAccessToken(), 'restoration never exposes cookie token');
  const hooks = load('src/hooks/use-auth.ts', {
    '../notifications/web-push': { disconnectWebPush: async () => {} },
    react: { useSyncExternalStore: () => {} }, '../auth/session': restarted,
    '../config': { USE_WEB_COOKIE: true }, '../api/client': restartedApi,
  });
  await hooks.initializeAuth();
  check(restarted.getAuthSnapshot().ready && restarted.getAuthSnapshot().session.user.id === 2,
    'startup restores cookie identity');
  const config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  check(config.rewrites[0].source === '/api/:path*', 'API rewrite precedes SPA fallback');
  check(config.rewrites[0].destination === 'https://stock-ai-42re.onrender.com/:path*',
    'proxy destination is fixed, not client-controlled');
  console.log(`${checks} offline HttpOnly-web-session checks passed.`);
})().catch(error => { console.error(error); process.exitCode = 1; });
