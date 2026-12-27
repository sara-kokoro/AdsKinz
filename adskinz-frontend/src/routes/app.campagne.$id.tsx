import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { api } from "@/lib/api/endpoints";
import { q, useApiMutation } from "@/hooks/use-api";
import { RichEditor } from "@/components/app/RichEditor";
import { PageHeader, Section, StatCard, btnGhost, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { Q, card } from "@/components/app/Q";
import { StatsChart } from "@/components/app/StatsChart";
import { StatusBadge } from "@/components/app/StatusBadge";
import { fmtInt, fmtUsd } from "@/lib/format";
import { LIMITS } from "@/lib/constants";
import { sanitizeAdHtml } from "@/lib/sanitize";
import type { Campaign } from "@/lib/api/types";
import { t, getLang } from "@/i18n";
import { PlacementsLink } from "@/components/app/Placements";
import { CreativeFields, emptyDraft, type Draft } from "@/components/app/CreativeFields";

export const Route = createFileRoute("/app/campagne/$id")({ component: Detail });

function Detail() {
  const { id } = Route.useParams();
  const c = useQuery(q.campaign(id));
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={c.data?.name ?? t("nav.campaign")} backTo="/app/campagne" action={c.data && <StatusBadge status={c.data.status} />} />
      <Q q={c}>{(d) => <Body c={d} />}</Q>
    </div>
  );
}

