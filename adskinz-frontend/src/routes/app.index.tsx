import { AiCard } from "@/components/app/AiCard";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowDownToLine, ArrowRight, ArrowUpRight, CircleDollarSign, Copy, Crown, Eye, Gift, Megaphone, MousePointer2, Plus, Radio, Smartphone, Sparkles, WalletCards } from "lucide-react";
import { toast } from "sonner";
import { q } from "@/hooks/use-api";
import { useAuth } from "@/lib/auth";
import { PageHeader, Section, StatCard, btnGhost, btnPrimary } from "@/components/app/PageHeader";
import { Q, Empty, card, rowCard } from "@/components/app/Q";
import { StatusBadge } from "@/components/app/StatusBadge";
import { StartChecklist } from "@/components/app/StartChecklist";
import { StatsChart } from "@/components/app/StatsChart";
import { Ledger } from "@/components/app/Ledger";
import { fmtInt, fmtUsd } from "@/lib/format";
import { seo } from "@/components/public/PublicShell";
import { t } from "@/i18n";

export const Route = createFileRoute("/app/")({
  head: () => seo("Tableau de bord — AdsKinz", "Suis tes campagnes, tes chaînes et tes revenus AdsKinz en un coup d'œil."),
  component: Home,
});

function Home() {
  const { user, activeMode } = useAuth();
  const adv = activeMode === "advertiser";
  const wallet = useQuery(q.wallet);
  const advStats = useQuery({ ...q.advStats, enabled: adv });
  const pubStats = useQuery({ ...q.pubStats, enabled: !adv });
  const camps = useQuery({ ...q.campaigns, enabled: adv });
  const chans = useQuery({ ...q.channels, enabled: !adv });
  const apps = useQuery({ ...q.miniapps, enabled: !adv });
  const ledger = useQuery(q.ledger);
  const refs = useQuery({ ...q.referrals(activeMode), enabled: !adv });
  const sortedCampaigns = [...(camps.data ?? [])].sort((a, b) => Number(a.budget > 0) - Number(b.budget > 0));
  const activeChannels = (chans.data ?? []).filter((c) => c.status === "active").length;
  const activeApps = (apps.data ?? []).filter((a) => a.status === "active").length;
  return (
    <div className="animate-fade-in-up">
      <PageHeader eyebrow={adv ? t("dash.advertiserDashboard") : t("dash.publisherDashboard")} title={`Salut ${user?.displayName ?? ""} 👋`} subtitle={adv ? t("dash.yourCampaignsBudgetAnd") : t("dash.yourAudienceWorksFor")} action={<Link to={adv ? "/app/campagne/nouvelle" : "/app/gere/chaine/nouvelle"} className={`${btnPrimary} hidden sm:inline-flex`}><Plus className="h-4 w-4" />{adv ? t("dash.create") : t("camp.add")}</Link>} />
      <div className="mb-8 grid gap-4 xl:grid-cols-[1.45fr_0.55fr]">
        <Q q={wallet}>{(w) => (
          <div className="hero-panel rounded-[30px] p-6 text-primary-foreground sm:p-8">
            <div className="relative z-10 flex h-full flex-col">
              <div className="flex items-center justify-between gap-3"><p className="text-[11px] font-bold uppercase tracking-[0.18em] opacity-80">{adv ? t("dash.availableBalance") : t("dash.readyToWithdraw")}</p><span className="rounded-full bg-primary-foreground/15 px-3 py-1 text-[10px] font-semibold">Wallet AdsKinz</span></div>
              <p className="num mt-5 font-display text-[42px] font-bold tracking-[-0.04em] sm:text-[52px]">{fmtUsd(adv ? w.total : w.withdrawable)}</p>
              <div className="mt-5 flex gap-8 border-t border-primary-foreground/20 pt-4">
                <div><p className="text-[10px] uppercase tracking-wider opacity-70">{adv ? t("landing.walletDeposit") : t("status.awaiting_confirmation")}</p><p className="num mt-1 text-[15px] font-semibold">{fmtUsd(adv ? w.deposited : w.held)}</p></div>
                <div><p className="text-[10px] uppercase tracking-wider opacity-70">{adv ? t("landing.walletEarn") : t("dash.totalEarned")}</p><p className="num mt-1 text-[15px] font-semibold">{fmtUsd(w.earned)}</p></div>
              </div>
              <div className="mt-6 flex flex-wrap gap-2">
                {adv ? <><Link to="/app/wallet/recharger" className="pressable inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary-foreground px-4 text-[13px] font-bold text-primary"><Plus className="h-4 w-4" />{t("dash.topUp")}</Link><Link to="/app/campagne/nouvelle" className="pressable inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary-foreground/15 px-4 text-[13px] font-bold"><Megaphone className="h-4 w-4" />{t("camp.newCampaign")}</Link></> : <><Link to="/app/wallet/retirer" className="pressable inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary-foreground px-4 text-[13px] font-bold text-primary"><ArrowDownToLine className="h-4 w-4" />{t("landing.walletWithdraw")}</Link><Link to="/app/wallet/echanger" className="pressable inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary-foreground/15 px-4 text-[13px] font-bold"><ArrowRight className="h-4 w-4" />{t("landing.walletExchange")}</Link></>}
              </div>
            </div>
            <WalletCards className="absolute -bottom-8 -right-5 -z-0 h-48 w-48 rotate-[-12deg] text-primary-foreground opacity-10" strokeWidth={1} />
          </div>
        )}</Q>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-1">
          <div className={`${card} flex flex-col justify-between`}>
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10 text-primary">{adv ? <Megaphone className="h-5 w-5" /> : <Radio className="h-5 w-5" />}</span>
            <div className="mt-5"><p className="text-[11px] uppercase tracking-wider text-subtle">{adv ? t("camp.campaigns") : t("dash.activeChannelsApps")}</p><p className="num mt-1 font-display text-[28px] font-bold">{adv ? (camps.data ?? []).filter((c) => c.status === "active").length : activeChannels + activeApps}</p><p className="mt-1 text-[11px] text-subtle">{adv ? t("dash.readyToRun") : t("dash.channelsApps", { c: activeChannels, a: activeApps })}</p></div>
          </div>
          <div className={`${card} flex flex-col justify-between`}>
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-magenta/10 text-magenta"><Sparkles className="h-5 w-5" /></span>
            <div className="mt-5"><p className="text-[11px] uppercase tracking-wider text-subtle">{adv ? "Format" : t("dash.payouts")}</p><p className="mt-1 font-display text-[20px] font-bold">{adv ? "Post + App" : "FCFA + USDT"}</p><p className="mt-1 text-[11px] text-subtle">{adv ? "une seule campagne" : t("dash.fromYourWallet")}</p></div>
          </div>
        </div>
      </div>

      <StartChecklist />
      {adv ? <StatsChart money="spend" series={advStats.data?.series} /> : <StatsChart money="earnings" series={pubStats.data?.series} />}

      {adv ? (
        <Section title={t("dash.overview")} subtitle={t("dash.theKeyNumbersNo")}>
          <Q q={advStats}>{(s) => <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label={t("dash.viewsThisMonth")} value={fmtInt(s.impressionsMonth)} icon={Eye} hint={t("dash.onYourDeliveries")} />
            <StatCard label={t("dash.clicks30d")} value={fmtInt(s.clicks30)} icon={MousePointer2} hint={t("dash.visitsGenerated")} />
            <StatCard label={t("landing.chartSpend")} value={fmtUsd(s.spend)} icon={CircleDollarSign} hint={t("dash.totalInProgress")} />
            <StatCard label={t("landing.chartCtr")} value={`${(s.ctr * 100).toFixed(2)} %`} icon={ArrowUpRight} hint={t("dash.clicksPerViews")} />
          </div>}</Q>
        </Section>
      ) : (
        <Section title={t("dash.overview")} subtitle={t("dash.theKeyNumbersNo")}>
          <Q q={pubStats}>{(s) => <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label={t("dash.views30d")} value={fmtInt(s.impressions30)} icon={Eye} hint={t("dash.onYourChannelsApps")} />
            <StatCard label={t("dash.clicks30d")} value={fmtInt(s.clicks30)} icon={MousePointer2} hint={t("dash.visitsGenerated")} />
            <StatCard label={t("dash.totalEarned")} value={fmtUsd(s.lifetimeEarnings)} icon={CircleDollarSign} hint={t("dash.sinceTheStart")} />
            <StatCard label={t("landing.chartCtr")} value={`${s.impressions30 ? ((s.clicks30 / s.impressions30) * 100).toFixed(2) : "0.00"} %`} icon={ArrowUpRight} hint={t("dash.clicksPerViews")} />
          </div>}</Q>
        </Section>
      )}

      {adv && <AiCard />}
      <div className="grid items-start gap-7 xl:grid-cols-[1.45fr_0.55fr]">
        <div>
          {adv ? <Section title={t("dash.campaignsToWatch")} action={<Link to="/app/campagne">{t("common.seeAll")} <ArrowRight className="inline h-3.5 w-3.5" /></Link>}>
            <Q q={camps} empty={<Empty text={t("dash.yourNextSuccessStarts")} action={<Link to="/app/campagne/nouvelle" className={btnPrimary}><Plus className="h-4 w-4" />{t("dash.createACampaign")}</Link>} />}>{(cs) => <div className="space-y-3">{(sortedCampaigns.length ? sortedCampaigns : cs).slice(0, 3).map((c) => {
              const progress = c.budget ? Math.min(100, (c.spent / c.budget) * 100) : 0;
              return <Link key={c.id} to="/app/campagne/$id" params={{ id: c.id }} className={`${rowCard} block`}>
                <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate font-semibold">{c.name}</p><p className="mt-1 text-[11px] text-subtle">{c.format === "channel" ? t("dash.postsInChannels") : t("landing.interTitle")}</p></div><StatusBadge status={c.budget === 0 ? "no_budget" : c.status} /></div>
                <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-background"><div className="h-full rounded-full gradient-brand" style={{ width: `${progress}%` }} /></div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-subtle"><span className="num">{t("dash.spentOf", { spent: fmtUsd(c.spent), budget: fmtUsd(c.budget) })}</span><span className="num">{t("mgmt.viewsN", { n: fmtInt(c.impressions) })}</span></div>
              </Link>;
            })}</div>}</Q>
          </Section> : <Section title={t("dash.yourChannels")} action={<Link to="/app/gere">{t("common.seeAll")} <ArrowRight className="inline h-3.5 w-3.5" /></Link>}>
            <Q q={chans} empty={<Empty text={t("dash.addYourFirstChannel")} action={<Link to="/app/gere/chaine/nouvelle" className={btnPrimary}><Plus className="h-4 w-4" />{t("chan.addAChannel")}</Link>} />}>{(cs) => <div className="space-y-3">{cs.slice(0, 3).map((c) => <Link key={c.id} to="/app/gere/chaine/$channelId" params={{ channelId: c.id }} className={rowCard}><div className="flex min-w-0 items-center gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 font-display font-bold text-primary">{c.title.charAt(0)}</span><div className="min-w-0"><p className="truncate font-semibold">{c.title}</p><p className="num text-[12px] text-subtle">{fmtInt(c.subscribers)} abonnés · {fmtUsd(c.earned)}</p></div></div><StatusBadge status={c.status} /></Link>)}</div>}</Q>
          </Section>}
          <Section title={t("dash.recentActivity")} action={<Link to="/app/wallet/historique">{t("dash.history")}</Link>}><Q q={ledger} empty={<Empty text={t("dash.noActivityYet")} />}>{(res) => <Ledger entries={res.items.slice(0, 5)} />}</Q></Section>
        </div>
        <aside className="space-y-4">
          {adv && advStats.data && !advStats.data.isPremium && <div className="rounded-[28px] border border-magenta/30 bg-magenta/10 p-5 surface-highlight"><span className="flex h-11 w-11 items-center justify-center rounded-2xl gradient-magenta text-magenta-foreground"><Crown className="h-5 w-5" /></span><h2 className="mt-4 font-display text-[20px] font-bold">{t("dash.goPremiumSpeed")}</h2><p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{t("dash.generateAiPostersAnd")}</p><div className="mt-4 flex items-end justify-between gap-3"><p className="num text-[13px] font-bold">9,99 $ <span className="font-normal text-subtle">{t("dash.30Days")}</span></p><Link to="/app/profil/premium" className="text-[13px] font-bold text-magenta">{t("dash.discover")}</Link></div></div>}
          {!adv && <Q q={refs}>{(r) => <div className={`${card} bg-magenta/5`}><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-magenta/15 text-magenta"><Gift className="h-5 w-5" /></span><h2 className="mt-4 font-display text-[20px] font-bold">{t("dash.shareThenEarn")}</h2><p className="mt-2 text-[13px] text-muted-foreground">{t("dash.commissionText", { pct: r.commissionRate * 100 })}</p><button onClick={() => navigator.clipboard.writeText(r.link).then(() => toast.success(t("dash.referralLinkCopied")))} className={`${btnGhost} mt-4 w-full justify-between`}><span>{r.code}</span><Copy className="h-4 w-4" /></button></div>}</Q>}
          <div className={`${card} dot-grid`}><Smartphone className="h-5 w-5 text-primary" /><p className="mt-3 text-[14px] font-bold">{t("dash.everythingStaysInTelegram")}</p><p className="mt-1 text-[12px] leading-relaxed text-subtle">{t("dash.yourAdsEarningsAnd")}</p></div>
        </aside>
      </div>
    </div>
  );
}
