import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, BadgeCheck, Check, CircleDollarSign, Eye, Radio, ShieldCheck, Users } from "lucide-react";
import { api } from "@/lib/api/endpoints";
import { q, useApiMutation } from "@/hooks/use-api";
import { PageHeader, Section, StatCard, btnGhost, btnPrimary } from "@/components/app/PageHeader";
import { Q, card } from "@/components/app/Q";
import { StatusBadge } from "@/components/app/StatusBadge";
import { ChannelLogo } from "@/components/app/ChannelLogo";
import { fmtDate, fmtInt, fmtUsd } from "@/lib/format";
import { LIMITS, POSTING_BOT, categoryLabel, languageLabel } from "@/lib/constants";
import { seo } from "@/components/public/PublicShell";
import { useT } from "@/i18n";
import type { Channel } from "@/lib/api/types";

export const Route = createFileRoute("/app/gere/chaine/$channelId")({
  head: () => seo("Statistiques de la chaîne — AdsKinz", "Suis la diffusion, les vues et les revenus de ta chaîne Telegram."),
  component: Detail,
});

function Detail() {
  const { channelId } = Route.useParams();
  const c = useQuery(q.channel(channelId));
  return <div className="mx-auto max-w-4xl animate-fade-in-up"><PageHeader eyebrow="Chaîne Telegram" title={c.data?.title ?? "Chaîne"} backTo="/app/gere" action={c.data && <StatusBadge status={c.data.status} />} /><Q q={c}>{(d) => <Body c={d} />}</Q></div>;
}

