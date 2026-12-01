const API_BASE_URL = '/api';
type CacheEntry = { expiresAt: number; value: unknown };
const responseCache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<unknown>>();

export type ApiOptions = RequestInit & { cacheTtlMs?: number; forceRefresh?: boolean };
export function clearApiCache() { responseCache.clear(); }

export async function apiRequest<T = any>(endpoint: string, options: ApiOptions = {}): Promise<T> {
  const { cacheTtlMs = 30_000, forceRefresh = false, ...fetchOptions } = options;
  const token = sessionStorage.getItem('primo_jato_token');
  const method = (fetchOptions.method ?? 'GET').toUpperCase();
  const key = `${token ?? 'public'}:${endpoint}`;
  if (method === 'GET' && !forceRefresh) {
    const cached = responseCache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.value as T;
    const pending = inFlight.get(key);
    if (pending) return pending as Promise<T>;
  }
  const request = (async () => {
    const headers = new Headers(fetchOptions.headers);
    if (fetchOptions.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (forceRefresh) headers.set('Cache-Control', 'no-cache');
    const response = await fetch(`${API_BASE_URL}${endpoint}`, { ...fetchOptions, headers });
    if (response.status === 401) {
      sessionStorage.removeItem('primo_jato_token');
      window.dispatchEvent(new Event('primo-jato:unauthorized'));
    }
    if (!response.ok) {
      let errorMessage = `Erro HTTP ${response.status}`;
      try {
        const data = await response.json();
        errorMessage = data.error || data.message || errorMessage;
      } catch { /* resposta sem JSON */ }
      throw new Error(errorMessage);
    }
    const value = response.status === 204 ? undefined : await response.json();
    if (method === 'GET' && cacheTtlMs > 0) responseCache.set(key, { value, expiresAt: Date.now() + cacheTtlMs });
    else if (method !== 'GET') clearApiCache();
    return value as T;
  })();
  if (method === 'GET') inFlight.set(key, request);
  try { return await request; }
  finally { if (method === 'GET') inFlight.delete(key); }
}
