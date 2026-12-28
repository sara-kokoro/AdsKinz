import { createFileRoute, Link } from "@tanstack/react-router";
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
import { CATEGORIES, LANGUAGES, LIMITS } from "@/lib/constants";
import { sanitizeAdHtml } from "@/lib/sanitize";
import type { Campaign } from "@/lib/api/types";
import { t, getLang } from "@/i18n";
import { PlacementsLink } from "@/components/app/Placements";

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
  const [editing, setEditing] = useState<string | null>(null);
  const fund = useApiMutation((a: number) => api.campaigns.fund(c.id, a), { invalidate: inv, success: t("camp.budgetAdded") });
  const status = useApiMutation((s: Campaign["status"]) => api.campaigns.setStatus(c.id, s), { invalidate: inv, success: t("camp.statusUpdated") });
  const upd = useApiMutation((v: { kid: string; isActive: boolean }) => api.campaigns.updateCreative(c.id, v.kid, { isActive: v.isActive }), { invalidate: inv });
  const del = useApiMutation((kid: string) => api.campaigns.deleteCreative(c.id, kid), { invalidate: inv, success: t("camp.adDeleted") });
  const left = c.budget - c.spent;
  const [adding, setAdding] = useState(false);
  const en = getLang() === "en";
  const exhausted = c.status === "stopped" || (c.budget > 0 && left <= 0);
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
      {c.status !== "rejected" && (
        <div className="mb-7">
          {!adding ? (
            <button className={`${btnPrimary} w-full`} onClick={() => setAdding(true)}>
              {exhausted ? (en ? "Recharge the campaign" : "Recharger la campagne") : (en ? "Add funds" : "Ajouter du solde")}
            </button>
          ) : (
            <div className={`${card} space-y-3`}>
              <div className="grid grid-cols-4 gap-2">{[3, 5, 10, 25].map((n) => <button key={n} className={btnGhost} onClick={() => setAmount(String(n))}>{n} $</button>)}</div>
              <input type="number" inputMode="decimal" className={`${inputCls} num`} value={amount} onChange={(e) => setAmount(e.target.value)} aria-label={t("camp.amount")} />
              <button className={`${btnPrimary} w-full`} disabled={fund.isPending || Number(amount) < LIMITS.minCampaignTopUp} onClick={() => fund.mutate(Number(amount), { onSuccess: () => setAdding(false) })}>{t("camp.add")}</button>
              <p className="text-[12px] text-subtle">{en ? `Minimum $${LIMITS.minCampaignTopUp}, taken from your balance. ` : `Minimum ${LIMITS.minCampaignTopUp} $, pris sur ton solde. `}<Link to="/app/wallet/recharger" className="font-semibold text-primary">{en ? "Top up my balance" : "Recharger mon solde"}</Link></p>
            </div>
          )}
        </div>
      )}
      <StatsChart money="spend" series={daily.data?.series} />
      <PlacementsLink campaignId={c.id} />
      {c.status !== "stopped" && (
        <Section title="Budget">
          <div className="flex gap-2">
            {c.status === "active" ? <button className={btnGhost} onClick={() => status.mutate("paused")}>{t("camp.pause")}</button> : <button className={btnPrimary} disabled={left <= 0 || status.isPending} onClick={() => status.mutate("active")}>{t("x.start")}</button>}
            <button className="pressable min-h-11 rounded-xl bg-red-600 px-4 text-[14px] font-semibold text-white" onClick={() => { if (confirm(t("camp.stopTheCampaignThe"))) status.mutate("stopped"); }}>{t("camp.stop")}</button>
          </div>
          {c.status !== "active" && left <= 0 && <p className="mt-2 text-[12px] text-warning">{t("x.fundToStart")}</p>}
        </Section>
      )}
      <Settings c={c} />
      {editing && (
        <RichEditor campaignId={c.id} creativeId={editing === "new" ? null : editing} fallbackUrl={c.destinationUrl ?? ""}
          legacy={c.creatives.find((k) => k.id === editing)} onClose={() => setEditing(null)} />
      )}
      <Section title={t("camp.adsCount", { n: c.creatives.length, max: LIMITS.maxCreatives })}>
        <div className="space-y-2">
          {c.creatives.map((k) => (
            <div key={k.id} className={card}>
              {k.imageUrl && <img src={k.imageUrl} alt="" className="mb-3 max-h-56 w-full rounded-2xl object-cover" />}
              <div className="ad-html break-words text-[14px]" dangerouslySetInnerHTML={{ __html: sanitizeAdHtml(k.copy) }} />
              <p className="mt-2 inline-block rounded-lg bg-primary/15 px-3 py-1 text-[12px] font-semibold text-primary">{k.buttonLabel}</p>
              <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-[12px] text-subtle">
                <span className="num">{t("camp.viewsClicks", { views: fmtInt(k.served), clicks: fmtInt(k.clicks) })}{k.served > 0 ? `, CTR ${((k.clicks / k.served) * 100).toFixed(2)} %` : ""}</span>
                <div className="flex gap-3">
                  <button className="pressable flex items-center gap-1 font-semibold text-primary" onClick={() => setEditing(k.id)}><Pencil className="h-4 w-4" />{getLang() === "en" ? "Edit" : "Modifier"}</button>
                  <button className="pressable font-semibold text-primary" onClick={() => upd.mutate({ kid: k.id, isActive: !k.isActive })}>{k.isActive ? t("camp.deactivate") : t("camp.activate")}</button>
                  {c.creatives.length > 1 && <button aria-label={t("common.delete")} className="pressable text-danger" onClick={() => del.mutate(k.id)}><Trash2 className="h-4 w-4" /></button>}
                </div>
              </div>
            </div>
          ))}
          {c.creatives.length < LIMITS.maxCreatives && (
            <button className={`${btnPrimary} w-full`} onClick={() => setEditing("new")}>Créer une publication</button>
          )}
        </div>
      </Section>
    </>
  );
}

