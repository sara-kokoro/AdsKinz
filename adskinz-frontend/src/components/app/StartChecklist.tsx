import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronRight } from "lucide-react";
import { card } from "@/components/app/Q";
import { q } from "@/hooks/use-api";
import { useAuth } from "@/lib/auth";
import { useT } from "@/i18n";

type Step = { key: string; done: boolean; to: "/app/gere" | "/app/gere/chaine/nouvelle" | "/app/wallet/recharger" | "/app/campagne/nouvelle" | "/app/campagne" };

/** Liste de démarrage : chaque étape se coche à partir des données réelles du compte. */
export function StartChecklist({ keepWhenDone = false }: { keepWhenDone?: boolean }) {
  const { t } = useT();
  const { activeMode } = useAuth();
  const adv = activeMode === "advertiser";
  const channels = useQuery({ ...q.channels, enabled: !adv });
  const apps = useQuery({ ...q.miniapps, enabled: !adv });
  const campaigns = useQuery({ ...q.campaigns, enabled: adv });
  const wallet = useQuery({ ...q.wallet, enabled: adv });

  let steps: Step[];
  if (adv) {
    if (!campaigns.data || !wallet.data) return null;
    const cs = campaigns.data;
    const funded = cs.some((c) => c.budget > 0 || c.spent > 0);
    steps = [
      { key: "topUp", done: funded || wallet.data.deposited > 0 || wallet.data.earned > 0 || wallet.data.lifetimeSpend > 0, to: "/app/wallet/recharger" },
      { key: "create", done: cs.length > 0, to: "/app/campagne/nouvelle" },
      { key: "budget", done: funded, to: "/app/campagne" },
      { key: "moderation", done: cs.some((c) => c.status !== "pending_review" && c.status !== "rejected"), to: "/app/campagne" },
    ];
  } else {
    if (!channels.data || !apps.data) return null;
    const cs = channels.data;
    const ms = apps.data;
    const added: Step = { key: "addChannel", done: cs.length + ms.length > 0, to: "/app/gere/chaine/nouvelle" };
    if (cs.length === 0 && ms.length > 0) {
      steps = [
        added,
        { key: "approval", done: ms.some((m) => m.status === "active" || m.status === "paused"), to: "/app/gere" },
        { key: "sdk", done: ms.some((m) => m.impressions > 0), to: "/app/gere" },
      ];
    } else {
      const live = cs.some((c) => c.status === "active" || c.status === "building_trust");
      steps = [
        added,
        { key: "botAdmin", done: cs.some((c) => c.botAdminVerified), to: "/app/gere" },
        { key: "approval", done: live || cs.some((c) => c.status === "approved_not_started"), to: "/app/gere" },
        { key: "start", done: live, to: "/app/gere" },
      ];
    }
  }

  const done = steps.filter((s) => s.done).length;
  if (done === steps.length && !keepWhenDone) return null;
  const next = steps.findIndex((s) => !s.done);
  return (
    <div className={`${card} mb-7`}>
      <h2 className="text-[17px] font-bold">{t("start.title")}</h2>
      <p className="text-[12px] text-subtle">{t("start.progress", { done, total: steps.length })}</p>
      <ol className="mt-3 space-y-2">
        {steps.map((s, i) => (
          <li key={s.key}>
            <Link to={s.to} className={`pressable flex min-h-11 items-center gap-3 rounded-2xl border px-3 py-2 ${i === next ? "border-primary bg-primary/10" : "border-border"}`}>
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${s.done ? "bg-success text-white" : "border border-border"}`}>{s.done ? <Check className="h-3.5 w-3.5" /> : i + 1}</span>
              <span className={`flex-1 text-[14px] ${s.done ? "text-subtle line-through" : "font-medium"}`}>{t(`start.${s.key}`)}</span>
              <ChevronRight className="h-4 w-4 text-subtle" />
            </Link>
          </li>
        ))}
      </ol>
      <Link to="/guide" className="mt-3 inline-block text-[13px] font-semibold text-primary">{t("start.guide")}</Link>
    </div>
  );
}
