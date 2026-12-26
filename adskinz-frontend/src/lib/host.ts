import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestHost } from "@tanstack/react-start/server";

export const MAIN_URL = "https://adskinz.me";
export type Site = "main" | "publishers" | "advertisers" | "docs";

const getHost = createIsomorphicFn()
  .server(() => getRequestHost({ xForwardedHost: true }))
  .client(() => window.location.host);

export function getSite(): Site {
  const sub = getHost().split(".")[0];
  return sub === "publishers" || sub === "advertisers" || sub === "docs" ? sub : "main";
}

/** Sur un sous-domaine, seules les pages vitrines restent ; le compte vit sur adskinz.me. */
export function staysOnSubdomain(site: Site, path: string): boolean {
  return path === "/" || path.startsWith("/legal/") || (site === "docs" && path.startsWith("/docs"));
}
