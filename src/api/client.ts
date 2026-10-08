import { API_BASE_URL, USE_WEB_COOKIE } from "../config";
import { getAccessToken, getAuthSnapshot, invalidateToken, invalidateWebSession, type AuthUser, type Session } from "../auth/session";

export type Company = { id: number; symbol: string; name: string };
export type WatchlistCompany = Company;
type WatchlistResponse =
  | WatchlistCompany[]
  | {
      companies?: WatchlistCompany[];
      watchlist?: WatchlistCompany[];
      items?: WatchlistCompany[];
    };
export type Disclosure = {
  id?: number;
  disclosure_index?: number;
  publish_date?: string | null;
  stock_code?: string | null;
  company_title?: string | null;
  title?: string | null;
  summary?: string | null;
  source_type?: "company" | "market" | "related" | null;
  disclosure_class?: string | null;
};

export type KapResponse = {
  symbol: string;
  count: number;
  kaps: Disclosure[];
  last_kap_sync_at: string | null;
};

export type KapTableCell = { text: string; colspan: number; rowspan: number; is_header: boolean };
export type KapContentBlock =
  | { type: "heading" | "paragraph"; text: string }
  | { type: "field"; label: string; value: string }
  | { type: "table"; rows: KapTableCell[][] };

export type DisclosureDetail = {
  disclosure_index: number;
  title: string | null;
  summary: string | null;
  company_title: string | null;
  stock_code: string | null;
  publish_date: string | null;
  disclosure_class: string | null;
  content: string;
  content_format: "plain_text";
  content_blocks?: KapContentBlock[];
  attachments?: { title: string; url: string }[];
  structured_content_version?: number;
  content_fetched_at: string;
  source_url: `https://www.kap.org.tr/tr/Bildirim/${number}`;
  notice: string;
};

export type UserNotification = {
  id: number;
  symbol: string;
  disclosure_index: number;
  title: string | null;
  summary: string | null;
  publish_date: string | null;
  created_at: string;
  read_at: string | null;
};

export type NotificationPage = {
  user_id: number;
  count: number;
  notifications: UserNotification[];
  has_more: boolean;
  next_before_id: number | null;
};

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

type ApiOptions = RequestInit & { authenticated?: boolean; token?: string; timeoutMs?: number };
async function apiFetch<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const { authenticated = false, token: override, timeoutMs = 20000, signal, ...init } = options;
  const token = authenticated ? override ?? getAccessToken() : null;
  const expectedSession = getAuthSnapshot().session;
  if (authenticated && (USE_WEB_COOKIE ? !expectedSession : !token)) {
    throw new ApiError(401, "Bu işlem için giriş yapmalısın.");
  }
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  if (USE_WEB_COOKIE) {
    headers.delete("Authorization");
    headers.set("X-Stock-Web", "1");
  } else if (token) headers.set("Authorization", `Bearer ${token}`);
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort);
  if (signal?.aborted) abort();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...init, headers, signal: controller.signal,
      ...(USE_WEB_COOKIE ? { credentials: "same-origin" as const, cache: "no-store" as const } : {}),
    });
    if (!response.ok) {
      let message = `İstek başarısız (HTTP ${response.status}).`;
      try {
        const body = await response.json();
        if (typeof body.detail === "string") message = body.detail;
        else if (Array.isArray(body.detail)) message = "E-posta ve şifre alanlarını kontrol et.";
      } catch {}
      if (response.status === 401 && authenticated) {
        if (USE_WEB_COOKIE) invalidateWebSession(expectedSession);
        else if (token) invalidateToken(token);
      }
      throw new ApiError(response.status, message);
    }
    if (response.status === 204) return undefined as T;
    return await response.json() as T;
  } catch (error) {
    if (timedOut) throw new Error("Sunucu yanıt vermedi. Bağlantını kontrol edip tekrar dene.");
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}

