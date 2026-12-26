import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, BadgeCheck, Check, CircleDollarSign, Eye, Radio, ShieldCheck, Users } from "lucide-react";
import { api } from "@/lib/api/endpoints";
import { q, useApiMutation } from "@/hooks/use-api";
import { PageHeader, Section, StatCard, btnGhost, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { Q, card } from "@/components/app/Q";
import { StatsChart } from "@/components/app/StatsChart";
import { StatusBadge } from "@/components/app/StatusBadge";
import { ChannelLogo } from "@/components/app/ChannelLogo";
import { ChannelDetailsButton } from "@/components/app/ChannelDetailsSheet";
import { ChannelScheduleCard } from "@/components/app/ChannelSchedule";
import { reasonText } from "@/lib/channel-reason";
import { fmtDate, fmtInt, fmtUsd } from "@/lib/format";
import { LIMITS, POSTING_BOT, categoryLabel, languageLabel } from "@/lib/constants";
import { seo } from "@/components/public/PublicShell";
import { t, useT } from "@/i18n";
import type { Channel } from "@/lib/api/types";

export const Route = createFileRoute("/app/gere/chaine/$channelId")({
  head: () => seo("Statistiques de la chaîne — AdsKinz", "Suis la diffusion, les vues et les revenus de ta chaîne Telegram."),
  component: Detail,
});

function Detail() {
  const { channelId } = Route.useParams();
  const c = useQuery(q.channel(channelId));
  return <div className="mx-auto max-w-4xl animate-fade-in-up"><PageHeader eyebrow={t("chan.telegramChannel")} title={c.data?.title ?? t("chan.channel")} backTo="/app/gere" action={c.data && <StatusBadge status={c.data.status} />} /><Q q={c}>{(d) => <Body c={d} />}</Q></div>;
}

function Body({ c }: { c: Channel }) {
  const { t } = useT();
  const inv = [["channel", c.id], ["channels"]];
  const stats = useQuery({ ...q.channelStats(c.id), refetchInterval: 60_000 });
  const start = useApiMutation(() => api.channels.start(c.id), { invalidate: inv, success: t("chan.deliveryStarted") });
  const deactivate = useApiMutation(() => api.channels.setPaused(c.id, true), { invalidate: inv, success: t("chan.deactivated") });
  const reactivate = useApiMutation(() => api.channels.setPaused(c.id, false), { invalidate: inv, success: t("chan.reactivated") });
  const upd = useApiMutation((n: number) => api.channels.update(c.id, { adsPerDay: n }), { invalidate: inv, success: t("chan.saved") });
  const verify = useApiMutation(() => api.channels.verifyBot(c.id), { invalidate: inv, success: t("chan.checkComplete") });
  const timeline = [t("chan.submitted"), t("chan.approved"), t("chan.started"), t("chan.trust"), "Active"];
  const stage = c.status === "pending_moderation" || c.status === "rejected" ? 0 : c.status === "approved_not_started" ? 1 : c.status === "building_trust" ? 3 : c.status === "active" ? 4 : 2;
  return <>
    <div className={`${card} mb-5 flex items-center gap-4`}><ChannelLogo src={c.logoUrl} name={c.title} className="h-16 w-16" textClass="text-[24px]" /><div className="min-w-0"><p className="truncate text-[16px] font-semibold">{c.title}</p><p className="num mt-1 text-[12px] text-subtle">{t("ui.subscribersN", { n: fmtInt(c.subscribers) })}</p>{c.subscribersUpdatedAt && <p className="mt-0.5 text-[11px] text-subtle">{t("cd.subsUpdated")} · {fmtDate(c.subscribersUpdatedAt)}</p>}</div></div>
    {c.status === "suspended" && <div className="mb-4 rounded-3xl border border-danger/30 bg-danger/10 p-4 text-[13px]">{c.suspendReason === "bot_not_admin" ? t("chan.botNotAdmin", { bot: POSTING_BOT }) : t("chan.belowMin", { min: LIMITS.minChannelSubscribers })}</div>}
    {(c.status === "rejected" || (c.status === "suspended" && c.rejectionReason)) && <div className="mb-4 rounded-3xl border border-danger/30 bg-danger/10 p-4"><p className="text-[14px] font-semibold text-danger">{c.status === "rejected" ? t("cd.rejectedTitle") : t("cd.suspendedTitle")}</p><p className="mt-1 text-[13px] text-muted-foreground">{reasonText(c.rejectionReason) || t("cd.noReason")}</p></div>}
    <div className={`${card} mb-5 overflow-x-auto`}><div className="flex min-w-[580px] items-center">{timeline.map((label, i) => <div key={label} className="flex flex-1 items-center last:flex-none"><div className="flex flex-col items-center gap-2"><span className={`flex h-8 w-8 items-center justify-center rounded-full border text-[11px] font-bold ${i <= stage ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-subtle"}`}>{i < stage ? <Check className="h-4 w-4" /> : i + 1}</span><span className={`whitespace-nowrap text-[10px] ${i <= stage ? "text-foreground" : "text-subtle"}`}>{label}</span></div>{i < timeline.length - 1 && <div className={`mx-2 mb-6 h-0.5 flex-1 ${i < stage ? "bg-primary" : "bg-border"}`} />}</div>)}</div>{c.status === "building_trust" && c.trustEndsAt && <p className="mt-4 text-center text-[12px] text-magenta">{t("chan.trustUntil", { date: fmtDate(c.trustEndsAt) })}</p>}</div>
    {c.status === "pending_moderation" && <p className={`${card} mb-5 text-[13px] text-muted-foreground`}>{t("chan.ourTeamIsReviewing")}</p>}
    <div className="mb-6 space-y-2">
      {c.status === "approved_not_started" && <button className={`${btnPrimary} w-full`} onClick={() => start.mutate(undefined)}><Radio className="h-4 w-4" />{t("chan.startDelivery")}</button>}
      {(c.status === "active" || c.status === "building_trust") && <button disabled={deactivate.isPending} className={`${btnGhost} w-full`} onClick={() => deactivate.mutate(undefined)}>{t("chan.deactivate")}</button>}
      {c.status === "suspended" && c.suspendReason === null && <button disabled={reactivate.isPending} className={`${btnPrimary} w-full`} onClick={() => reactivate.mutate(undefined)}>{t("chan.reactivate")}</button>}
    </div>
    <div className="mb-6"><ChannelDetailsButton c={c} /></div>
    <div className="mb-7 grid grid-cols-2 gap-3 lg:grid-cols-4"><StatCard label={t("chan.subscribers")} value={fmtInt(c.subscribers)} icon={Users} /><StatCard label={t("landing.chartImpressions")} value={fmtInt(c.views)} icon={Eye} /><StatCard label={t("landing.walletEarn")} value={fmtUsd(c.earned)} icon={CircleDollarSign} /><StatCard label={t("chan.adsDay")} value={String(c.adsPerDay)} icon={Activity} /></div>
    <StatsChart money="earnings" series={stats.data?.series} />
    <div className="grid items-start gap-6 lg:grid-cols-[1.4fr_0.6fr]">
      <Section title={t("chan.performance")} subtitle={t("chan.updatedEveryMinute")}><Q q={stats}>{(st) => <div className="grid grid-cols-2 gap-3"><StatCard label={t("chan.views24h")} value={fmtInt(st.last24hImpressions)} icon={Eye} /><StatCard label={t("chan.earned24h")} value={fmtUsd(st.last24hEarnings)} icon={CircleDollarSign} /><StatCard label="CTR" value={`${(st.ctr * (st.ctr <= 1 ? 100 : 1)).toFixed(2)} %`} icon={Activity} /><StatCard label={t("chan.effectiveCpm")} value={fmtUsd(st.effectiveCpm)} icon={CircleDollarSign} /><StatCard label={t("chan.totalClicks")} value={fmtInt(st.lifetimeClicks)} icon={Activity} /><StatCard label={t("chan.adsToday")} value={`${st.adsToday} / ${st.effectiveMaxAdsPerDay}`} icon={Radio} /></div>}</Q></Section>
      <Section title={t("chan.channelAccess")}><div className={card}>{c.botAdminVerified ? <><ShieldCheck className="h-6 w-6 text-success" /><p className="mt-3 text-[14px] font-semibold">@{POSTING_BOT}</p><div className="mt-3 space-y-2 text-[12px] text-muted-foreground"><p className="flex items-center gap-2"><BadgeCheck className="h-4 w-4 text-success" />{t("chan.administrator")}</p><p className="flex items-center gap-2"><BadgeCheck className="h-4 w-4 text-success" />{t("chan.canPostAndDelete")}</p></div></> : <><ShieldCheck className="h-6 w-6 text-warning" /><p className="mt-3 text-[14px] font-semibold">{t("chan.missingPermissions")}</p><p className="mt-2 text-[12px] text-muted-foreground">{t("chan.addBotAdmin", { bot: POSTING_BOT })}</p></>}<button disabled={verify.isPending} onClick={() => verify.mutate(undefined)} className={`${btnGhost} mt-4 w-full`}>{verify.isPending ? t("chan.checking") : t("chan.checkNow")}</button></div></Section>
    </div>
    <Section title={t("chan.deliverySettings")}><div className={`${card} space-y-4`}><p className="text-[13px] text-muted-foreground">{languageLabel(c.language)} · {categoryLabel(c.category)}</p><div className="flex gap-2">{Array.from({ length: LIMITS.maxAdsPerDay }, (_, i) => i + 1).map((n) => <button key={n} onClick={() => upd.mutate(n)} className={`${n === c.adsPerDay ? btnPrimary : btnGhost} flex-1`}>{t("chan.perDay", { n })}</button>)}</div></div></Section>
    <ChannelScheduleCard c={c} />
    <AdminAccountCard c={c} />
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

function AdminAccountCard({ c }: { c: Channel }) {
  const { t } = useT();
  const [value, setValue] = useState(c.adminUsername ?? "");
  const clean = value.trim();
  const valid = clean === "" || /^@?[A-Za-z0-9_]{4,32}$/.test(clean);
  const save = useApiMutation(() => api.channels.update(c.id, { adminUsername: clean }), { invalidate: [["channel", c.id], ["channels"]], success: t("adm.saved") });
  return (
    <Section title={t("adm.title")}>
      <div className={`${card} space-y-3`}>
        <p className="text-[12px] text-muted-foreground">{t("adm.hint", { bot: POSTING_BOT })}</p>
        <p className="text-[13px]">{c.adminUsername ? <b>{c.adminUsername}</b> : <span className="text-subtle">{t("adm.notSet")}</span>}</p>
        <input className={inputCls} placeholder={t("adm.placeholder")} value={value} onChange={(e) => setValue(e.target.value)} autoCapitalize="none" autoCorrect="off" />
        {!valid && <p className="text-[12px] text-danger">{t("adm.invalid")}</p>}
        <button className={`${btnPrimary} w-full`} disabled={!valid || clean === (c.adminUsername ?? "") || save.isPending} onClick={() => save.mutate(undefined)}>{t("adm.save")}</button>
      </div>
    </Section>
  );
}
