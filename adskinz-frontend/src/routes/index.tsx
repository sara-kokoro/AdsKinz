import { createFileRoute } from "@tanstack/react-router";
import { AudienceLanding } from "@/components/public/AudienceLanding";
import { Docs } from "@/components/public/Docs";
import { getSite } from "@/lib/host";
import { PublicShell, seo } from "@/components/public/PublicShell";
import { LandingHero, StatsStrip } from "@/components/public/LandingHero";
import { Ecosystem, HowItWorks } from "@/components/public/LandingJourneys";
import { AdvertiserSection, FormatsSection, PublisherSection } from "@/components/public/LandingProduct";
import { AnalyticsSection, PaymentsSection, TargetingSection } from "@/components/public/LandingDetails";
import { FaqSection, FinalCta, PremiumSection, SecuritySection, UseCasesSection } from "@/components/public/LandingClosing";

export const Route = createFileRoute("/")({
  head: () => seo("AdsKinz — Publicité et monétisation sur Telegram", "AdsKinz est une régie publicitaire Telegram : promeus tes produits et services, ou gagne de l’argent avec ta chaîne dès 200 abonnés ou ta Mini App. Retraits en USDT et Mobile Money."),
  component: Landing,
});

function Landing() {
  const site = getSite();
  if (site === "docs") return <Docs />;
  if (site !== "main") return <AudienceLanding audience={site} />;
  return (
    <PublicShell>
      <LandingHero />
      <StatsStrip />
      <HowItWorks />
      <Ecosystem />
      <AdvertiserSection />
      <PublisherSection />
      <FormatsSection />
      <TargetingSection />
      <PaymentsSection />
      <AnalyticsSection />
      <PremiumSection />
      <SecuritySection />
      <UseCasesSection />
      <FaqSection />
      <FinalCta />
    </PublicShell>
  );
}
