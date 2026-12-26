import { ArrowDownToLine, ArrowRight, BadgeCheck, BarChart3, ChevronRight, CircleDollarSign, Image, Megaphone, MousePointer2, Plus, Radio, Send, Smartphone, WalletCards, Zap } from "lucide-react";
import { useT } from "@/i18n";

export function TelegramAdPreview() {
  const { t } = useT();
  return (
    <div className="relative mx-auto w-full max-w-[430px]">
      <div className="dot-grid absolute -inset-10 -z-10 opacity-40 [mask-image:radial-gradient(circle,black,transparent_72%)]" />
      <div className="landing-float rotate-2 rounded-[34px] border border-border bg-surface p-3 shadow-2xl shadow-primary/15 surface-highlight">
        <div className="rounded-[26px] bg-background p-4 sm:p-5">
          <div className="flex items-center gap-3 border-b border-border pb-4">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl gradient-brand"><Send className="h-5 w-5 text-primary-foreground" /></span>
            <div className="min-w-0"><p className="truncate text-[14px] font-bold">{t("landing.heroChannel")}</p><p className="num text-[11px] text-subtle">{t("landing.heroSubscribers")}</p></div>
            <span className="ml-auto flex items-center gap-1.5 rounded-full bg-success/10 px-2 py-1 text-[10px] font-semibold text-success"><span className="h-1.5 w-1.5 rounded-full bg-success" />{t("landing.heroOnline")}</span>
          </div>
          <div className="py-5">
            <div className="ml-auto max-w-[94%] rounded-3xl rounded-br-md border border-primary/15 bg-primary/10 p-4">
              <div className="mb-3 flex items-center gap-2 text-[11px] font-semibold text-primary"><BadgeCheck className="h-4 w-4" />{t("landing.heroSponsored")}</div>
              <div className="mb-4 flex h-28 items-center justify-center overflow-hidden rounded-2xl border border-primary/15 bg-surface dot-grid"><div className="flex h-16 w-16 rotate-6 items-center justify-center rounded-3xl gradient-brand shadow-xl shadow-primary/25"><Zap className="h-8 w-8 text-primary-foreground" /></div></div>
              <p className="text-[15px] font-semibold leading-relaxed">{t("landing.heroAdTitle")}<br /><span className="font-normal text-muted-foreground">{t("landing.heroAdBody")}</span></p>
              <button className="mt-4 w-full rounded-xl bg-primary py-2.5 text-[12px] font-bold text-primary-foreground">{t("landing.heroAdButton")}</button>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {([[BarChart3, "8 540", "heroViews"], [MousePointer2, "312", "heroClicks"], [Zap, "3,65 %", "heroCtr"]] as const).map(([Icon, value, key]) => <div key={key} className="rounded-2xl bg-surface p-3 text-center"><Icon className="mx-auto h-4 w-4 text-magenta" /><p className="num mt-2 text-[14px] font-bold">{value}</p><p className="text-[10px] text-subtle">{t(`landing.${key}`)}</p></div>)}
          </div>
        </div>
      </div>
      <div className="landing-float-delayed absolute -bottom-6 -left-3 -rotate-3 rounded-2xl border border-border bg-surface-elevated px-4 py-3 shadow-xl sm:-left-8"><p className="text-[10px] uppercase tracking-wider text-subtle">{t("landing.heroEarnings")}</p><p className="num mt-0.5 font-display text-[22px] font-bold text-success">+$14,20</p></div>
      <div className="absolute -right-2 -top-5 flex rotate-3 items-center gap-2 rounded-2xl border border-border bg-surface-elevated px-3 py-2.5 shadow-xl sm:-right-6"><span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-50" /><span className="relative h-2 w-2 rounded-full bg-success" /></span><div><p className="text-[11px] font-bold">{t("landing.heroFloating")}</p><p className="text-[9px] text-subtle">{t("landing.heroFloatingSub")}</p></div></div>
    </div>
  );
}

