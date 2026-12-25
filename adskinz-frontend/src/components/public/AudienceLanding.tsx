import { PublicShell } from "@/components/public/PublicShell";
import { AdvertiserSection, FormatsSection, PublisherSection } from "@/components/public/LandingProduct";
import { PaymentsSection, TargetingSection } from "@/components/public/LandingDetails";
import { FaqSection } from "@/components/public/LandingClosing";
import { useT } from "@/i18n";
import { MAIN_URL } from "@/lib/host";

export function AudienceLanding({ audience }: { audience: "publishers" | "advertisers" }) {
  const { lang } = useT();
  const L = (fr: string, en: string) => (lang === "en" ? en : fr);
  const pub = audience === "publishers";
  return (
    <PublicShell>
      <section className="mx-auto max-w-3xl px-5 py-14 text-center">
        <h1 className="font-display text-[36px] font-bold leading-tight tracking-tight">
          {pub ? L("Monétisez votre audience Telegram", "Monetize your Telegram audience") : L("Faites connaître votre offre sur Telegram", "Promote your offer on Telegram")}
        </h1>
        <p className="mt-4 text-[16px] text-muted-foreground">
          {pub ? L("Dès 200 abonnés, ou avec votre Mini App. Retraits en crypto, PayPal ou Mobile Money.", "From 200 subscribers, or with your Mini App. Withdraw in crypto, PayPal or Mobile Money.")
               : L("Vos publicités dans des chaînes et Mini Apps Telegram, payées au clic ou à l’affichage.", "Your ads in Telegram channels and Mini Apps, paid per click or per view.")}
        </p>
        <a href={`${MAIN_URL}/login?role=${pub ? "publisher" : "advertiser"}`} className="pressable mt-7 inline-flex min-h-12 items-center rounded-xl gradient-brand px-7 font-semibold text-primary-foreground">
          {pub ? L("Devenir éditeur", "Become a publisher") : L("Lancer une campagne", "Launch a campaign")}
        </a>
      </section>
      {pub ? <><PublisherSection /><PaymentsSection /></> : <><AdvertiserSection /><TargetingSection /></>}
      <FormatsSection />
      <FaqSection />
    </PublicShell>
  );
}