type CookieSession = { user: AuthUser; expires_at: string };
function cookieSession(value: CookieSession): Session {
  return { user: value.user, expires_at: value.expires_at, token_type: "cookie", access_token: "" };
}
async function startSession(action: "register" | "login", email: string, password: string): Promise<Session> {
  const body = { method: "POST", body: JSON.stringify({ email, password }) };
  if (USE_WEB_COOKIE) {
    return cookieSession(await apiFetch<CookieSession>(`/auth/web/${action}`, body));
  }
  return apiFetch<Session>(`/auth/${action}`, body);
}
export const registerUser = (email: string, password: string) => startSession("register", email, password);
export const loginUser = (email: string, password: string) => startSession("login", email, password);
export async function getWebSession(): Promise<Session> {
  return cookieSession(await apiFetch<CookieSession>("/auth/web/session", { timeoutMs: 75000 }));
}
export const getCurrentUser = (token: string) => apiFetch<AuthUser>(
  "/auth/me", { authenticated: true, token }
);
export const logoutUser = (token: string) => apiFetch<void>(
  USE_WEB_COOKIE ? "/auth/web/logout" : "/auth/logout",
  { method: "POST", authenticated: !USE_WEB_COOKIE, token }
);

export async function searchCompanies(query: string, limit = 20): Promise<Company[]> {
  const r = await apiFetch<{ companies: Company[] }>(
    `/companies/search?q=${encodeURIComponent(query)}&limit=${limit}`
  );
  return r.companies;
}

export async function getCompany(symbol: string): Promise<Company> {
  return apiFetch(`/companies/${encodeURIComponent(symbol.toUpperCase())}`);
}

export async function getWatchlist(userId: number, signal?: AbortSignal): Promise<WatchlistCompany[]> {
  const r = await apiFetch<WatchlistResponse>(`/users/${userId}/watchlist`, { authenticated: true, signal });
  if (Array.isArray(r)) return r;
  if (Array.isArray(r.watchlist)) return r.watchlist;
  if (Array.isArray(r.companies)) return r.companies;
  if (Array.isArray(r.items)) return r.items;
  return [];
}

export async function addToWatchlist(userId: number, symbol: string) {
  return apiFetch(`/users/${userId}/watchlist`, {
    method: "POST",
    authenticated: true,
    body: JSON.stringify({ symbol: symbol.toUpperCase() }),
  });
}

export async function removeFromWatchlist(userId: number, symbol: string) {
  return apiFetch<{ removed: boolean; symbol: string }>(
    `/users/${userId}/watchlist/${encodeURIComponent(symbol.toUpperCase())}`,
    { method: "DELETE", authenticated: true }
  );
}

export async function getDisclosures(
  symbol: string,
  limit = 30
): Promise<KapResponse> {
  return apiFetch<KapResponse>(
    `/stocks/${encodeURIComponent(symbol.toUpperCase())}/kaps?limit=${limit}`
  );
}

export async function syncStock(symbol: string) {
  return apiFetch(`/stocks/${encodeURIComponent(symbol.toUpperCase())}/kaps/sync`, {
    method: "POST",
    authenticated: true,
    timeoutMs: 75000,
  });
}

export async function getDisclosureDetail(
  index: number,
  signal?: AbortSignal
): Promise<DisclosureDetail> {
  return apiFetch<DisclosureDetail>(
    `/kap/disclosures/${index}/detail`,
    { signal }
  );
}

export async function registerDeviceToken(userId: number, token: string) {
  return apiFetch(`/users/${userId}/device-tokens`, {
    method: "POST",
    authenticated: true,
    body: JSON.stringify({ token }),
  });
}

export async function unregisterDeviceToken(userId: number, token: string) {
  return apiFetch<{ removed: boolean }>(`/users/${userId}/device-tokens`, {
    method: "DELETE", authenticated: true, body: JSON.stringify({ token }),
  });
}

export async function getNotifications(
  userId: number,
  beforeId?: number,
  signal?: AbortSignal
): Promise<NotificationPage> {
  const cursor = beforeId !== undefined ? `&before_id=${beforeId}` : "";
  return apiFetch<NotificationPage>(
    `/users/${userId}/notifications?limit=20${cursor}`,
    { signal, authenticated: true }
  );
}

export async function markNotificationRead(
  userId: number,
  notificationId: number
): Promise<{ user_id: number; id: number; read_at: string }> {
  return apiFetch(
    `/users/${userId}/notifications/${notificationId}/read`,
    { method: "PATCH", authenticated: true }
  );
}
