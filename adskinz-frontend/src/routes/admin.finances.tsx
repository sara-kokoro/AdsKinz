import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/lib/api/endpoints";
import { PageHeader, Section, StatCard } from "@/components/app/PageHeader";
import { Empty, Q, card } from "@/components/app/Q";
import { Tabs } from "@/components/admin/ui";
import { fmtDate, fmtInt, fmtUsd } from "@/lib/format";
import type { FinancePeriod, FinanceTop } from "@/lib/api/admin-types";

export const Route = createFileRoute("/admin/finances")({ component: Finances });

function Finances() {
  const [period, setPeriod] = useState<FinancePeriod>("month");
  const q = useQuery({ queryKey: ["admin", "finances", period], queryFn: () => api.admin.finances(period) });
  return (
    <>
      <PageHeader title="Finances" subtitle="Revenus, commission et trésorerie" />
      <Sweeps />
      <Tabs value={period} onChange={setPeriod} items={[{ id: "today", label: "Aujourd'hui" }, { id: "week", label: "7 jours" }, { id: "month", label: "Mois" }, { id: "year", label: "Année" }]} />
      <Q q={q}>
        {(d) => {
          const max = Math.max(1, ...d.series.map((p) => p.gross));
          return (
            <>
              <Section title="Période" subtitle={`${d.periodStart} → ${d.periodEnd}`}>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <StatCard label="Revenu brut" value={fmtUsd(d.grossRevenue)} />
                  <StatCard label="Commission" value={fmtUsd(d.commission)} />
                  <StatCard label="Part éditeurs" value={fmtUsd(d.publisherShare)} />
                  <StatCard label="Recharges" value={fmtUsd(d.depositsTotal)} />
                  <StatCard label="Retraits payés" value={fmtUsd(d.withdrawalsPaid)} />
                  <StatCard label="Retraits en attente" value={fmtUsd(d.withdrawalsPending)} />
                  <StatCard label="Impressions" value={fmtInt(d.impressions)} />
                  <StatCard label="Clics" value={fmtInt(d.clicks)} />
                </div>
              </Section>
              <Section title="Trésorerie">
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                  <StatCard label="Soldes annonceurs" value={fmtUsd(d.advertiserBalances)} />
                  <StatCard label="Dû aux éditeurs" value={fmtUsd(d.publisherLiabilities)} />
                  <StatCard label="Trésorerie nette" value={fmtUsd(d.netTreasury)} />
                </div>
              </Section>
              <Section title="Revenu brut par jour">
                {d.series.length === 0 ? <Empty text="Pas encore de données sur cette période." /> : (
                  <div className={`${card} space-y-2`}>
                    {d.series.map((p) => (
                      <div key={p.date} className="grid grid-cols-[64px_minmax(0,1fr)_72px] items-center gap-3 text-[12px]">
                        <span className="text-subtle">{fmtDate(p.date, "dd/MM")}</span>
                        <span className="h-2 overflow-hidden rounded-full bg-background/60"><span className="block h-full rounded-full gradient-brand" style={{ width: `${(p.gross / max) * 100}%` }} /></span>
                        <span className="num text-right font-semibold">{fmtUsd(p.gross)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Section>
              <div className="grid gap-6 lg:grid-cols-2">
                <Top title="Top annonceurs" rows={d.topAdvertisers} />
                <Top title="Top éditeurs" rows={d.topPublishers} />
              </div>
            </>
          );
        }}
      </Q>
    </>
  );
}

function Sweeps() {
  const q = useQuery({ queryKey: ["admin", "sweeps"], queryFn: () => api.admin.sweeps(), refetchInterval: 30_000 });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await api.admin.runSweeps();
      setMessage("Relance démarrée. La liste se met à jour toutes les 30 secondes.");
      await q.refetch();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "La relance a échoué.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section title="Sweeps non faits">
      <Q q={q}>
        {(d) => (
          <div className={`${card} space-y-3 text-[13px]`}>
            <p>Bitcoin en attente : <b className="num">{fmtUsd(d.btc.pendingUsd ?? 0)}</b> sur {fmtUsd(d.btc.thresholdUsd)} ({d.btc.enabled ? "activé" : "désactivé"})</p>
            {d.btc.error && <p className="break-words text-danger">{d.btc.error}</p>}
            {d.items.length === 0 ? <Empty text="Aucun dépôt USDT en attente." /> : d.items.map((i) => (
              <div key={i.id} className="border-t border-border pt-2">
                <p>{i.network.toUpperCase()} · <span className="num">{fmtUsd(i.amountUsd)}</span> · {i.status === "failed" ? "échec" : "en attente"}</p>
                {i.error && <p className="break-words text-[11px] text-subtle">{i.error}</p>}
              </div>
            ))}
            <button onClick={run} disabled={busy} className="pressable gradient-brand w-full rounded-xl px-3 py-2 font-semibold disabled:opacity-50">{busy ? "..." : "Relancer les sweeps"}</button>
            {message && <p className="text-subtle">{message}</p>}
          </div>
        )}
      </Q>
    </Section>
  );
}

function Top({ title, rows }: { title: string; rows: FinanceTop[] }) {
  return (
    <Section title={title}>
      {rows.length === 0 ? <Empty text="Rien à afficher." /> : (
        <div className={`${card} divide-y divide-border`}>
          {rows.map((r, i) => (
            <div key={r.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
              <span className="num w-5 text-[12px] text-subtle">{i + 1}</span>
              <div className="min-w-0 flex-1"><p className="truncate text-[14px] font-semibold">{r.label}</p>{r.secondary && <p className="truncate text-[11px] text-subtle">{r.secondary}</p>}</div>
              <span className="num text-[14px] font-bold">{fmtUsd(r.amount)}</span>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}
