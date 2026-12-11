import { Crown, LifeBuoy, ShieldCheck, Undo2, WalletCards, WandSparkles, Zap } from "lucide-react";
import { useT } from "@/i18n";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Reveal } from "./Reveal";
import { Cta, SectionHeading, SectionShell } from "./LandingUI";

export function PremiumSection() {
  const { t } = useT();
  const points = [[WandSparkles, 1], [Zap, 2], [Crown, 3]] as const;
  return (
    <SectionShell id="premium" className="bg-surface/20">
      <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
        <Reveal>
          <SectionHeading eyebrow={t("landing.premiumEyebrow")} title={t("landing.premiumTitle")} subtitle={t("landing.premiumSubtitle")} />
        </Reveal>
        <Reveal delay={120}>
          <article className="surface-highlight relative overflow-hidden rounded-[32px] border border-border bg-surface p-6 sm:p-8">
            <div className="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-primary/10 blur-3xl" />
            <div className="relative flex items-end justify-between gap-4">
              <div>
                <p className="num font-display text-[44px] font-bold leading-none tracking-tight">{t("landing.premiumPrice")}</p>
                <p className="mt-2 text-[12px] text-subtle">{t("landing.premiumPeriod")}</p>
              </div>
              <span className="rounded-full gradient-brand px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-primary-foreground">PRO</span>
            </div>
            <ul className="relative mt-8 space-y-4">
              {points.map(([Icon, n]) => (
                <li key={n} className="flex items-center gap-3 text-[14px] font-semibold">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon className="h-4 w-4" /></span>
                  {t(`landing.premiumPoint${n}`)}
                </li>
              ))}
            </ul>
            <div className="relative mt-8"><Cta to="/login" role="advertiser">{t("landing.premiumCta")}</Cta></div>
          </article>
        </Reveal>
      </div>
    </SectionShell>
  );
}

export function SecuritySection() {
  const { t } = useT();
  const items = [[ShieldCheck, 1], [WalletCards, 2], [Undo2, 3], [LifeBuoy, 4]] as const;
  return (
    <SectionShell id="securite">
      <Reveal><SectionHeading eyebrow={t("landing.securityEyebrow")} title={t("landing.securityTitle")} subtitle={t("landing.securitySubtitle")} center /></Reveal>
      <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {items.map(([Icon, n], i) => (
          <Reveal key={n} delay={i * 80}>
            <article className="card-hover surface-highlight h-full rounded-[30px] border border-border bg-surface p-6">
              <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${i % 2 ? "bg-magenta/10 text-magenta" : "bg-primary/10 text-primary"}`}><Icon className="h-5 w-5" /></span>
              <h3 className="mt-8 font-display text-[19px] font-bold">{t(`landing.security${n}Title`)}</h3>
              <p className="mt-3 text-[14px] leading-relaxed text-muted-foreground">{t(`landing.security${n}Desc`)}</p>
            </article>
          </Reveal>
        ))}
      </div>
    </SectionShell>
  );
}

export function UseCasesSection() {
  const { t } = useT();
  return (
    <SectionShell id="usages" className="bg-surface/20">
      <Reveal><SectionHeading eyebrow={t("landing.useCasesEyebrow")} title={t("landing.useCasesTitle")} subtitle={t("landing.useCasesSubtitle")} /></Reveal>
      <div className="mt-12 grid gap-4 md:grid-cols-2">
        {[1, 2, 3, 4].map((n, i) => (
          <Reveal key={n} delay={i * 80}>
            <article className="card-hover surface-highlight flex h-full gap-5 rounded-[30px] border border-border bg-surface p-6 sm:p-7">
              <span className="num font-display text-[34px] font-bold leading-none text-primary/40">0{n}</span>
              <div>
                <h3 className="font-display text-[20px] font-bold">{t(`landing.useCase${n}Title`)}</h3>
                <p className="mt-2.5 text-[14px] leading-relaxed text-muted-foreground">{t(`landing.useCase${n}Desc`)}</p>
              </div>
            </article>
          </Reveal>
        ))}
      </div>
    </SectionShell>
  );
}

export function FaqSection() {
  const { t } = useT();
  return (
    <SectionShell id="faq">
      <Reveal><SectionHeading eyebrow={t("landing.faqEyebrow")} title={t("landing.faqTitle")} subtitle={t("landing.faqSubtitle")} center /></Reveal>
      <Reveal delay={100}>
        <Accordion type="single" collapsible className="mx-auto mt-12 max-w-3xl space-y-3">
          {[1, 2, 3, 4, 5, 6, 7, 8].map(n => (
            <AccordionItem key={n} value={`q${n}`} className="rounded-2xl border border-border bg-surface px-5">
              <AccordionTrigger className="text-left text-[15px] font-bold">{t(`landing.q${n}`)}</AccordionTrigger>
              <AccordionContent className="text-[14px] leading-relaxed text-muted-foreground">{t(`landing.a${n}`)}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </Reveal>
    </SectionShell>
  );
}

export function FinalCta() {
  const { t } = useT();
  return (
    <SectionShell className="pb-24 sm:pb-28">
      <Reveal>
        <div className="hero-panel relative overflow-hidden rounded-[36px] px-6 py-14 text-center text-primary-foreground sm:px-12 sm:py-20">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] opacity-80">{t("landing.finalEyebrow")}</p>
          <h2 className="mx-auto mt-4 max-w-3xl font-display text-[34px] font-bold leading-[1.08] tracking-[-0.04em] sm:text-[48px]">{t("landing.finalTitle")}</h2>
          <p className="mx-auto mt-5 max-w-xl text-[15px] leading-relaxed opacity-90 sm:text-[17px]">{t("landing.finalSubtitle")}</p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Cta to="/login" secondary>{t("landing.finalCta")}</Cta>
            <a href="#fonctionnement" className="pressable inline-flex min-h-12 items-center justify-center rounded-2xl px-5 text-[14px] font-bold underline-offset-4 hover:underline">{t("landing.finalSecondary")}</a>
          </div>
        </div>
      </Reveal>
    </SectionShell>
  );
}
