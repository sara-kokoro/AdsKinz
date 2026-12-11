import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { q } from "@/hooks/use-api";
import { PageHeader, btnPrimary } from "@/components/app/PageHeader";
import { Q, Empty, rowCard } from "@/components/app/Q";
import { StatusBadge } from "@/components/app/StatusBadge";
import { fmtInt, fmtUsd } from "@/lib/format";

export const Route = createFileRoute("/app/campagne/")({ component: List });

function List() {
  const camps = useQuery(q.campaigns);
  const add = <Link to="/app/campagne/nouvelle" className={btnPrimary}><Plus className="h-4 w-4" />Nouvelle</Link>;
  return (
    <div>
      <PageHeader title="Campagnes" action={add} />
      <Q q={camps} empty={<Empty text="Crée ta première campagne pour diffuser ta pub sur Telegram." />}>
        {(cs) => <div className="space-y-2">{cs.map((c) => (
          <Link key={c.id} to="/app/campagne/$id" params={{ id: c.id }} className={rowCard}>
            <div className="min-w-0">
              <p className="truncate font-semibold">{c.name}</p>
              <p className="num text-[12px] text-subtle">{c.format === "channel" ? "Post chaîne" : "Interstitiel"} · {fmtInt(c.impressions)} vues · {fmtUsd(c.spent)} / {fmtUsd(c.budget)}</p>
            </div>
            <StatusBadge status={c.status} />
          </Link>))}</div>}
      </Q>
    </div>
  );
}
