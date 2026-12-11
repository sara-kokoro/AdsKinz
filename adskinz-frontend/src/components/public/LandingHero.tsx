import { ArrowDown, Check, Rocket, Users, WalletCards, Zap } from "lucide-react";
import { useT } from "@/i18n";
import { Reveal } from "./Reveal";
import { TelegramAdPreview } from "./LandingMocks";
import { Cta, SectionHeading, SectionShell } from "./LandingUI";

export function LandingHero() {
  const { t } = useT();
  const categories = ["categoryCrypto", "categoryGaming", "categoryNews", "categoryEcommerce", "categoryEducation", "categoryTech"];
  return <>
    <section className="relative min-h-[calc(100svh-76px)] overflow-hidden">
      <div className="landing-aurora pointer-events-none absolute inset-0 -z-20" />
      <div className="landing-grid pointer-events-none absolute inset-0 -z-10 opacity-50 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" />
      <div className="mx-auto grid max-w-7xl items-center gap-16 px-5 pb-20 pt-14 lg:grid-cols-[1.05fr_0.95fr] lg:px-8 lg:pb-24 lg:pt-20">
        <div className="text-center lg:text-left">
          <Reveal><span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3.5 py-2 text-[11px] font-bold text-primary sm:text-[12px]">{t("landing.badge")}</span></Reveal>
          <Reveal delay={80}><h1 className="mx-auto mt-7 max-w-4xl font-display text-[44px] font-bold leading-[1.01] tracking-[-0.055em] sm:text-[64px] lg:mx-0 lg:text-[70px] xl:text-[76px]">{t("landing.title")}</h1></Reveal>
          <Reveal delay={150}><p className="mx-auto mt-7 max-w-xl text-[16px] leading-relaxed text-muted-foreground sm:text-[18px] lg:mx-0">{t("landing.subtitle")}</p></Reveal>
          <Reveal delay={220}><div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row lg:justify-start"><Cta to="/login" role="advertiser">{t("landing.ctaAdvertiser")}</Cta><Cta to="/login" role="publisher" secondary>{t("landing.ctaPublisher")}</Cta></div></Reveal>
          <Reveal delay={280}><div className="mt-7 flex flex-wrap justify-center gap-x-5 gap-y-2 text-[12px] text-subtle lg:justify-start">{["heroProof1", "heroProof2", "heroProof3"].map(k => <span key={k} className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-success" />{t(`landing.${k}`)}</span>)}</div></Reveal>
        </div>
        <Reveal delay={180} className="px-2 py-8 sm:px-10 lg:px-0"><TelegramAdPreview /></Reveal>
      </div>
      <a href="#chiffres" className="absolute bottom-5 left-1/2 hidden -translate-x-1/2 items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-subtle lg:flex">{t("landing.heroScroll")}<ArrowDown className="h-3.5 w-3.5 animate-bounce" /></a>
    </section>
    <div className="border-y border-border bg-surface/30 py-5">
      <p className="text-center text-[10px] font-bold uppercase tracking-[0.18em] text-subtle">{t("landing.categoriesLine")}</p>
      <div className="marquee-mask mt-4 overflow-hidden"><div className="marquee-track flex w-max gap-3">{[...categories, ...categories].map((k, i) => <span key={`${k}-${i}`} className="rounded-full border border-border bg-background px-5 py-2.5 text-[12px] font-semibold text-muted-foreground">{t(`landing.${k}`)}</span>)}</div></div>
    </div>
  </>;
}

export function StatsStrip() {
  const { t } = useT();
  const stats = [["statLaunch", Rocket], ["statMin", Users], ["statPost", Zap], ["statWallet", WalletCards]] as const;
  return <SectionShell id="chiffres"><Reveal><SectionHeading eyebrow={t("landing.statsEyebrow")} title={t("landing.statsTitle")} subtitle={t("landing.statsSubtitle")} center /></Reveal><div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{stats.map(([key, Icon], i) => <Reveal key={key} delay={i * 70}><div className="card-hover surface-highlight h-full rounded-[28px] border border-border bg-surface p-6"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Icon className="h-5 w-5" /></span><p className="num mt-7 font-display text-[38px] font-bold tracking-tight">{t(`landing.${key}`)}</p><p className="mt-2 text-[13px] leading-relaxed text-subtle">{t(`landing.${key}Label`)}</p></div></Reveal>)}</div></SectionShell>;
}