function Settings({ c }: { c: Campaign }) {
  const en = getLang() === "en";
  const [cpm, setCpm] = useState(String(Number(c.cpm)));
  const [cpc, setCpc] = useState(String(Number(c.cpc ?? 0.013)));
  const [cap, setCap] = useState(c.dailyBudget ? String(Number(c.dailyBudget)) : "");
  const save = useApiMutation(
    () => api.campaigns.updateSettings(c.id, { cpm: Number(cpm), cpc: Number(cpc), ...(cap ? { dailyBudget: Number(cap) } : {}) }),
    { invalidate: [["campaign", c.id], ["campaigns"]], success: en ? "Settings saved" : "Réglages enregistrés" },
  );
  const rows = [
    ["Format", c.format === "mixed" ? (en ? "Mixed" : "Mixte") : c.format === "channel" ? t("camp.channelPost") : t("camp.interstitial")],
    [t("camp.targetLanguage"), LANGUAGES.find((l) => l.code === c.language)?.label ?? c.language],
    [en ? "Topic" : "Thématique", CATEGORIES.find((k) => k.code === c.category)?.label ?? t("camp.all")],
    [en ? "Posts published" : "Posts publiés", fmtInt(c.postsCount ?? 0)],
    [en ? "Total budget" : "Budget total", fmtUsd(c.budget)],
    [en ? "Created on" : "Créée le", new Date(c.createdAt).toLocaleDateString(en ? "en-GB" : "fr-FR")],
  ];
  const field = (label: string, value: string, set: (v: string) => void) => (
    <label className="block text-[13px] font-semibold">{label}<input type="number" inputMode="decimal" className={`${inputCls} num mt-1`} value={value} onChange={(e) => set(e.target.value)} /></label>
  );
  return (
    <Section title={en ? "Settings" : "Réglages"}>
      <div className={`${card} space-y-3`}>
        <dl className="space-y-1 text-[13px]">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-subtle">{k}</dt><dd className="text-right">{v}</dd></div>)}</dl>
        {field(en ? "CPM ($ per 1,000 views)" : "CPM ($ pour 1 000 vues)", cpm, setCpm)}
        {field(en ? "CPC ($ per click)" : "CPC ($ par clic)", cpc, setCpc)}
        {field(en ? "Daily cap ($, min. 1.80)" : "Plafond par jour ($, min. 1,80)", cap, setCap)}
        <button className={`${btnPrimary} w-full`} disabled={save.isPending} onClick={() => save.mutate(undefined)}>{en ? "Save" : "Enregistrer"}</button>
      </div>
    </Section>
  );
}
