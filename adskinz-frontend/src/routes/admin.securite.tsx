import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/lib/api/endpoints";
import { useApiMutation } from "@/hooks/use-api";
import { PageHeader, btnGhost } from "@/components/app/PageHeader";
import { Empty, Q, card } from "@/components/app/Q";
import { Pill, Tabs, when } from "@/components/admin/ui";

export const Route = createFileRoute("/admin/securite")({ component: Security });

function Security() {
  const [tab, setTab] = useState<"open" | "resolved" | "audit">("open");
  return (
    <>
      <PageHeader title="Sécurité" subtitle="Signaux de fraude et journal des actions admin" />
      <Tabs value={tab} onChange={setTab} items={[{ id: "open", label: "Anomalies ouvertes" }, { id: "resolved", label: "Résolues" }, { id: "audit", label: "Journal d'audit" }]} />
      {tab === "audit" ? <Audit /> : <Anomalies resolved={tab === "resolved"} />}
    </>
  );
}

function Anomalies({ resolved }: { resolved: boolean }) {
  const q = useQuery({ queryKey: ["admin", "anomalies", resolved], queryFn: () => api.admin.anomalies(resolved) });
  const resolve = useApiMutation((id: string) => api.admin.resolveAnomaly(id), { invalidate: [["admin"]], success: "Anomalie résolue" });
  return (
    <Q q={q}>
      {(d) =>
        d.items.length === 0 ? <Empty text={resolved ? "Aucune anomalie résolue." : "Aucune anomalie ouverte. Tout est calme."} /> : (
          <div className="space-y-3">
            {d.items.map((a) => (
              <div key={a.id} className={card}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><p className="truncate text-[15px] font-bold">{a.subject}</p><p className="text-[12px] text-subtle">{a.kind} · {when(a.detectedAt)}</p></div>
                  <Pill tone={a.score >= 0.7 ? "bad" : "warn"}>Score {a.score}</Pill>
                </div>
                <p className="mt-3 text-[13px]">{a.reason}</p>
                {!a.resolved && <button disabled={resolve.isPending} onClick={() => resolve.mutate(a.id)} className={`${btnGhost} mt-4 w-full`}>Marquer comme résolue</button>}
              </div>
            ))}
          </div>
        )
      }
    </Q>
  );
}

function Audit() {
  const q = useQuery({ queryKey: ["admin", "audit"], queryFn: () => api.admin.audit() });
  return (
    <Q q={q}>
      {(d) =>
        d.items.length === 0 ? <Empty text="Le journal est vide." /> : (
          <div className={`${card} divide-y divide-border`}>
            {d.items.map((e) => (
              <div key={e.id} className="py-2.5 first:pt-0 last:pb-0">
                <p className="text-[13px]"><b>{e.action}</b>{e.target ? <> · {e.target}</> : null}</p>
                <p className="text-[11px] text-subtle">{e.actor} · {when(e.createdAt)}</p>
              </div>
            ))}
          </div>
        )
      }
    </Q>
  );
}
