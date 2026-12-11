export type Session = { accessToken: string; refreshToken: string; expiresAt: number };
const KEY = "adskinz.session";

export function getSession(): Session | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}
export function setSession(s: Session) {
  window.localStorage.setItem(KEY, JSON.stringify(s));
}
export function clearSession() {
  if (typeof window !== "undefined") window.localStorage.removeItem(KEY);
}

let expiredHandler: () => void = () => {
  if (typeof window !== "undefined") window.location.href = "/login?expired=1";
};
export function onSessionExpired() {
  expiredHandler();
}
export function setSessionExpiredHandler(fn: () => void) {
  expiredHandler = fn;
}
