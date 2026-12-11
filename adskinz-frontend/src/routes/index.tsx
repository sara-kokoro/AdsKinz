import { createFileRoute } from "@tanstack/react-router";
import { PublicShell, seo } from "@/components/public/PublicShell";
import { LandingHero, StatsStrip } from "@/components/public/LandingHero";
import { Ecosystem, HowItWorks } from "@/components/public/LandingJourneys";
import { AdvertiserSection, FormatsSection, PublisherSection } from "@/components/public/LandingProduct";
import { AnalyticsSection, PaymentsSection, TargetingSection } from "@/components/public/LandingDetails";
import { FaqSection, FinalCta, PremiumSection, SecuritySection, UseCasesSection } from "@/components/public/LandingClosing";

export const Route = createFileRoute("/")({
  head: () => seo("AdsKinz — Publicité et monétisation sur Telegram", "Lance des campagnes dans les chaînes et Mini Apps Telegram ou monétise ta communauté avec une plateforme simple et un portefeuille intégré."),
  component: Landing,
});

function Landing() {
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
