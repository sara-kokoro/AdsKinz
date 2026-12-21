import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/lib/api/endpoints";
import { useApiMutation } from "@/hooks/use-api";
import { PageHeader, btnGhost, btnPrimary } from "@/components/app/PageHeader";
import { Empty, Q, card } from "@/components/app/Q";
import { ChannelStatusPill, Field, SearchBar, when } from "@/components/admin/ui";
import { fmtInt, fmtUsd } from "@/lib/format";

export const Route = createFileRoute("/admin/chaines")({ component: Channels });

const DAYS_FR: Record<string, string> = { mon: "Lun", tue: "Mar", wed: "Mer", thu: "Jeu", fri: "Ven", sat: "Sam", sun: "Dim" };
const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** Fiche complète d'une chaîne, chargée seulement quand on la déplie. */
function ChannelDetail({ id }: { id: string }) {
  const q = useQuery({ queryKey: ["admin", "channel", id], queryFn: () => api.admin.channelDetail(id) });
  return (
    <Q q={q}>
      {(d) => (
        <div className="mt-4 space-y-3 rounded-2xl bg-background/60 p-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field label="ID Telegram" value={d.telegramChatId ?? "—"} />
            <Field label="@username" value={d.telegramUsername ?? "—"} />
            <Field label="Admin du canal" value={d.adminUsername ?? "—"} />
            <Field label="Langue" value={d.declaredLanguage ?? "—"} />
            <Field label="Pubs / jour" value={d.maxAdsPerDay} />
            <Field label="Bot admin" value={d.botAdminVerified ? "Oui" : "Non"} />
            <Field label="Dernier contrôle du bot" value={when(d.botAdminCheckedAt)} />
            <Field label="Abonnés mis à jour" value={when(d.subscribersUpdatedAt)} />
            <Field label="Dernière pub" value={when(d.lastAdPostedAt)} />
            <Field label="Validée" value={when(d.approvedAt)} />
            <Field label="Démarrée" value={when(d.startedAt)} />
            <Field label="Suspendue" value={when(d.suspendedAt)} />
            <Field label="Supprimée" value={when(d.archivedAt)} />
          </div>
          {d.rejectionReason && <p className="text-[12px] text-danger">Motif du refus : {d.rejectionReason}</p>}
          {d.description && <p className="whitespace-pre-wrap text-[12px] text-muted-foreground">{d.description}</p>}
          {d.privateLink && <a href={d.privateLink} target="_blank" rel="noopener noreferrer" className="block break-all text-[12px] text-primary underline">{d.privateLink}</a>}
          {d.preferredSlots && Object.keys(d.preferredSlots).length > 0 && (
            <p className="text-[12px] text-muted-foreground">Horaires (UTC) : {Object.entries(d.preferredSlots).filter(([, v]) => v.length).map(([k, v]) => `${DAYS_FR[k] ?? k} ${[...v].sort((a, b) => a - b).map(hhmm).join(" ")}`).join(" · ")}</p>
          )}
        </div>
      )}
    </Q>
  );
}

function Channels() {
  const [search, setSearch] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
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
                    <div className="min-w-0"><p className="truncate text-[16px] font-bold">{c.name}</p><p className="truncate text-[12px] text-subtle">{c.publisherEmail ?? "—"}</p></div>
                    <ChannelStatusPill status={c.status} />
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <Field label="Abonnés" value={fmtInt(c.subscribers)} />
                    <Field label="Gains cumulés" value={fmtUsd(c.lifetimeEarnings)} />
                    <Field label="Catégorie" value={c.category ?? "—"} />
                    <Field label="Créée" value={when(c.createdAt)} />
                  </div>
                  {c.publicLink && <a href={c.publicLink} target="_blank" rel="noopener noreferrer" className="mt-3 block break-all text-[12px] text-primary underline">{c.publicLink}</a>}
                  <button onClick={() => setOpenId(openId === c.id ? null : c.id)} className="mt-3 text-[12px] font-semibold text-primary">{openId === c.id ? "Masquer les détails" : "Voir tous les détails"}</button>
                  {openId === c.id && <ChannelDetail id={c.id} />}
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
