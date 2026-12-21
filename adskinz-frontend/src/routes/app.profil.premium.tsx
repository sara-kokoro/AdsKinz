import { createFileRoute } from "@tanstack/react-router";
import { Check, Crown, Image, Sparkles, Zap } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/endpoints";
import { q, useApiMutation } from "@/hooks/use-api";
import { meKey } from "@/lib/auth";
import { PageHeader, btnPrimary } from "@/components/app/PageHeader";
import { card } from "@/components/app/Q";
import { seo } from "@/components/public/PublicShell";
import { t } from "@/i18n";

export const Route = createFileRoute("/app/profil/premium")({
  head: () => seo("AdsKinz Premium — Diffusion et outils IA", "Passe à Premium pour la priorité de diffusion et les outils créatifs IA."),
  component: Premium,
});

function Premium() {
  const stats = useQuery(q.advStats);
  const buy = useApiMutation(api.account.buyPremium, { invalidate: [["wallet"], [...meKey], ["advertiser", "stats"]], success: t("prof.welcomeToPremium") });
  const premium = stats.data?.isPremium ?? false;
  return (
    <div className="mx-auto max-w-2xl animate-fade-in-up">
      <PageHeader eyebrow="AdsKinz Premium" title={premium ? t("prof.youRePremium") : t("prof.goFurtherWithPremium")} subtitle={t("prof.toolsToCreateFaster")} backTo="/app/profil" />
      <div className="hero-panel rounded-[32px] p-7 text-primary-foreground sm:p-9"><span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-foreground/15"><Crown className="h-7 w-7" /></span><p className="mt-6 text-[11px] font-bold uppercase tracking-[0.18em] opacity-80">{t("prof.oneSimpleSubscription")}</p><h2 className="mt-2 font-display text-[36px] font-bold">9,99 $ <span className="text-[16px] font-medium opacity-75">{t("dash.30Days")}</span></h2><p className="mt-3 max-w-md text-[14px] opacity-85">{t("prof.theAmountIsTaken")}</p>{!premium && <button className={`${btnPrimary} mt-6 bg-background text-foreground shadow-none`} disabled={buy.isPending} onClick={() => buy.mutate(undefined)}><Sparkles className="h-4 w-4" />{buy.isPending ? t("prof.activating") : t("prof.activatePremium")}</button>}{premium && <p className="mt-6 inline-flex items-center gap-2 rounded-xl bg-primary-foreground/15 px-4 py-3 text-[13px] font-bold"><Check className="h-4 w-4" />{t("prof.yourSubscriptionIsActive")}</p>}</div>
      <div className="mt-5 grid gap-3 sm:grid-cols-3">{([[Zap, t("prof.priority"), t("prof.yourCampaignsAreHighlighted")], [Image, t("prof.aiPosters"), t("prof.creativeVisualsComingSoon")], [Sparkles, "Support", t("prof.yourRequestsArePrioritized")]] as const).map(([Icon, title, text]) => <div key={title} className={card}><Icon className="h-5 w-5 text-magenta" /><p className="mt-3 font-semibold">{title}</p><p className="mt-1 text-[12px] leading-relaxed text-subtle">{text}</p></div>)}</div>
    </div>
  );
}
