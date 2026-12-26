import { Check, Coins, Globe, History, LayoutGrid, Smartphone, Tag, Wallet } from "lucide-react";
import { useT } from "@/i18n";
import { AnalyticsMock, WalletMock } from "./LandingMocks";
import { Reveal } from "./Reveal";
import { SectionHeading, SectionShell } from "./LandingUI";

export function TargetingSection() {
  const { t } = useT();
  const items = [[Globe, "targetingLanguage", "targetingLanguageValue"], [Tag, "targetingCategory", "targetingCategoryValue"], [LayoutGrid, "targetingFormat", "targetingFormatValue"]] as const;
  return (
    <SectionShell id="ciblage" className="bg-surface/20">
      <Reveal><SectionHeading eyebrow={t("landing.targetingEyebrow")} title={t("landing.targetingTitle")} subtitle={t("landing.targetingSubtitle")} center /></Reveal>
      <div className="mt-12 grid gap-4 md:grid-cols-3">
        {items.map(([Icon, label, value], i) => (
          <Reveal key={label} delay={i * 90}>
            <article className="card-hover surface-highlight h-full rounded-[30px] border border-border bg-surface p-6 sm:p-7">
              <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${i === 1 ? "bg-magenta/10 text-magenta" : "bg-primary/10 text-primary"}`}><Icon className="h-5 w-5" /></span>
              <p className="mt-8 text-[11px] font-bold uppercase tracking-[0.18em] text-subtle">{t(`landing.${label}`)}</p>
              <h3 className="mt-2 font-display text-[22px] font-bold leading-snug">{t(`landing.${value}`)}</h3>
            </article>
          </Reveal>
        ))}
      </div>
      <Reveal delay={200}>
        <p className="mx-auto mt-6 flex max-w-2xl items-start justify-center gap-2 rounded-2xl bg-background/60 p-4 text-center text-[12px] leading-relaxed text-subtle"><Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />{t("landing.targetingNote")}</p>
      </Reveal>
    </SectionShell>
  );
}

export function PaymentsSection() {
  const { t } = useT();
  const items = [[Coins, "paymentCrypto"], [Smartphone, "paymentMobile"], [Wallet, "paymentWallet"], [History, "paymentTrace"]] as const;
  return (
    <SectionShell id="paiements">
      <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
        <Reveal className="order-2 lg:order-1">
          <div className="relative">
            <div className="absolute -inset-8 -z-10 rounded-full bg-primary/10 blur-3xl" />
            <WalletMock />
          </div>
        </Reveal>
        <Reveal delay={120} className="order-1 lg:order-2">
          <SectionHeading eyebrow={t("landing.paymentsEyebrow")} title={t("landing.paymentsTitle")} subtitle={t("landing.paymentsSubtitle")} />
          <div className="mt-7 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-surface/70 px-4 py-3">
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-subtle">USDT</span>
            <span className="flex items-center gap-2 rounded-full bg-background px-3 py-2 text-[12px] font-semibold"><img src="/networks/ton.png" alt="" className="h-5 w-5 rounded-full object-cover" /> TON</span>
            <span className="flex items-center gap-2 rounded-full bg-background px-3 py-2 text-[12px] font-semibold"><img src="/networks/bnb.png" alt="" className="h-5 w-5 rounded-full object-cover" /> BEP20</span>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {items.map(([Icon, key], i) => (
              <article key={key} className="rounded-2xl border border-border bg-surface p-5">
                <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${i % 2 ? "bg-magenta/10 text-magenta" : "bg-primary/10 text-primary"}`}><Icon className="h-4 w-4" /></span>
                <h3 className="mt-4 text-[15px] font-bold">{t(`landing.${key}Title`)}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{t(`landing.${key}Desc`)}</p>
              </article>
            ))}
          </div>
        </Reveal>
      </div>
    </SectionShell>
  );
}

export function AnalyticsSection() {
  const { t } = useT();
  return (
    <SectionShell id="statistiques" className="bg-surface/20">
      <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
        <Reveal>
          <SectionHeading eyebrow={t("landing.analyticsEyebrow")} title={t("landing.analyticsTitle")} subtitle={t("landing.analyticsSubtitle")} />
          <ul className="mt-9 space-y-4">
            {[1, 2, 3].map(n => (
              <li key={n} className="flex gap-3 text-[14px] leading-relaxed text-muted-foreground sm:text-[15px]">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-success/10 text-success"><Check className="h-3.5 w-3.5" /></span>
                {t(`landing.analyticsPoint${n}`)}
              </li>
            ))}
          </ul>
        </Reveal>
        <Reveal delay={120} className="relative">
          <div className="absolute -inset-8 -z-10 rounded-full bg-magenta/10 blur-3xl" />
          <AnalyticsMock />
        </Reveal>
      </div>
    </SectionShell>
  );
}
