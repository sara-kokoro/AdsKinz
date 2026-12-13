import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { api } from "@/lib/api/endpoints";
import { q, useApiMutation } from "@/hooks/use-api";
import { PageHeader, Section, StatCard, btnGhost, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { Q, card } from "@/components/app/Q";
import { StatusBadge } from "@/components/app/StatusBadge";
import { fmtInt, fmtUsd } from "@/lib/format";
import { BUTTON_LABELS, LIMITS } from "@/lib/constants";
import { sanitizeAdHtml } from "@/lib/sanitize";
import type { Campaign } from "@/lib/api/types";

export const Route = createFileRoute("/app/campagne/$id")({ component: Detail });

function Detail() {
  const { id } = Route.useParams();
  const c = useQuery(q.campaign(id));
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={c.data?.name ?? "Campagne"} backTo="/app/campagne" action={c.data && <StatusBadge status={c.data.status} />} />
      <Q q={c}>{(d) => <Body c={d} />}</Q>
    </div>
  );
}

function Body({ c }: { c: Campaign }) {
  const inv = [["campaign", c.id], ["campaigns"], ["wallet"]];
  const [amount, setAmount] = useState(String(LIMITS.minCampaignTopUp));
  const [text, setText] = useState("");
  const [btn, setBtn] = useState<string>(BUTTON_LABELS[0].value);
  const fund = useApiMutation((a: number) => api.campaigns.fund(c.id, a), { invalidate: inv, success: "Budget ajouté" });
  const status = useApiMutation((s: Campaign["status"]) => api.campaigns.setStatus(c.id, s), { invalidate: inv, success: "Statut mis à jour" });
  // Même lien de destination que la campagne par défaut : le backend exige une
  // destinationUrl propre à chaque créatif, pas seulement au niveau de la campagne.
  const add = useApiMutation(
    () => api.campaigns.addCreative(c.id, { copy: text, buttonLabel: btn, destinationUrl: c.destinationUrl ?? "", imageUrl: null }),
    { invalidate: inv, success: "Annonce ajoutée", onSuccess: () => setText("") },
  );
  const upd = useApiMutation((v: { kid: string; isActive: boolean }) => api.campaigns.updateCreative(c.id, v.kid, { isActive: v.isActive }), { invalidate: inv });
  const del = useApiMutation((kid: string) => api.campaigns.deleteCreative(c.id, kid), { invalidate: inv, success: "Annonce supprimée" });
  const left = c.budget - c.spent;
  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Vues" value={fmtInt(c.impressions)} />
        <StatCard label="Clics" value={fmtInt(c.clicks)} />
        <StatCard label="Dépensé" value={fmtUsd(c.spent)} />
        <StatCard label="Restant" value={fmtUsd(left)} />
      </div>
      {c.status !== "stopped" && (
        <Section title="Budget">
          <div className={`${card} grid grid-cols-[minmax(0,1fr)_auto] gap-2`}>
            <input type="number" className={`${inputCls} num`} value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Montant" />
            <button className={btnPrimary} disabled={fund.isPending || Number(amount) < LIMITS.minCampaignTopUp} onClick={() => fund.mutate(Number(amount))}>Ajouter</button>
          </div>
          <div className="mt-3 flex gap-2">
            {c.status === "active" ? <button className={btnGhost} onClick={() => status.mutate("paused")}>Mettre en pause</button> : <button className={btnGhost} onClick={() => status.mutate("active")}>Relancer</button>}
            <button className={`${btnGhost} text-danger`} onClick={() => { if (confirm("Arrêter la campagne ? Le budget restant revient sur ton solde.")) status.mutate("stopped"); }}>Arrêter</button>
          </div>
        </Section>
      )}
      <Section title={`Annonces (${c.creatives.length}/${LIMITS.maxCreatives})`}>
        <div className="space-y-2">
          {c.creatives.map((k) => (
            <div key={k.id} className={card}>
              <div className="whitespace-pre-wrap text-[14px]" dangerouslySetInnerHTML={{ __html: sanitizeAdHtml(k.copy) }} />
              <p className="mt-2 inline-block rounded-lg bg-primary/15 px-3 py-1 text-[12px] font-semibold text-primary">{k.buttonLabel}</p>
              <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-[12px] text-subtle">
                <span className="num">{fmtInt(k.served)} vues · {fmtInt(k.clicks)} clics</span>
                <div className="flex gap-2">
                  <button className="pressable font-semibold text-primary" onClick={() => upd.mutate({ kid: k.id, isActive: !k.isActive })}>{k.isActive ? "Désactiver" : "Activer"}</button>
                  {c.creatives.length > 1 && <button aria-label="Supprimer" className="pressable text-danger" onClick={() => del.mutate(k.id)}><Trash2 className="h-4 w-4" /></button>}
                </div>
              </div>
            </div>
          ))}
          {c.creatives.length < LIMITS.maxCreatives && (
            <div className={`${card} space-y-2`}>
              <textarea className={`${inputCls} h-24 py-2`} placeholder="Texte d'une nouvelle annonce" value={text} onChange={(e) => setText(e.target.value)} />
              <select className={inputCls} value={btn} onChange={(e) => setBtn(e.target.value)}>{BUTTON_LABELS.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}</select>
              <button className={btnPrimary} disabled={text.trim().length < LIMITS.minAdTextLength || add.isPending} onClick={() => add.mutate(undefined)}>Ajouter l'annonce</button>
            </div>
          )}
        </div>
      </Section>
    </>
  );
}