export function CampaignStudioMock() {
  const { t } = useT();
  return (
    <div className="overflow-hidden rounded-[30px] border border-border bg-background shadow-2xl shadow-background/60">
      <div className="flex items-center gap-2 border-b border-border bg-surface px-4 py-3"><span className="h-2.5 w-2.5 rounded-full bg-danger/70" /><span className="h-2.5 w-2.5 rounded-full bg-warning/70" /><span className="h-2.5 w-2.5 rounded-full bg-success/70" /><span className="ml-3 rounded-lg bg-background px-3 py-1 text-[10px] text-subtle">app.adskinz.me</span></div>
      <div className="grid sm:grid-cols-[120px_1fr]">
        <div className="hidden border-r border-border bg-surface/50 p-3 sm:block"><div className="mb-5 flex items-center gap-2 px-2"><span className="flex h-7 w-7 items-center justify-center rounded-lg gradient-brand text-[11px] font-bold text-primary-foreground">K</span><span className="text-[11px] font-bold">AdsKinz</span></div>{[[Megaphone, "Campagnes"], [BarChart3, "Statistiques"], [WalletCards, "Wallet"]].map(([Icon, label], i) => <div key={label as string} className={`mb-1 flex items-center gap-2 rounded-lg px-2 py-2 text-[9px] ${i === 0 ? "bg-primary/10 text-primary" : "text-subtle"}`}><Icon className="h-3 w-3" />{label as string}</div>)}</div>
        <div className="p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3"><div><p className="text-[9px] font-bold uppercase tracking-widest text-primary">Campaign studio</p><p className="mt-1 font-display text-[17px] font-bold">{t("landing.studioCampaign")}</p></div><span className="rounded-full bg-success/10 px-2.5 py-1 text-[9px] font-bold text-success">{t("landing.studioStatus")}</span></div>
          <div className="mt-4 grid grid-cols-3 gap-2">{[[t("landing.studioReach"), "8 540"], [t("landing.studioClicks"), "312"], ["CTR", "3,65 %"]].map(([label, value]) => <div key={label} className="rounded-xl border border-border bg-surface p-2.5"><p className="truncate text-[8px] uppercase tracking-wider text-subtle">{label}</p><p className="num mt-1 text-[14px] font-bold">{value}</p></div>)}</div>
          <div className="mt-4 rounded-2xl border border-border bg-surface p-3"><div className="flex justify-between text-[10px]"><span className="text-muted-foreground">{t("landing.studioBudget")}</span><span className="num font-bold">$68,40 / $100</span></div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-background"><div className="h-full w-[68%] rounded-full gradient-brand" /></div></div>
          <p className="mt-4 text-[10px] font-bold">{t("landing.studioVariations")}</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">{["A", "B"].map((v, i) => <div key={v} className={`rounded-2xl border p-3 ${i === 0 ? "border-primary/40 bg-primary/5" : "border-border bg-surface"}`}><div className="flex items-center justify-between"><span className="text-[9px] font-bold text-primary">{t(`landing.studioVariation${v}`)}</span><span className="num text-[8px] text-subtle">{i === 0 ? "3,65 %" : "2,91 %"}</span></div><p className="mt-2 line-clamp-2 text-[10px] leading-relaxed text-muted-foreground">{i === 0 ? t("landing.heroAdBody") : "Telegram, ton nouveau moyen de payer simplement."}</p><div className="mt-3 h-1 w-12 rounded-full bg-primary/40" /></div>)}</div>
        </div>
      </div>
    </div>
  );
}