function Body({ c }: { c: Channel }) {
  const inv = [["channel", c.id], ["channels"]];
  const stats = useQuery({ ...q.channelStats(c.id), refetchInterval: 60_000 });
  const start = useApiMutation(() => api.channels.start(c.id), { invalidate: inv, success: "Diffusion démarrée" });
  const { t } = useT();
  const deactivate = useApiMutation(() => api.channels.setPaused(c.id, true), { invalidate: inv, success: t("chan.deactivated") });
  const reactivate = useApiMutation(() => api.channels.setPaused(c.id, false), { invalidate: inv, success: t("chan.reactivated") });
  const upd = useApiMutation((n: number) => api.channels.update(c.id, { adsPerDay: n }), { invalidate: inv, success: "Enregistré" });
  const verify = useApiMutation(() => api.channels.verifyBot(c.id), { invalidate: inv, success: "Vérification terminée" });
  const timeline = ["Soumise", "Validée", "Démarrée", "Confiance", "Active"];
  const stage = c.status === "pending_moderation" || c.status === "rejected" ? 0 : c.status === "approved_not_started" ? 1 : c.status === "building_trust" ? 3 : c.status === "active" ? 4 : 2;
  return <>
    <div className={`${card} mb-5 flex items-center gap-4`}><ChannelLogo src={c.logoUrl} name={c.title} className="h-16 w-16" textClass="text-[24px]" /><div className="min-w-0"><p className="truncate text-[16px] font-semibold">{c.title}</p><p className="num mt-1 text-[12px] text-subtle">{fmtInt(c.subscribers)} abonnés</p></div></div>
    {c.status === "suspended" && <div className="mb-4 rounded-3xl border border-danger/30 bg-danger/10 p-4 text-[13px]">{c.suspendReason === "bot_not_admin" ? `@${POSTING_BOT} n'est plus administrateur. Remets-le admin pour relancer les annonces.` : `Ta chaîne est passée sous ${LIMITS.minChannelSubscribers} abonnés.`}</div>}
    <div className={`${card} mb-5 overflow-x-auto`}><div className="flex min-w-[580px] items-center">{timeline.map((label, i) => <div key={label} className="flex flex-1 items-center last:flex-none"><div className="flex flex-col items-center gap-2"><span className={`flex h-8 w-8 items-center justify-center rounded-full border text-[11px] font-bold ${i <= stage ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-subtle"}`}>{i < stage ? <Check className="h-4 w-4" /> : i + 1}</span><span className={`whitespace-nowrap text-[10px] ${i <= stage ? "text-foreground" : "text-subtle"}`}>{label}</span></div>{i < timeline.length - 1 && <div className={`mx-2 mb-6 h-0.5 flex-1 ${i < stage ? "bg-primary" : "bg-border"}`} />}</div>)}</div>{c.status === "building_trust" && c.trustEndsAt && <p className="mt-4 text-center text-[12px] text-magenta">Période de confiance jusqu'au {fmtDate(c.trustEndsAt)} · 1 annonce / jour</p>}</div>
    {c.status === "pending_moderation" && <p className={`${card} mb-5 text-[13px] text-muted-foreground`}>Notre équipe vérifie ta chaîne. Tu recevras une notification sous 24 h.</p>}
    <div className="mb-6 space-y-2">
      {c.status === "approved_not_started" && <button className={`${btnPrimary} w-full`} onClick={() => start.mutate(undefined)}><Radio className="h-4 w-4" />Démarrer la diffusion</button>}
      {(c.status === "active" || c.status === "building_trust") && <button disabled={deactivate.isPending} className={`${btnGhost} w-full`} onClick={() => deactivate.mutate(undefined)}>{t("chan.deactivate")}</button>}
      {c.status === "suspended" && c.suspendReason === null && <button disabled={reactivate.isPending} className={`${btnPrimary} w-full`} onClick={() => reactivate.mutate(undefined)}>{t("chan.reactivate")}</button>}
    </div>
    <div className="mb-7 grid grid-cols-2 gap-3 lg:grid-cols-4"><StatCard label="Abonnés" value={fmtInt(c.subscribers)} icon={Users} /><StatCard label="Vues" value={fmtInt(c.views)} icon={Eye} /><StatCard label="Gagné" value={fmtUsd(c.earned)} icon={CircleDollarSign} /><StatCard label="Pubs / jour" value={String(c.adsPerDay)} icon={Activity} /></div>
    <div className="grid items-start gap-6 lg:grid-cols-[1.4fr_0.6fr]">
      <Section title="Performances" subtitle="Mises à jour toutes les minutes."><Q q={stats}>{(st) => <div className="grid grid-cols-2 gap-3"><StatCard label="Vues 24 h" value={fmtInt(st.last24hImpressions)} icon={Eye} /><StatCard label="Gagné 24 h" value={fmtUsd(st.last24hEarnings)} icon={CircleDollarSign} /><StatCard label="CTR" value={`${(st.ctr * (st.ctr <= 1 ? 100 : 1)).toFixed(2)} %`} icon={Activity} /><StatCard label="CPM effectif" value={fmtUsd(st.effectiveCpm)} icon={CircleDollarSign} /><StatCard label="Clics au total" value={fmtInt(st.lifetimeClicks)} icon={Activity} /><StatCard label="Annonces aujourd'hui" value={`${st.adsToday} / ${st.effectiveMaxAdsPerDay}`} icon={Radio} /></div>}</Q></Section>
      <Section title="Accès au canal"><div className={card}>{c.botAdminVerified ? <><ShieldCheck className="h-6 w-6 text-success" /><p className="mt-3 text-[14px] font-semibold">@{POSTING_BOT}</p><div className="mt-3 space-y-2 text-[12px] text-muted-foreground"><p className="flex items-center gap-2"><BadgeCheck className="h-4 w-4 text-success" />Administrateur</p><p className="flex items-center gap-2"><BadgeCheck className="h-4 w-4 text-success" />Peut publier et supprimer</p></div></> : <><ShieldCheck className="h-6 w-6 text-warning" /><p className="mt-3 text-[14px] font-semibold">Autorisations manquantes</p><p className="mt-2 text-[12px] text-muted-foreground">Ajoute @{POSTING_BOT} comme administrateur avec les droits de publier et de supprimer des messages, puis relance la vérification.</p></>}<button disabled={verify.isPending} onClick={() => verify.mutate(undefined)} className={`${btnGhost} mt-4 w-full`}>{verify.isPending ? "Vérification…" : "Vérifier maintenant"}</button></div></Section>
    </div>
    <Section title="Réglages de diffusion"><div className={`${card} space-y-4`}><p className="text-[13px] text-muted-foreground">{languageLabel(c.language)} · {categoryLabel(c.category)}</p><div className="flex gap-2">{Array.from({ length: LIMITS.maxAdsPerDay }, (_, i) => i + 1).map((n) => <button key={n} onClick={() => upd.mutate(n)} className={`${n === c.adsPerDay ? btnPrimary : btnGhost} flex-1`}>{n}/jour</button>)}</div></div></Section>
    <DangerZone c={c} />
  </>;
}

function DangerZone({ c }: { c: Channel }) {
  const { t } = useT();
  const navigate = useNavigate();
  const [ask, setAsk] = useState(false);
  const del = useApiMutation(() => api.channels.archive(c.id), { invalidate: [["channels"], ["channel", c.id]], success: t("chan.deleted"), onSuccess: () => navigate({ to: "/app/gere" }) });
  if (c.status === "archived") return null;
  return (
    <Section title={t("chan.danger")}>
      <div className={`${card} border-danger/30`}>
        {!ask ? <button className={`${btnGhost} w-full text-danger`} onClick={() => setAsk(true)}>{t("chan.delete")}</button> : <div className="space-y-3"><p className="font-semibold">{t("chan.deleteTitle")}</p><p className="text-[13px] text-muted-foreground">{t("chan.deleteText")}</p><div className="flex gap-2"><button disabled={del.isPending} onClick={() => del.mutate(undefined)} className="pressable inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-danger px-4 text-[14px] font-semibold text-white disabled:opacity-50">{t("chan.deleteConfirm")}</button><button className={btnGhost} onClick={() => setAsk(false)}>{t("chan.cancel")}</button></div></div>}
      </div>
    </Section>
  );
}
