import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api/endpoints";
import { clearSession, getSession, setSession } from "./api/session";
import type { AuthTokens, Mode, User } from "./api/types";
import type { TelegramUser } from "./telegram";

type Status = "loading" | "authenticated" | "anonymous";
type Ctx = {
  status: Status;
  user: User | null;
  activeMode: Mode;
  startSession: (t: AuthTokens) => Promise<void>;
  logout: () => void;
  switchMode: (m: Mode) => Promise<void>;
  refreshUser: () => Promise<void>;
  pendingTelegram: TelegramUser | null;
  setPendingTelegram: (u: TelegramUser | null) => void;
};
const AuthCtx = createContext<Ctx | null>(null);
const MODE_KEY = "adskinz.mode";
export const meKey = ["auth", "me"] as const;

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [hydrated, setHydrated] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [localMode, setLocalMode] = useState<Mode>("advertiser");
  const [pendingTelegram, setPendingTelegram] = useState<TelegramUser | null>(null);

  useEffect(() => {
    setHasSession(!!getSession());
    const m = window.localStorage.getItem(MODE_KEY);
    if (m === "advertiser" || m === "publisher") setLocalMode(m);
    setHydrated(true);
  }, []);

  const me = useQuery({ queryKey: meKey, queryFn: api.auth.me, enabled: hydrated && hasSession, retry: false, staleTime: 30_000 });

  useEffect(() => {
    if (me.isError) {
      clearSession();
      setHasSession(false);
    }
  }, [me.isError]);

  const user = hasSession ? (me.data ?? null) : null;
  const status: Status = !hydrated || (hasSession && me.isPending) ? "loading" : user ? "authenticated" : "anonymous";
  const activeMode = user?.activeMode ?? localMode;

  const startSession = useCallback(
    async (t: AuthTokens) => {
      setSession({ accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: Date.now() + t.expires_in * 1000 });
      setHasSession(true);
      const u = await qc.fetchQuery({ queryKey: meKey, queryFn: api.auth.me });
      window.localStorage.setItem(MODE_KEY, u.activeMode);
      setLocalMode(u.activeMode);
    },
    [qc],
  );

  const logout = useCallback(() => {
    api.auth.logoutLocal();
    clearSession();
    setHasSession(false);
    qc.clear();
  }, [qc]);

  const switchMode = useCallback(
    async (m: Mode) => {
      const prev = qc.getQueryData<User>(meKey);
      if (prev) qc.setQueryData<User>(meKey, { ...prev, activeMode: m });
      setLocalMode(m);
      window.localStorage.setItem(MODE_KEY, m);
      try {
        const u = await api.auth.updateMe({ active_mode: m });
        qc.setQueryData(meKey, u);
      } catch (e) {
        if (prev) qc.setQueryData(meKey, prev);
        setLocalMode(prev?.activeMode ?? "advertiser");
        throw e;
      }
    },
    [qc],
  );

  const refreshUser = useCallback(async () => {
    await qc.invalidateQueries({ queryKey: meKey });
  }, [qc]);

  const value = useMemo(
    () => ({ status, user, activeMode, startSession, logout, switchMode, refreshUser, pendingTelegram, setPendingTelegram }),
    [status, user, activeMode, startSession, logout, switchMode, refreshUser, pendingTelegram],
  );
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  const c = useContext(AuthCtx);
  if (!c) throw new Error("useAuth outside AuthProvider");
  return c;
}
