import { Link, useRouterState } from "@tanstack/react-router";
import { useT } from "@/i18n";
import { useAuth } from "@/lib/auth";
import type { Mode } from "@/lib/api/types";
import { NAV, isActive } from "./nav";

export function BottomNav({ onWrongMode }: { onWrongMode: (m: Mode, to: string) => void }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { t } = useT();
  const { activeMode } = useAuth();
  return (
    <nav className="glass safe-bottom fixed inset-x-0 bottom-0 z-40 rounded-t-3xl shadow-2xl shadow-background/80 lg:hidden">
      <ul className="flex items-stretch justify-around px-2 pt-2 pb-2">
        {NAV.map(({ to, key, icon: Icon, mode }) => {
          const active = isActive(to, pathname);
          const off = mode && mode !== activeMode;
          return (
            <li key={to} className={`flex-1 ${off ? "opacity-45" : ""}`}>
              <Link
                to={to}
                onClick={(e) => {
                  if (off && mode) {
                    e.preventDefault();
                    onWrongMode(mode, to);
                  }
                }}
                className="pressable group relative flex flex-col items-center gap-1 rounded-2xl px-1 py-1.5"
              >
                <span className={`flex h-9 w-12 items-center justify-center rounded-xl transition-all ${active ? "gradient-brand text-primary-foreground shadow-lg shadow-primary/30" : "text-subtle"}`}>
                  <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.4 : 1.9} />
                </span>
                <span className={`max-w-full truncate text-[10px] font-semibold tracking-tight ${active ? "text-foreground" : "text-subtle"}`}>{t(key)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
