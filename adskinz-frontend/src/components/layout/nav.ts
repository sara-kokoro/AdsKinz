import { LayoutGrid, Megaphone, Radio, User, Wallet, type LucideIcon } from "lucide-react";
import type { Mode } from "@/lib/api/types";

export type NavItem = { to: string; key: string; icon: LucideIcon; mode?: Mode };
export const NAV: NavItem[] = [
  { to: "/app", key: "nav.home", icon: LayoutGrid },
  { to: "/app/campagne", key: "nav.campaign", icon: Megaphone, mode: "advertiser" },
  { to: "/app/gere", key: "nav.managed", icon: Radio, mode: "publisher" },
  { to: "/app/wallet", key: "nav.wallet", icon: Wallet },
  { to: "/app/profil", key: "nav.profile", icon: User },
];
export const isActive = (to: string, path: string) => (to === "/app" ? path === "/app" || path === "/app/" : path.startsWith(to));
