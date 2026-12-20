export type Session = { accessToken: string; refreshToken: string; expiresAt: number };

// Deux sessions indépendantes : l'espace utilisateur et la console admin.
// Se connecter à l'une ne déconnecte jamais l'autre.
export type Scope = "user" | "admin";
const KEYS: Record<Scope, string> = { user: "adskinz.session", admin: "adskinz.admin-session" };

export function getSession(scope: Scope = "user"): Session | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEYS[scope]);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}
export function setSession(s: Session, scope: Scope = "user") {
  window.localStorage.setItem(KEYS[scope], JSON.stringify(s));
}
export function clearSession(scope: Scope = "user") {
  if (typeof window !== "undefined") window.localStorage.removeItem(KEYS[scope]);
}

let expiredHandler: () => void = () => {
  if (typeof window !== "undefined") window.location.href = "/login?expired=1";
};
export function onSessionExpired(scope: Scope = "user") {
  if (scope === "admin") {
    clearSession("admin");
    if (typeof window !== "undefined") window.location.href = "/admin/login";
    return;
  }
  expiredHandler();
}
export function setSessionExpiredHandler(fn: () => void) {
  expiredHandler = fn;
}
