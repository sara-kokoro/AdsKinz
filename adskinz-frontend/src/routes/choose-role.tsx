import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Megaphone, Radio } from "lucide-react";
import { PublicShell, seo } from "@/components/public/PublicShell";
import { api } from "@/lib/api/endpoints";
import type { Mode } from "@/lib/api/types";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { useT } from "@/i18n";

export const Route = createFileRoute("/choose-role")({
  head: () => seo("Choisis ton rôle — AdsKinz", "Annonceur ou éditeur : choisis comment commencer."),
  component: ChooseRole,
});

function ChooseRole() {
  const { t } = useT();
  const { pendingTelegram, setPendingTelegram, startSession } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!pendingTelegram) navigate({ to: "/login" });
  }, [pendingTelegram, navigate]);
  const pick = async (role: Mode) => {
    if (!pendingTelegram) return;
    setBusy(true);
    try {
      await startSession(await api.auth.telegram({ ...pendingTelegram, role }));
      setPendingTelegram(null);
      navigate({ to: "/app" });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <PublicShell>
      <div className="mx-auto max-w-2xl px-5 pt-10 text-center">
        <h1 className="font-display text-[28px] font-bold">{t("auth.chooseTitle")}</h1>
        <p className="mt-2 text-[14px] text-muted-foreground">{t("auth.chooseDesc")}</p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {([["advertiser", Megaphone, "gradient-brand"], ["publisher", Radio, "gradient-magenta"]] as const).map(([r, Icon, g]) => (
            <button key={r} disabled={busy} onClick={() => pick(r)} className="card-hover pressable rounded-3xl border border-border bg-surface p-6 text-left disabled:opacity-50">
              <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${g} text-primary-foreground`}><Icon className="h-5 w-5" /></span>
              <h2 className="mt-4 text-[18px] font-bold">{t(`auth.${r}Title`)}</h2>
              <p className="mt-1 text-[14px] text-muted-foreground">{t(`auth.${r}Desc`)}</p>
            </button>
          ))}
        </div>
      </div>
    </PublicShell>
  );
}
