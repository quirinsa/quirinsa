import type { AuthResponse, FactionId, LeaderboardRow, PilotProfile } from '@gw/shared';

const KEY_TOKEN = 'gw.token';
const KEY_SERVER = 'gw.server';

const isNative = () => !!(window as any).Capacitor?.isNativePlatform?.();

function store(key: string, val?: string | null) {
  try {
    if (val === undefined) return localStorage.getItem(key);
    if (val === null) localStorage.removeItem(key);
    else localStorage.setItem(key, val);
  } catch {
    /* storage may be unavailable */
  }
  return null;
}

export function defaultServer(): string {
  const env = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (env) return env.replace(/\/$/, '');
  if (!isNative() && location.protocol.startsWith('http')) return location.origin;
  return 'http://localhost:8787';
}

export function serverUrl(): string {
  return (store(KEY_SERVER) as string | null) || defaultServer();
}
export function setServerUrl(url: string) {
  const clean = url.trim().replace(/\/$/, '');
  store(KEY_SERVER, clean && clean !== defaultServer() ? clean : null);
}

export const token = {
  get: () => store(KEY_TOKEN) as string | null,
  set: (t: string | null) => store(KEY_TOKEN, t),
};

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(serverUrl() + path, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(token.get() ? { Authorization: `Bearer ${token.get()}` } : {}), ...init?.headers },
    });
  } catch {
    throw new Error(`Can't reach server at ${serverUrl()}`);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
  return body as T;
}

export const api = {
  register: (username: string, password: string, faction: FactionId) =>
    req<AuthResponse>('/api/register', { method: 'POST', body: JSON.stringify({ username, password, faction, acceptTerms: true }) }),
  config: () => req<{ devTools: boolean }>('/api/config'),
  testAccount: (faction?: FactionId) => req<AuthResponse & { password: string }>('/api/dev/test-account', { method: 'POST', body: JSON.stringify({ faction }) }),
  deleteAccount: (password: string) => req<{ ok: true }>('/api/account/delete', { method: 'POST', body: JSON.stringify({ password }) }),
  login: (username: string, password: string) => req<AuthResponse>('/api/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  me: () => req<{ pilot: PilotProfile }>('/api/me'),
  leaderboard: () => req<{ rows: LeaderboardRow[] }>('/api/leaderboard'),
};

/** Legal/support pages are served by the game server. */
export const legalUrl = (page: 'privacy' | 'terms' | 'support') => `${serverUrl()}/${page}.html`;

export function wsUrl(): string {
  return serverUrl().replace(/^http/, 'ws') + '/ws?token=' + encodeURIComponent(token.get() ?? '');
}
