import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, Crown, Image, PenLine, Sparkles, Wand2, Zap } from "lucide-react";
import { api } from "@/lib/api/endpoints";
import { q, useApiMutation } from "@/hooks/use-api";
import { meKey } from "@/lib/auth";
import { PageHeader } from "@/components/app/PageHeader";
import { seo } from "@/components/public/PublicShell";
import { getLang, t } from "@/i18n";

export const Route = createFileRoute("/app/profil/premium")({
  head: () => seo("AdsKinz Pro", "AdsKinz Pro : l'IA publicitaire complète et la priorité de diffusion."),
  component: Premium,
});

function Premium() {
  const L = (fr: string, english: string) => (getLang() === "en" ? english : fr);
  const stats = useQuery(q.advStats);
  const buy = useApiMutation(api.account.buyPremium, { invalidate: [["wallet"], [...meKey], ["advertiser", "stats"], ["ai"]], success: t("prof.welcomeToPremium") });
  const premium = stats.data?.isPremium ?? false;
  const perks = [
    { icon: PenLine, color: "from-sky-500", title: L("50 améliorations par mois", "50 improvements a month"), text: L("Textes courts, moyens ou longs, au ton de ton choix.", "Short, medium or long, in your tone.") },
    { icon: Wand2, color: "from-fuchsia-500", title: L("30 séries de 3 versions", "30 sets of 3 versions"), text: L("Publications riches composées dans l'éditeur, boutons et couleurs compris.", "Rich posts built in the editor, buttons and colours included.") },
    { icon: Image, color: "from-emerald-500", title: L("20 analyses d'image", "20 image analyses"), text: L("Lisibilité, composition, fautes et appel à l'action.", "Readability, layout, typos and call to action.") },
    { icon: BarChart3, color: "from-orange-500", title: L("20 analyses de campagne", "20 campaign analyses"), text: L("Tes vrais chiffres, puis l'application des conseils en un geste.", "Your real numbers, then apply the advice in one tap.") },
    { icon: Zap, color: "from-amber-400", title: t("prof.priority"), text: t("prof.yourCampaignsAreHighlighted") },
  ];
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="AdsKinz Pro" backTo="/app" />
      <div className="relative overflow-hidden rounded-[32px] bg-linear-to-br from-indigo-600 via-blue-600 to-fuchsia-600 p-7 text-white animate-in fade-in zoom-in-95 duration-500">
        <Sparkles className="absolute -right-4 -top-4 h-32 w-32 animate-pulse opacity-20" />
        <Crown className="h-10 w-10 animate-bounce text-amber-300" />
        <p className="mt-3 text-[26px] font-bold leading-tight">{L("Ton studio publicitaire, avec l'IA", "Your ad studio, powered by AI")}</p>
        <p className="mt-3 text-[40px] font-bold">16 $<span className="text-[14px] font-medium"> / {L("30 jours", "30 days")}</span></p>
      </div>
      {perks.map((p, i) => (
        <div key={p.title} style={{ animationDelay: `${i * 90}ms` }} className={`flex gap-3 rounded-2xl border border-border bg-linear-to-br ${p.color}/25 to-transparent p-4 animate-in fade-in slide-in-from-bottom-4 fill-mode-both duration-500`}>
          <p.icon className="h-7 w-7 shrink-0" />
          <div><p className="font-bold">{p.title}</p><p className="text-[13px] text-subtle">{p.text}</p></div>
        </div>
      ))}
      <button type="button" disabled={premium || buy.isPending} onClick={() => buy.mutate(undefined as never)} className="min-h-14 w-full rounded-2xl bg-linear-to-r from-sky-500 to-fuchsia-500 text-[16px] font-bold text-white shadow-lg disabled:opacity-60">
        {premium ? t("prof.youRePremium") : L("Passer à Pro", "Go Pro")}
      </button>
      <p className="text-center text-[11px] text-subtle">{L("Usage IA limité par les quotas ci-dessus. L'IA ne publie jamais sans ton accord.", "AI use is limited by the quotas above. AI never publishes without your approval.")}</p>
    </div>
  );
}
