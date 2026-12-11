import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { q } from "@/hooks/use-api";
import { PageHeader, Section } from "@/components/app/PageHeader";
import { Q, Empty, card } from "@/components/app/Q";
import { Ledger } from "@/components/app/Ledger";
import { StatusBadge } from "@/components/app/StatusBadge";
import { fmtDate, fmtUsd } from "@/lib/format";

export const Route = createFileRoute("/app/wallet/historique")({ component: History });

function History() {
  const l = useQuery(q.ledger);
  const w = useQuery(q.withdrawals);
  const d = useQuery(q.deposits);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Historique" backTo="/app/wallet" />
      <Section title="Retraits">
        <Q q={w} empty={<Empty text="Aucun retrait." />}>{(res) => <div className="space-y-2">{res.items.map((x) => (
          <div key={x.id} className={`${card} grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2`}>
            <div className="min-w-0"><p className="num font-semibold">{fmtUsd(x.amount)}</p><p className="text-[12px] text-subtle">USDT TON · {x.requestedAt ? fmtDate(x.requestedAt) : ""}</p></div>
            <StatusBadge status={x.status} />
          </div>))}</div>}</Q>
      </Section>
      <Section title="Dépôts">
        <Q q={d} empty={<Empty text="Aucun dépôt." />}>{(res) => <div className="space-y-2">{res.items.map((x) => (
          <div key={x.id} className={`${card} grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2`}>
            <div className="min-w-0"><p className="num font-semibold">{fmtUsd(x.amount ?? 0)}</p><p className="text-[12px] text-subtle">{x.networkLabel} · {x.createdAt ? fmtDate(x.createdAt) : ""}</p></div>
            <StatusBadge status={x.status} />
          </div>))}</div>}</Q>
      </Section>
      <Section title="Tous les mouvements">
        <Q q={l} empty={<Empty text="Aucun mouvement." />}>{(res) => <Ledger entries={res.items} />}</Q>
      </Section>
    </div>
  );
}
