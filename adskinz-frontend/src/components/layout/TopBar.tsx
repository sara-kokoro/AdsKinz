import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bell, ChevronDown, Eye, EyeOff } from "lucide-react";
import { useEffect, useState } from "react";
import { q } from "@/hooks/use-api";
import { useAuth } from "@/lib/auth";
import { fmtUsd } from "@/lib/format";
import { useAlerts } from "@/components/app/alerts";
import { Logo } from "./Logo";
import { t } from "@/i18n";

export function TopBar({ onSwitch }: { onSwitch: () => void }) {
  const { user, activeMode } = useAuth();
  const wallet = useQuery(q.wallet);
  // Le statut Premium vit sur AdvertiserStats, pas sur le compte : seul
  // pertinent en mode annonceur, donc on ne le charge que dans ce cas.
  const advStats = useQuery({ ...q.advStats, enabled: activeMode === "advertiser" });
  const alerts = useAlerts();
  const [hidden, setHidden] = useState(false);
  useEffect(() => setHidden(window.localStorage.getItem("adskinz.hideBalance") === "1"), []);
  const toggle = () => {
    window.localStorage.setItem("adskinz.hideBalance", hidden ? "0" : "1");
    setHidden(!hidden);
  };
  const name = user?.displayName ?? "…";
  return (
    <header className="mx-auto grid max-w-[1440px] grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <Link to="/app" className="lg:hidden"><Logo size={32} /></Link>
        <Link to="/app/profil" className="hidden h-11 w-11 shrink-0 overflow-hidden rounded-2xl gradient-brand ring-2 ring-surface lg:block">
          {user?.avatarUrl ? <img src={user.avatarUrl} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full w-full items-center justify-center font-bold text-primary-foreground">{name.charAt(0).toUpperCase()}</span>}
        </Link>
        <div className="hidden min-w-0 lg:block">
          <p className="flex items-center gap-1.5 truncate text-[14px] font-semibold">
            <span className="truncate">{name}</span>
            {advStats.data?.isPremium && <span className="shrink-0 rounded-md gradient-magenta px-1.5 py-px text-[9px] font-bold text-magenta-foreground">PRO</span>}
          </p>
          <p className="text-[11px] text-subtle">{t("nav.yourAdskinzSpace")}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button onClick={onSwitch} className="pressable inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-[12px] font-semibold text-muted-foreground">
          <span className={`h-2 w-2 rounded-full ${activeMode === "advertiser" ? "bg-primary" : "bg-magenta"}`} />
          <span className="hidden sm:inline">{activeMode === "advertiser" ? t("auth.advertiserTitle") : t("auth.publisherTitle")}</span>
          <ChevronDown className="h-3.5 w-3.5 text-subtle" />
        </button>
        <div className="hidden h-10 items-center rounded-xl border border-border bg-surface pl-3 sm:flex">
          <Link to="/app/wallet" className="num text-[13px] font-bold">{hidden ? "$•••" : fmtUsd(wallet.data?.total)}</Link>
          <button onClick={toggle} aria-label={hidden ? t("nav.showBalance") : t("nav.hideBalance")} className="flex h-10 w-9 items-center justify-center text-subtle">
            {hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        <Link to="/app/notifications" aria-label="Notifications" className="pressable relative flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface text-muted-foreground">
          <Bell className="h-[18px] w-[18px]" />
          {alerts.length > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-magenta px-1 text-[10px] font-bold text-magenta-foreground">{alerts.length}</span>}
        </Link>
      </div>
    </header>
  );
}
