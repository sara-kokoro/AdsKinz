import { MousePointer2, Radio, Smartphone } from "lucide-react";
import { useT } from "@/i18n";
import { CampaignStudioMock, PublisherMock } from "./LandingMocks";
import { Reveal } from "./Reveal";
import { Cta, FeaturePoints, SectionHeading, SectionShell } from "./LandingUI";

export function AdvertiserSection() {
  const { t } = useT();
  const points = [1, 2, 3].map(n => ({ title: t(`landing.advertiserPoint${n}Title`), desc: t(`landing.advertiserPoint${n}Desc`) }));
  return <SectionShell id="annonceurs" className="bg-surface/20"><div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16"><Reveal><SectionHeading eyebrow={t("landing.advertiserEyebrow")} title={t("landing.advertiserTitle")} subtitle={t("landing.advertiserSubtitle")} /><div className="mt-9"><FeaturePoints items={points} /></div><div className="mt-9"><Cta to="/login" role="advertiser">{t("landing.studioCta")}</Cta></div></Reveal><Reveal delay={120} className="relative"><div className="absolute -inset-8 -z-10 rounded-full bg-primary/10 blur-3xl" /><CampaignStudioMock /></Reveal></div></SectionShell>;
}

export function PublisherSection() {
  const { t } = useT();
  const points = [1, 2, 3].map(n => ({ title: t(`landing.publisherPoint${n}Title`), desc: t(`landing.publisherPoint${n}Desc`) }));
  return <SectionShell id="editeurs"><div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16"><Reveal className="order-2 lg:order-1"><div className="relative"><div className="absolute -inset-8 -z-10 rounded-full bg-magenta/10 blur-3xl" /><PublisherMock /><div className="mt-5 overflow-hidden rounded-[26px] border border-border shadow-2xl shadow-primary/10"><img src="/pub-editeur.jpg" alt="Illustration AdsKinz : monétiser une chaîne Telegram et recevoir ses revenus en USDT" className="block h-auto w-full" loading="lazy" /></div></div></Reveal><Reveal delay={120} className="order-1 lg:order-2"><SectionHeading eyebrow={t("landing.publisherEyebrow")} title={t("landing.publisherTitle")} subtitle={t("landing.publisherSubtitle")} /><div className="mt-9"><FeaturePoints items={points} /></div><div className="mt-9"><Cta to="/login" role="publisher" secondary>{t("landing.publisherCta")}</Cta></div></Reveal></div></SectionShell>;
}

export function FormatsSection() {
  const { t } = useT();
  const formats = [[Radio, "post", "formatTag1"], [Smartphone, "inter", "formatTag2"], [MousePointer2, "pay", "formatTag3"]] as const;
  return <SectionShell id="formats" className="bg-surface/20"><Reveal><SectionHeading eyebrow={t("landing.formatsEyebrow")} title={t("landing.formatsTitle")} subtitle={t("landing.formatsSubtitle")} center /></Reveal><div className="mt-12 grid gap-4 lg:grid-cols-3">{formats.map(([Icon, key, tag], i) => <Reveal key={key} delay={i * 90}><article className="card-hover surface-highlight flex h-full min-h-[360px] flex-col rounded-[30px] border border-border bg-surface p-6 sm:p-7"><div className="flex items-center justify-between"><span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${i === 1 ? "bg-magenta/10 text-magenta" : "bg-primary/10 text-primary"}`}><Icon className="h-5 w-5" /></span><span className="rounded-full border border-border px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-subtle">{t(`landing.${tag}`)}</span></div><div className="my-8 flex h-28 items-center justify-center rounded-2xl bg-background dot-grid"><Icon className="h-12 w-12 text-primary/60" strokeWidth={1.2} /></div><h3 className="mt-auto font-display text-[23px] font-bold">{t(`landing.${key}Title`)}</h3><p className="mt-3 text-[14px] leading-relaxed text-muted-foreground">{t(`landing.${key}Desc`)}</p></article></Reveal>)}</div></SectionShell>;
}
