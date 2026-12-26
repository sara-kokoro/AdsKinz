import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Check, Repeat, WifiOff } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { TopBar } from "@/components/layout/TopBar";
import { Sidebar } from "@/components/layout/Sidebar";
import { BottomNav } from "@/components/layout/BottomNav";
import { AssistanceButton } from "@/components/layout/AssistanceButton";
import { btnGhost, btnPrimary } from "@/components/app/PageHeader";
import { q } from "@/hooks/use-api";
import { useAuth } from "@/lib/auth";
import type { Mode } from "@/lib/api/types";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { errorMessage } from "@/lib/errors";
import { t } from "@/i18n";

export const Route = createFileRoute("/app")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Mon espace — AdsKinz" },
      { name: "description", content: "Tableau de bord, campagnes, chaînes et portefeuille AdsKinz." },
      { property: "og:title", content: "Mon espace — AdsKinz" },
      { property: "og:description", content: "Tableau de bord, campagnes, chaînes et portefeuille AdsKinz." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AppShell,
});

function AppShell() {
  const { status, activeMode, switchMode } = useAuth();
  const navigate = useNavigate();
  const [sheet, setSheet] = useState<{ open: boolean; reason?: Mode; to?: string }>({ open: false });
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState(true);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const wallet = useQuery(q.wallet);
  const channels = useQuery(q.channels);

  useEffect(() => {
    if (status === "anonymous") navigate({ to: "/login", search: { expired: true } });
  }, [status, navigate]);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    setOnline(navigator.onLine);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);

  if (status !== "authenticated") {
    return <div className="flex min-h-screen items-center justify-center bg-background text-subtle">{t("common.loading")}</div>;
  }

  const wrongMode = (m: Mode, to: string) => setSheet({ open: true, reason: m, to });
  const pick = async (m: Mode) => {
    setBusy(true);
    try {
      await switchMode(m);
      setSheet({ open: false });
      navigate({ to: (sheet.to ?? "/app") as string });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const lowBalance = activeMode === "advertiser" && (wallet.data?.total ?? 100) < 10;
  const suspended = activeMode === "publisher" && (channels.data ?? []).some((c) => c.status === "suspended");

  return (
    <div className="ambient-page min-h-screen bg-background text-foreground">
      <Sidebar onWrongMode={wrongMode} />
      <div className="lg:pl-60">
        <div className="glass sticky top-0 z-30 border-b border-border/70">
          <TopBar onSwitch={() => setSheet({ open: true })} />
        </div>
        <div className="mx-auto max-w-[1440px] space-y-2 px-4 pt-3 lg:px-8">
          {!online && <Banner text={t("nav.youReOffline")} critical />}
          {lowBalance && !dismissed.includes("low") && <Banner text={t("nav.yourBalanceIsLow")} action={{ label: t("dash.topUp"), to: "/app/wallet/recharger" }} onClose={() => setDismissed([...dismissed, "low"])} />}
          {suspended && !dismissed.includes("chan") && <Banner text={t("nav.oneOfYourChannels")} action={{ label: t("nav.view"), to: "/app/gere" }} onClose={() => setDismissed([...dismissed, "chan"])} />}
        </div>
        <main className="mx-auto w-full max-w-[1440px] px-4 pt-5 pb-32 lg:px-8 lg:pb-12"><Outlet /></main>
      </div>
      <BottomNav onWrongMode={wrongMode} />
      <AssistanceButton />
      {sheet.open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-background/70 p-4 sm:items-center" onClick={() => setSheet({ open: false })}>
          <div className="w-full max-w-sm rounded-3xl border border-border bg-surface p-5" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("nav.switchMode2")}>
            <h2 className="flex items-center gap-2 font-display text-[18px] font-bold"><Repeat className="h-4 w-4 text-primary" />{t("nav.switchMode2")}</h2>
            {sheet.reason && <p className="mt-2 text-[13px] text-muted-foreground">{t("nav.sectionFor", { who: sheet.reason === "publisher" ? t("nav.publishersPl") : t("nav.advertisersPl"), mode: sheet.reason === "publisher" ? t("auth.publisherTitle") : t("auth.advertiserTitle") })}</p>}
            <p className="mt-2 text-[13px] text-subtle">{t("nav.yourBalanceAndData")}</p>
            <div className="mt-4 space-y-2">
              {(["advertiser", "publisher"] as const).map((m) => (
                <button key={m} disabled={busy} onClick={() => pick(m)} className={`${m === activeMode ? btnPrimary : btnGhost} w-full justify-between`}>
                  {m === "advertiser" ? t("auth.advertiserTitle") : t("auth.publisherTitle")}
                  {m === activeMode && <Check className="h-4 w-4" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Banner({ text, action, onClose, critical }: { text: string; action?: { label: string; to: string }; onClose?: () => void; critical?: boolean }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-warning/30 bg-warning/10 px-4 py-3 text-[13px]">
      {!critical && <span className="h-2 w-2 shrink-0 rounded-full bg-warning" />}
      {critical && <WifiOff className="h-4 w-4 shrink-0 text-warning" />}
      <span className="min-w-0 flex-1">{text}</span>
      {action && <Link to={action.to} className="shrink-0 font-semibold text-primary">{action.label}</Link>}
      {onClose && <button onClick={onClose} aria-label={t("common.close")} className="shrink-0 text-subtle">×</button>}
    </div>
  );
}
