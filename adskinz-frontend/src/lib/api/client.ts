import { getLang } from "@/i18n";
import { clearSession, getSession, onSessionExpired, setSession, type Scope } from "./session";

export type FieldError = { field: string; message: string };

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: FieldError[],
    public context?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export const API_BASE: string = (import.meta.env["VITE_API_BASE_URL"] as string | undefined) ?? "";

const refreshing: Record<Scope, Promise<boolean> | null> = { user: null, admin: null };

async function refreshSession(scope: Scope): Promise<boolean> {
  const s = getSession(scope);
  if (!s?.refreshToken) return false;
  try {
    const r = await fetch(`${API_BASE}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: s.refreshToken }),
    });
    if (!r.ok) {
      clearSession(scope);
      return false;
    }
    const d = (await r.json()) as { access_token: string; refresh_token: string; expires_in: number };
    setSession({
      accessToken: d.access_token,
      refreshToken: d.refresh_token,
      expiresAt: Date.now() + d.expires_in * 1000,
    }, scope);
    return true;
  } catch {
    return false;
  }
}

type Init = RequestInit & { json?: unknown; auth?: boolean; admin?: boolean; timeoutMs?: number | null };

export async function apiFetch<T>(path: string, init: Init = {}): Promise<T> {
  const { json, auth, admin, timeoutMs = 20000, ...rest } = init;
  const scope: Scope = admin ? "admin" : "user";
  const doFetch = async () => {
    const ctrl = new AbortController();
    const timer = timeoutMs ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    const s = getSession(scope);
    try {
      return await fetch(`${API_BASE}${path}`, {
        ...rest,
        credentials: "omit",
        signal: ctrl.signal,
        headers: {
          ...(json !== undefined ? { "Content-Type": "application/json" } : {}),
          "X-App-Language": getLang(),
          ...(auth !== false && s ? { Authorization: `Bearer ${s.accessToken}` } : {}),
          ...(rest.headers as Record<string, string> | undefined),
        },
        body: json !== undefined ? JSON.stringify(json) : (rest.body ?? null),
      });
    } catch {
      throw new ApiError(0, "network_error", "Network error");
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  let res = await doFetch();
  if (res.status === 401 && auth !== false) {
    refreshing[scope] ??= refreshSession(scope).finally(() => {
      refreshing[scope] = null;
    });
    if (await refreshing[scope]) res = await doFetch();
    else onSessionExpired(scope);
  }
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => null)) as
    | { detail?: { code?: string; message?: string; fields?: FieldError[]; context?: Record<string, unknown> } }
    | null;
  if (!res.ok) {
    const d = body?.detail ?? {};
    throw new ApiError(res.status, d.code ?? "unknown_error", d.message ?? res.statusText, d.fields, d.context);
  }
  return body as T;
}
