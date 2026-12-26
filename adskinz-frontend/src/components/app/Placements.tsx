import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { api } from "@/lib/api/endpoints";
import { rowCard } from "@/components/app/Q";
import { t } from "@/i18n";

/** Entrée vers la sous-page des diffusions, affichée sur la page de la campagne. */
export function PlacementsLink({ campaignId }: { campaignId: string }) {
  const list = useQuery({ queryKey: ["placements", campaignId, 1], queryFn: () => api.campaigns.placements(campaignId, 1) });
  const total = list.data?.total ?? list.data?.items.length;
  return (
    <Link to="/app/campagne/$id/diffusions" params={{ id: campaignId }} search={{}} className={`${rowCard} mb-7`}>
      <span className="min-w-0">
        <span className="block text-[17px] font-bold tracking-tight">{t("priv.where")}</span>
        <span className="mt-0.5 block text-[12px] text-subtle">{total === undefined ? t("priv.whereHint") : t("priv.total", { n: total })}</span>
      </span>
      <ChevronRight className="h-5 w-5 text-primary" />
    </Link>
  );
}