export function PublisherMock() {
  const { t } = useT();
  const channels = [["publisherChannelA", "4 210", "+$14,20"], ["publisherChannelB", "8 940", "+$21,80"], ["publisherChannelC", "2 760", "+$8,60"]] as const;
  return (
    <div className="relative rounded-[30px] border border-border bg-surface p-4 shadow-2xl shadow-magenta/10 surface-highlight sm:p-5">
      <div className="flex items-center justify-between"><div><p className="font-display text-[18px] font-bold">{t("landing.publisherCardTitle")}</p><p className="text-[11px] text-subtle">{t("landing.publisherCardSubtitle")}</p></div><span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-magenta/10 text-magenta"><Radio className="h-5 w-5" /></span></div>
      <div className="mt-5 space-y-2">{channels.map(([key, subs, amount], i) => <div key={key} className="flex items-center gap-3 rounded-2xl border border-border bg-background/70 p-3"><span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-display text-[12px] font-bold ${i === 1 ? "bg-magenta/10 text-magenta" : "bg-primary/10 text-primary"}`}>{t(`landing.${key}`).charAt(0)}</span><div className="min-w-0 flex-1"><p className="truncate text-[12px] font-bold">{t(`landing.${key}`)}</p><p className="num text-[10px] text-subtle">{subs} · {t("landing.publisherActive")}</p></div><span className="num text-[12px] font-bold text-success">{amount}</span></div>)}</div>
      <div className="mt-4 grid grid-cols-2 gap-2"><div className="rounded-2xl bg-background/70 p-3"><p className="text-[9px] uppercase tracking-wider text-subtle">{t("landing.publisherEarnings")}</p><p className="num mt-1 font-display text-[20px] font-bold">$44,60</p></div><div className="rounded-2xl bg-background/70 p-3"><p className="text-[9px] uppercase tracking-wider text-subtle">{t("landing.publisherViews")}</p><p className="num mt-1 font-display text-[20px] font-bold">26 480</p></div></div>
      <div className="mt-4 flex h-11 items-center justify-center gap-2 rounded-xl gradient-magenta text-[12px] font-bold text-magenta-foreground"><ArrowDownToLine className="h-4 w-4" />{t("landing.publisherWithdraw")}</div>
    </div>
  );
}

export function WalletMock() {
  const { t } = useT();
  return (
    <div className="relative mx-auto max-w-md rounded-[30px] border border-border bg-surface p-5 shadow-2xl shadow-primary/10 surface-highlight">
      <div className="flex items-center justify-between"><p className="text-[12px] font-bold">{t("landing.walletPreview")}</p><WalletCards className="h-5 w-5 text-primary" /></div>
      <div className="hero-panel mt-4 rounded-[24px] p-5 text-primary-foreground"><p className="text-[10px] uppercase tracking-widest opacity-80">{t("landing.walletBalance")}</p><p className="num mt-2 font-display text-[36px] font-bold tracking-tight">$248,60</p><div className="mt-5 flex gap-7 border-t border-primary-foreground/20 pt-4"><div><p className="text-[9px] uppercase tracking-wider opacity-70">{t("landing.walletDeposit")}</p><p className="num mt-1 text-[13px] font-bold">$180,00</p></div><div><p className="text-[9px] uppercase tracking-wider opacity-70">{t("landing.walletEarn")}</p><p className="num mt-1 text-[13px] font-bold">$68,60</p></div></div></div>
      <div className="mt-3 grid grid-cols-2 gap-2"><div className="flex h-11 items-center justify-center gap-2 rounded-xl bg-primary text-[11px] font-bold text-primary-foreground"><Plus className="h-3.5 w-3.5" />{t("landing.walletWithdraw")}</div><div className="flex h-11 items-center justify-center gap-2 rounded-xl border border-border bg-background text-[11px] font-bold"><ArrowRight className="h-3.5 w-3.5" />{t("landing.walletExchange")}</div></div>
      <div className="mt-4 space-y-2">{[[CircleDollarSign, "USDT · TON", "+$50,00"], [CircleDollarSign, "USDT · TRC20", "+$25,00"]].map(([Icon, label, value]) => <div key={label as string} className="flex items-center gap-3 rounded-xl bg-background/60 p-3"><Icon className="h-4 w-4 text-primary" /><span className="text-[11px] font-semibold">{label as string}</span><span className="num ml-auto text-[11px] font-bold text-success">{value as string}</span></div>)}</div>
    </div>
  );
}

export function AnalyticsMock() {
  const { t } = useT();
  return (
    <div className="rounded-[30px] border border-border bg-surface p-5 shadow-2xl shadow-background/50 surface-highlight sm:p-6">
      <div className="flex items-start justify-between gap-3"><div><p className="font-display text-[17px] font-bold">{t("landing.chartTitle")}</p><p className="mt-1 text-[11px] text-subtle">{t("landing.chartPeriod")}</p></div><span className="flex items-center gap-1.5 rounded-full bg-success/10 px-3 py-1.5 text-[10px] font-bold text-success"><span className="h-1.5 w-1.5 rounded-full bg-success" />+18,4 %</span></div>
      <div className="mt-5 grid grid-cols-3 gap-2">{[[t("landing.chartImpressions"), "8 540"], [t("landing.chartClicks"), "312"], [t("landing.chartCtr"), "3,65 %"]].map(([label, value]) => <div key={label} className="rounded-xl bg-background/70 p-3"><p className="truncate text-[9px] uppercase tracking-wider text-subtle">{label}</p><p className="num mt-1 text-[16px] font-bold">{value}</p></div>)}</div>
      <div className="relative mt-5 h-48 overflow-hidden rounded-2xl border border-border bg-background/70 p-3"><div className="absolute inset-3 flex flex-col justify-between">{[0, 1, 2, 3].map(i => <div key={i} className="border-t border-border/60" />)}</div><svg viewBox="0 0 360 150" className="relative h-full w-full text-primary" preserveAspectRatio="none" aria-label={t("landing.chartTitle")}><path d="M0 128 C30 120,45 92,75 100 S120 58,150 72 S195 90,220 52 S265 30,290 42 S330 12,360 20 L360 150 L0 150 Z" fill="currentColor" opacity="0.09" /><path d="M0 128 C30 120,45 92,75 100 S120 58,150 72 S195 90,220 52 S265 30,290 42 S330 12,360 20" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg></div>
      <div className="mt-4 flex items-center justify-between rounded-2xl bg-background/70 p-3"><div className="flex items-center gap-2"><Image className="h-4 w-4 text-magenta" /><span className="text-[11px] font-semibold">{t("landing.studioVariationA")}</span></div><span className="flex items-center gap-1 text-[10px] font-bold text-primary">{t("landing.studioPreview")}<ChevronRight className="h-3 w-3" /></span></div>
    </div>
  );
}
