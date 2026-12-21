import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/lib/api/endpoints";
import { useApiMutation } from "@/hooks/use-api";
import { PageHeader, btnGhost, btnPrimary } from "@/components/app/PageHeader";
import { AdminChannelDetails } from "@/components/app/ChannelDetails";
import { Empty, Q, card } from "@/components/app/Q";
import { ChannelStatusPill, Field, SearchBar, when } from "@/components/admin/ui";
import { fmtInt, fmtUsd } from "@/lib/format";
import { categoryLabel } from "@/lib/constants";

export const Route = createFileRoute("/admin/chaines")({ component: Channels });

function Channels() {
  const [search, setSearch] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["admin", "channels", search], queryFn: () => api.admin.channels({ search }) });
  const act = useApiMutation((v: { id: string; action: "start" | "suspend" | "resume" }) => api.admin.channelAction(v.id, v.action), { invalidate: [["admin"]], success: "Chaîne mise à jour" });
  return (
    <>
      <PageHeader title="Chaînes" subtitle="Toutes les chaînes, tous statuts confondus" />
      <SearchBar placeholder="Nom, @username ou lien" onSearch={setSearch} />
      <Q q={q}>
        {(d) =>
          d.items.length === 0 ? <Empty text="Aucune chaîne trouvée." /> : (
            <div className="space-y-3">
              <p className="text-[12px] text-subtle">{fmtInt(d.total)} chaîne{d.total > 1 ? "s" : ""}</p>
              {d.items.map((c) => (
                <div key={c.id} className={card}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0"><p className="truncate text-[16px] font-bold">{c.name}</p>{c.telegramUsername && <p className="truncate text-[12px] text-primary">@{c.telegramUsername.replace(/^@+/, "")}</p>}<p className="truncate text-[12px] text-subtle">{c.publisherEmail ?? "—"}</p></div>
                    <ChannelStatusPill status={c.status} />
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <Field label="Abonnés" value={fmtInt(c.subscribers)} />
                    <Field label="Gains cumulés" value={fmtUsd(c.lifetimeEarnings)} />
                    <Field label="Catégorie" value={c.category ? <>{categoryLabel(c.category)}<span className="ml-1.5 text-[11px] text-subtle">({c.categorySource === "manual" ? "manuelle" : c.categorySource ? "auto" : "non classée"})</span></> : "—"} />
                    <Field label="Créée" value={when(c.createdAt)} />
                  </div>
                  {c.publicLink && <a href={c.publicLink} target="_blank" rel="noopener noreferrer" className="mt-3 block break-all text-[12px] text-primary underline">{c.publicLink}</a>}
                  <div className="mt-3"><AdminChannelDetails id={c.id} /></div>
                  <div className="mt-4 flex gap-2">
                    {c.status === "approved_not_started" && <button disabled={act.isPending} onClick={() => act.mutate({ id: c.id, action: "start" })} className={`${btnPrimary} flex-1`}>Démarrer</button>}
                    {c.status === "active" && <button disabled={act.isPending} onClick={() => act.mutate({ id: c.id, action: "suspend" })} className={`${btnGhost} flex-1`}>Suspendre</button>}
                    {c.status === "suspended" && <button disabled={act.isPending} onClick={() => act.mutate({ id: c.id, action: "resume" })} className={`${btnPrimary} flex-1`}>Reprendre</button>}
                    {c.status !== "archived" && (confirmId === c.id
                      ? <button disabled={act.isPending} onClick={() => { act.mutate({ id: c.id, action: "archive" }); setConfirmId(null); }} className="pressable inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-danger px-4 text-[14px] font-semibold text-white">Confirmer la suppression</button>
                      : <button onClick={() => setConfirmId(c.id)} className={`${btnGhost} text-danger`}>Supprimer</button>)}
                  </div>
                </div>
              ))}
            </div>
          )
        }
      </Q>
    </>
  );
}
