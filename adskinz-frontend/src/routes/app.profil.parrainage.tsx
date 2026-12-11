import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Copy, Gift, Users, Wallet } from "lucide-react";
import { toast } from "sonner";
import { q } from "@/hooks/use-api";
import { useAuth } from "@/lib/auth";
import { PageHeader, StatCard } from "@/components/app/PageHeader";
import { Q, card } from "@/components/app/Q";
import { fmtUsd } from "@/lib/format";
import { seo } from "@/components/public/PublicShell";

export const Route = createFileRoute("/app/profil/parrainage")({
  head: () => seo("Parrainage — AdsKinz", "Partage AdsKinz et suis les commissions de tes filleuls."),
  component: ReferralPage,
});

function ReferralPage() {
  const { user } = useAuth();
  const refs = useQuery(q.referrals);
  const link = `${import.meta.env["VITE_APP_URL"] ?? window.location.origin}/login?ref=${user?.referralCode ?? ""}`;
  return (
    <div className="mx-auto max-w-2xl animate-fade-in-up">
      <PageHeader eyebrow="Cercle AdsKinz" title="Parrainage" subtitle="Fais découvrir AdsKinz, puis regarde ton cercle grandir." backTo="/app/profil" />
      <div className="hero-panel mb-6 rounded-[30px] p-6 text-primary-foreground sm:p-8"><Gift className="h-8 w-8" /><h2 className="mt-5 font-display text-[27px] font-bold">Un lien simple.<br />Des gains partagés.</h2><p className="mt-3 max-w-md text-[14px] leading-relaxed opacity-85">Partage ton lien avec des annonceurs et des éditeurs. Tu touches une commission sur leur activité.</p></div>
      <Q q={refs}>{(r) => <>
        <div className="mb-6 grid grid-cols-3 gap-3"><StatCard label="Commission" value={`${r.ratePercent} %`} /><StatCard label="Filleuls" value={String(r.count)} icon={Users} /><StatCard label="Gagné" value={fmtUsd(r.earned)} icon={Wallet} /></div>
        <div className={card}><p className="text-[13px] font-semibold">Ton lien personnel</p><button onClick={() => navigator.clipboard.writeText(link).then(() => toast.success("Lien copié"))} className="pressable mt-3 flex w-full items-center gap-3 rounded-2xl border border-border bg-background p-4 text-left"><span className="min-w-0 flex-1 truncate font-mono text-[12px] text-muted-foreground">{link}</span><Copy className="h-4 w-4 shrink-0 text-primary" /></button><p className="mt-3 text-center text-[12px] text-subtle">Code : <b className="text-foreground">{r.code}</b></p></div>
      </>}</Q>
    </div>
  );
}
