import { Link, useRouterState } from "@tanstack/react-router";
import { ArrowUpRight, LifeBuoy, Sparkles } from "lucide-react";
import { t, useT } from "@/i18n";
import { useAuth } from "@/lib/auth";
import type { Mode } from "@/lib/api/types";
import { Logo } from "./Logo";
import { NAV, isActive } from "./nav";

export function Sidebar({ onWrongMode }: { onWrongMode: (m: Mode, to: string) => void }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { t } = useT();
  const { activeMode } = useAuth();
  const items = [...NAV, { to: "/app/aide", key: "nav.help", icon: LifeBuoy }];
  const otherMode: Mode = activeMode === "advertiser" ? "publisher" : "advertiser";
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-border bg-background/80 p-4 backdrop-blur-xl lg:flex">
      <Link to="/app" className="mb-9 mt-2 px-2"><Logo size={32} /></Link>
      <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-subtle">Navigation</p>
      <ul className="flex flex-col gap-1">
        {items.map(({ to, key, icon: Icon, ...rest }) => {
          const mode = "mode" in rest ? rest.mode : undefined;
          const active = isActive(to, pathname);
          const off = mode && mode !== activeMode;
          return (
            <li key={to}>
              <Link
                to={to}
                onClick={(e) => {
                  if (off && mode) {
                    e.preventDefault();
                    onWrongMode(mode, to);
                  }
                }}
                className={`pressable relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-[14px] font-semibold ${active ? "bg-primary/12 text-primary" : "text-muted-foreground hover:bg-surface-hover"} ${off ? "opacity-45" : ""}`}
              >
                {active && <span className="absolute left-0 h-5 w-1 rounded-full gradient-brand" />}
                <Icon className="h-[18px] w-[18px]" /> {t(key)}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto rounded-3xl border border-border bg-surface p-4 surface-highlight">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-magenta/15 text-magenta"><Sparkles className="h-4 w-4" /></span>
        <p className="mt-3 text-[13px] font-bold">{t("nav.oneAccountTwoWays")}</p>
        <p className="mt-1 text-[11px] leading-relaxed text-subtle">{t("nav.switchModeHint", { mode: otherMode === "publisher" ? t("auth.publisherTitle") : t("auth.advertiserTitle") })}</p>
        <button onClick={() => onWrongMode(otherMode, "/app")} className="mt-3 flex items-center gap-1 text-[12px] font-semibold text-primary">{t("nav.switchMode")} <ArrowUpRight className="h-3.5 w-3.5" /></button>
      </div>
    </aside>
  );
}
