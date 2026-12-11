import type { Mode } from "./api/types";

export type LoginSearch = { role?: Mode; ref?: string; redirect?: string; expired?: boolean };
export function parseLoginSearch(s: Record<string, unknown>): LoginSearch {
  const out: LoginSearch = {};
  const role = s["role"];
  if (role === "advertiser" || role === "publisher") out.role = role;
  if (typeof s["ref"] === "string") out.ref = s["ref"];
  const r = s["redirect"];
  if (typeof r === "string" && r.startsWith("/app")) out.redirect = r;
  if (s["expired"] === 1 || s["expired"] === "1" || s["expired"] === true) out.expired = true;
  return out;
}
