import { ArrowDown, ArrowRight, Check, Megaphone, Radio, Rocket, Sparkles, Users, WalletCards, Zap } from "lucide-react";
import { useT } from "@/i18n";
import { Reveal } from "./Reveal";
import { TelegramAdPreview } from "./LandingMocks";
import { Cta, SectionShell } from "./LandingUI";

export function LandingHero() {
  const { t } = useT();
  const categories = ["categoryCrypto", "categoryGaming", "categoryNews", "categoryEcommerce", "categoryEducation", "categoryTech"];
  return <>
    <section className="landing-hero relative isolate min-h-[calc(100svh-76px)] overflow-hidden">
      <div className="landing-aurora pointer-events-none absolute inset-0 -z-20" />
      <div className="landing-grid pointer-events-none absolute inset-0 -z-10 opacity-50 [mask-image:linear-gradient(to_bottom,black,transparent_88%)]" />
      <div className="landing-orb landing-orb-one" /><div className="landing-orb landing-orb-two" />
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 pb-20 pt-14 lg:grid-cols-[1.02fr_0.98fr] lg:px-8 lg:pb-24 lg:pt-20">
        <div className="relative z-10 text-center lg:text-left">
          <Reveal><span className="landing-kicker inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/[0.09] px-4 py-2.5 text-[11px] font-bold text-primary sm:text-[12px]"><span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60"/><span className="relative h-2 w-2 rounded-full bg-success"/></span>{t("landing.badge")}</span></Reveal>
          <Reveal delay={80}><h1 className="mx-auto mt-7 max-w-[760px] font-display text-[43px] font-bold leading-[1.02] tracking-[-0.06em] sm:text-[60px] lg:mx-0 lg:text-[68px] xl:text-[76px]">{t("landing.titleLead")} <span className="text-gradient-brand">{t("landing.titleAccent")}</span></h1></Reveal>
          <Reveal delay={150}><p className="mx-auto mt-7 max-w-xl text-[16px] leading-[1.8] text-muted-foreground sm:text-[18px] lg:mx-0">{t("landing.subtitle")}</p></Reveal>
          <Reveal delay={220}><div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row lg:justify-start"><Cta to="/login" role="advertiser">{t("landing.ctaAdvertiser")}</Cta><Cta to="/login" role="publisher" secondary>{t("landing.ctaPublisher")}</Cta></div></Reveal>
          <a href="/guide" className="mt-4 inline-block min-h-11 text-[14px] font-semibold text-primary underline underline-offset-4">{t("guide.nav")}</a>
          <Reveal delay={280}><div className="mt-8 flex flex-wrap justify-center gap-x-5 gap-y-3 text-[12px] text-subtle lg:justify-start">{["heroProof1", "heroProof2", "heroProof3"].map(k => <span key={k} className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-success" />{t(`landing.${k}`)}</span>)}</div></Reveal>
          <Reveal delay={340}><div className="mt-10 flex flex-wrap items-center justify-center gap-3 lg:justify-start"><span className="text-[10px] font-bold uppercase tracking-[.18em] text-subtle">{t("landing.heroChoose")}</span><a href="#annonceurs" className="landing-role-link"><Megaphone className="h-3.5 w-3.5"/>{t("landing.navAdvertisers")}<ArrowRight className="h-3 w-3"/></a><a href="#editeurs" className="landing-role-link"><Radio className="h-3.5 w-3.5"/>{t("landing.navPublishers")}<ArrowRight className="h-3 w-3"/></a></div></Reveal>
        </div>
        <Reveal delay={180} className="relative px-2 py-8 sm:px-10 lg:px-0"><div className="landing-visual-glow"/><div className="absolute left-1/2 top-1/2 -z-10 h-[78%] w-[78%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary/10"/><TelegramAdPreview /><div className="landing-visual-caption"><Sparkles className="h-3.5 w-3.5 text-primary"/>{t("landing.heroVisualCaption")}</div></Reveal>
      </div>
      <a href="#chiffres" className="absolute bottom-5 left-1/2 hidden -translate-x-1/2 items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-subtle lg:flex">{t("landing.heroScroll")}<ArrowDown className="h-3.5 w-3.5 animate-bounce" /></a>
    </section>
    <div className="landing-category-band border-y border-border py-5"><p className="text-center text-[10px] font-bold uppercase tracking-[0.18em] text-subtle">{t("landing.categoriesLine")}</p><div className="marquee-mask mt-4 overflow-hidden"><div className="marquee-track flex w-max gap-3">{[...categories, ...categories].map((k, i) => <span key={`${k}-${i}`} className="rounded-full border border-border/80 bg-background/70 px-5 py-2.5 text-[12px] font-semibold text-muted-foreground backdrop-blur">{t(`landing.${k}`)}</span>)}</div></div></div>
  </>;
}

export function StatsStrip() {
  const { t } = useT();
  const stats = [["statLaunch", Rocket], ["statMin", Users], ["statPost", Zap], ["statWallet", WalletCards]] as const;
  return <SectionShell id="chiffres" className="landing-stats"><Reveal><div className="landing-stats-intro"><span className="landing-mini-label">{t("landing.statsEyebrow")}</span><h2 className="mt-3 font-display text-[30px] font-bold tracking-[-.04em] sm:text-[40px]">{t("landing.statsTitle")}</h2><p className="mt-3 text-[14px] text-muted-foreground">{t("landing.statsSubtitle")}</p></div></Reveal><div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{stats.map(([key, Icon], i) => <Reveal key={key} delay={i * 70}><div className="landing-stat-card card-hover h-full rounded-[26px] border border-border bg-surface p-6"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Icon className="h-5 w-5" /></span><p className="num mt-7 font-display text-[34px] font-bold tracking-tight">{t(`landing.${key}`)}</p><p className="mt-2 text-[13px] leading-relaxed text-subtle">{t(`landing.${key}Label`)}</p></div></Reveal>)}</div></SectionShell>;
}
