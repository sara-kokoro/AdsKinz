import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LogOut, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api/endpoints";
import { clearSession, getSession } from "@/lib/api/session";

export const Route = createFileRoute("/admin")({
  ssr: false,
  head: () => ({ meta: [{ title: "Console admin — AdsKinz" }, { name: "robots", content: "noindex,nofollow" }] }),
  component: AdminShell,
});

const LINKS = [
  { to: "/admin", label: "Aperçu", exact: true },
  { to: "/admin/moderation", label: "Modération" },
  { to: "/admin/chaines", label: "Chaînes" },
  { to: "/admin/utilisateurs", label: "Utilisateurs" },
  { to: "/admin/finances", label: "Finances" },
  { to: "/admin/securite", label: "Sécurité" },
  { to: "/admin/pubs", label: "Nos pubs" },
] as const;

function AdminShell() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [authed, setAuthed] = useState(false);
  const isLogin = pathname.startsWith("/admin/login");

  useEffect(() => {
    const has = !!getSession("admin");
    setAuthed(has);
    if (!has && !isLogin) navigate({ to: "/admin/login" });
  }, [pathname, isLogin, navigate]);

  const overview = useQuery({ queryKey: ["admin", "overview"], queryFn: api.admin.overview, enabled: authed && !isLogin, refetchInterval: 30_000 });

  if (isLogin) return <Outlet />;
  if (!authed) return <div className="flex min-h-screen items-center justify-center bg-background text-subtle">Chargement…</div>;

  const o = overview.data;
  const badge = (to: string) => {
    if (!o) return 0;
    if (to === "/admin/moderation") return o.pendingCampaigns + o.pendingChannels + o.pendingMiniApps + o.pendingWithdrawals;
    if (to === "/admin/securite") return o.openAnomalies;
    return 0;
  };
  const logout = () => {
    clearSession("admin");
    qc.removeQueries({ queryKey: ["admin"] });
    navigate({ to: "/admin/login" });
  };

  return (
    <div className="ambient-page min-h-screen bg-background text-foreground">
      <header className="glass sticky top-0 z-30 border-b border-border/70">
        <div className="mx-auto flex max-w-[1200px] items-center gap-3 px-4 py-3 lg:px-8">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl gradient-brand"><ShieldCheck className="h-5 w-5 text-primary-foreground" /></span>
          <span className="font-display text-[17px] font-bold">Console admin</span>
          <button onClick={logout} className="pressable ml-auto inline-flex min-h-10 items-center gap-2 rounded-xl border border-border bg-surface px-3 text-[13px] font-semibold"><LogOut className="h-4 w-4" />Quitter</button>
        </div>
        <nav className="no-scrollbar mx-auto flex max-w-[1200px] gap-1 overflow-x-auto px-4 pb-2 lg:px-8">
          {LINKS.map((l) => {
            const n = badge(l.to);
            return (
              <Link
                key={l.to}
                to={l.to}
                activeOptions={{ exact: "exact" in l && l.exact }}
                activeProps={{ className: "bg-primary/15 text-primary" }}
                inactiveProps={{ className: "text-muted-foreground" }}
                className="pressable inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl px-3 text-[13px] font-semibold"
              >
                {l.label}
                {n > 0 && <span className="rounded-full bg-danger px-1.5 text-[11px] text-white">{n}</span>}
              </Link>
            );
          })}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-[1200px] px-4 pt-6 pb-24 lg:px-8"><Outlet /></main>
    </div>
  );
}