function Body({ c }: { c: Campaign }) {
  const inv = [["campaign", c.id], ["campaigns"], ["wallet"]];
  const [amount, setAmount] = useState(String(LIMITS.minCampaignTopUp));
  const [draft, setDraft] = useState(emptyDraft);
  const [edit, setEdit] = useState<{ id: string; draft: Draft; url: string } | null>(null);
  const save = useApiMutation(
    (e: { id: string; draft: Draft; url: string }) => api.campaigns.updateCreative(c.id, e.id, { ...e.draft, destinationUrl: e.url.trim() }),
    { invalidate: inv, success: getLang() === "en" ? "Ad updated." : "Annonce modifiée.", onSuccess: () => setEdit(null) },
  );
  const fund = useApiMutation((a: number) => api.campaigns.fund(c.id, a), { invalidate: inv, success: t("camp.budgetAdded") });
  const status = useApiMutation((s: Campaign["status"]) => api.campaigns.setStatus(c.id, s), { invalidate: inv, success: t("camp.statusUpdated") });
  // Même lien de destination que la campagne par défaut : le backend exige une
  // destinationUrl propre à chaque créatif, pas seulement au niveau de la campagne.
  const add = useApiMutation(
    () => api.campaigns.addCreative(c.id, { ...draft, destinationUrl: c.destinationUrl ?? "" }),
    { invalidate: inv, success: t("camp.adAdded"), onSuccess: () => setDraft(emptyDraft()) },
  );
  const upd = useApiMutation((v: { kid: string; isActive: boolean }) => api.campaigns.updateCreative(c.id, v.kid, { isActive: v.isActive }), { invalidate: inv });
  const del = useApiMutation((kid: string) => api.campaigns.deleteCreative(c.id, kid), { invalidate: inv, success: t("camp.adDeleted") });
  const left = c.budget - c.spent;
  const daily = useQuery({ queryKey: ["campaign", c.id, "stats"], queryFn: () => api.campaigns.campaignStats(c.id), retry: false });
  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5 [&>*:last-child]:col-span-2 lg:[&>*:last-child]:col-span-1">
        <StatCard label={t("landing.chartImpressions")} value={fmtInt(c.impressions)} />
        <StatCard label={t("landing.studioClicks")} value={fmtInt(c.clicks)} />
        <StatCard
          label="CTR"
          value={c.impressions > 0 ? `${((c.clicks / c.impressions) * 100).toFixed(2)} %` : "-"}
        />
        <StatCard label={t("landing.chartSpend")} value={fmtUsd(c.spent)} />
        <StatCard label={t("camp.remaining")} value={fmtUsd(left)} />
      </div>
      <StatsChart money="spend" series={daily.data?.series} />
      <PlacementsLink campaignId={c.id} />
      {c.status !== "stopped" && (
        <Section title="Budget">
          <div className={`${card} grid grid-cols-[minmax(0,1fr)_auto] gap-2`}>
            <input type="number" className={`${inputCls} num`} value={amount} onChange={(e) => setAmount(e.target.value)} aria-label={t("camp.amount")} />
            <button className={btnPrimary} disabled={fund.isPending || Number(amount) < LIMITS.minCampaignTopUp} onClick={() => fund.mutate(Number(amount))}>{t("camp.add")}</button>
          </div>
          <div className="mt-3 flex gap-2">
            {c.status === "active" ? <button className={btnGhost} onClick={() => status.mutate("paused")}>{t("camp.pause")}</button> : <button className={btnPrimary} disabled={left <= 0 || status.isPending} onClick={() => status.mutate("active")}>{t("x.start")}</button>}
            <button className="pressable min-h-11 rounded-xl bg-red-600 px-4 text-[14px] font-semibold text-white" onClick={() => { if (confirm(t("camp.stopTheCampaignThe"))) status.mutate("stopped"); }}>{t("camp.stop")}</button>
          </div>
          {c.status !== "active" && left <= 0 && <p className="mt-2 text-[12px] text-warning">{t("x.fundToStart")}</p>}
        </Section>
      )}
      <Section title="Éditeur riche">
        {c.creatives.map((k, n) => (
          <details key={k.id} className="mb-2 rounded-xl border border-border p-3">
            <summary className="min-h-8 cursor-pointer text-[14px] font-semibold">Créatif {n + 1}</summary>
            <RichEditor campaignId={c.id} creativeId={k.id} />
          </details>
        ))}
      </Section>
      <Section title={t("camp.adsCount", { n: c.creatives.length, max: LIMITS.maxCreatives })}>
        <div className="space-y-2">
          {c.creatives.map((k) => edit?.id === k.id ? (
            <div key={k.id} className={`${card} space-y-2`}>
              <CreativeFields value={edit.draft} onChange={(d) => setEdit((cur) => cur && { ...cur, draft: d })} />
              <input type="url" className={inputCls} aria-label={getLang() === "en" ? "Destination link" : "Lien de destination"} placeholder="https://" value={edit.url} onChange={(e) => setEdit({ ...edit, url: e.target.value })} />
              <div className="flex gap-2">
                <button className={btnPrimary} disabled={edit.draft.copy.trim().length < LIMITS.minAdTextLength || !edit.url.trim() || save.isPending} onClick={() => save.mutate(edit)}>{getLang() === "en" ? "Save" : "Enregistrer"}</button>
                <button className={btnGhost} onClick={() => setEdit(null)}>{t("common.back")}</button>
              </div>
            </div>
          ) : (
            <div key={k.id} className={card}>
              {k.imageUrl && <img src={k.imageUrl} alt="" className="mb-3 max-h-56 w-full rounded-2xl object-cover" />}
              <div className="ad-html break-words text-[14px]" dangerouslySetInnerHTML={{ __html: sanitizeAdHtml(k.copy) }} />
              <p className="mt-2 inline-block rounded-lg bg-primary/15 px-3 py-1 text-[12px] font-semibold text-primary">{k.buttonLabel}</p>
              <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-[12px] text-subtle">
                <span className="num">{t("camp.viewsClicks", { views: fmtInt(k.served), clicks: fmtInt(k.clicks) })}</span>
                <div className="flex gap-3">
                  <button className="pressable flex items-center gap-1 font-semibold text-primary" onClick={() => setEdit({ id: k.id, url: k.destinationUrl ?? "", draft: { copy: k.copy, buttonLabel: k.buttonLabel, imageUrl: k.imageUrl } })}><Pencil className="h-4 w-4" />{getLang() === "en" ? "Edit" : "Modifier"}</button>
                  <button className="pressable font-semibold text-primary" onClick={() => upd.mutate({ kid: k.id, isActive: !k.isActive })}>{k.isActive ? t("camp.deactivate") : t("camp.activate")}</button>
                  {c.creatives.length > 1 && <button aria-label={t("common.delete")} className="pressable text-danger" onClick={() => del.mutate(k.id)}><Trash2 className="h-4 w-4" /></button>}
                </div>
              </div>
            </div>
          ))}
          {c.creatives.length < LIMITS.maxCreatives && (
            <div className={`${card} space-y-2`}>
              <CreativeFields value={draft} onChange={setDraft} />
              <button className={btnPrimary} disabled={draft.copy.trim().length < LIMITS.minAdTextLength || add.isPending} onClick={() => add.mutate(undefined)}>{t("camp.addTheAd")}</button>
            </div>
          )}
        </div>
      </Section>
    </>
  );
}
