import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { q } from "@/hooks/use-api";
import { AiCard } from "@/components/app/AiCard";
import { PageHeader, btnPrimary } from "@/components/app/PageHeader";
import { Q, Empty, rowCard } from "@/components/app/Q";
import { StatusBadge } from "@/components/app/StatusBadge";
import { fmtInt, fmtUsd } from "@/lib/format";
import { t, getLang } from "@/i18n";

export const Route = createFileRoute("/app/campagne/")({ component: List });

function List() {
  const camps = useQuery(q.campaigns);
  const add = <Link to="/app/campagne/nouvelle" className={btnPrimary}><Plus className="h-4 w-4" />{t("camp.new")}</Link>;
  return (
    <div>
      <PageHeader title={t("camp.campaigns")} action={add} />
      <AiCard />
      <Q q={camps} empty={<Empty text={t("camp.createYourFirstCampaign")} />}>
        {(cs) => <div className="space-y-2">{cs.map((c) => (
          <Link key={c.id} to="/app/campagne/$id" params={{ id: c.id }} className={rowCard}>
            <div className="min-w-0">
              <p className="truncate font-semibold">{c.name}</p>
              <p className="num text-[12px] text-subtle">{t("camp.listMeta", { format: c.format === "channel" ? t("camp.channelPost") : c.format === "mixed" ? (getLang() === "en" ? "Mixed" : "Mixte") : t("camp.interstitial"), views: fmtInt(c.impressions), spent: fmtUsd(c.spent), budget: fmtUsd(c.budget) })}</p>
            </div>
            <StatusBadge status={c.status} />
          </Link>))}</div>}
      </Q>
    </div>
  );
}
