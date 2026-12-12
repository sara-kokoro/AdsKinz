import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ChevronRight, Crown, Gift, LogOut, Settings, ShieldCheck, UserRound } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { q } from "@/hooks/use-api";
import { PageHeader, btnGhost } from "@/components/app/PageHeader";
import { card } from "@/components/app/Q";
import { seo } from "@/components/public/PublicShell";

export const Route = createFileRoute("/app/profil/")({
  head: () => seo("Mon profil — AdsKinz", "Accède à tes informations, ta sécurité, ton parrainage et Premium."),
  component: Profile,
});

const links = [
  { to: "/app/profil/parametres", icon: Settings, title: "Paramètres", text: "Nom, langue et mode actif", color: "bg-primary/10 text-primary" },
  { to: "/app/profil/securite", icon: ShieldCheck, title: "Sécurité", text: "Mot de passe et connexions", color: "bg-success/10 text-success" },
  { to: "/app/profil/parrainage", icon: Gift, title: "Parrainage", text: "Ton lien et tes commissions", color: "bg-magenta/10 text-magenta" },
  { to: "/app/profil/premium", icon: Crown, title: "Premium", text: "Plus de visibilité et outils IA", color: "bg-warning/10 text-warning" },
] as const;

function Profile() {
  const { user, activeMode, logout } = useAuth();
  const navigate = useNavigate();
  const advStats = useQuery({ ...q.advStats, enabled: activeMode === "advertiser" });
  if (!user) return null;
  const isPremium = advStats.data?.isPremium ?? false;
  return (
    <div className="mx-auto max-w-4xl animate-fade-in-up">
      <PageHeader eyebrow="Ton compte" title="Profil" subtitle="Tout ce qui te concerne, au même endroit." />
      <div className="hero-panel mb-6 rounded-[30px] p-6 text-primary-foreground sm:p-7">
        <div className="relative z-10 flex items-center gap-4">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl bg-primary-foreground/15 font-display text-[25px] font-bold">{user.displayName.charAt(0).toUpperCase()}</span>
          <div className="min-w-0"><div className="flex items-center gap-2"><h2 className="truncate font-display text-[24px] font-bold">{user.displayName}</h2>{isPremium && <span className="rounded-lg bg-primary-foreground px-2 py-0.5 text-[10px] font-bold text-primary">PRO</span>}</div><p className="mt-1 truncate text-[13px] opacity-80">{user.email ?? (user.telegramUsername ? `@${user.telegramUsername}` : "Compte AdsKinz")}</p><p className="mt-2 inline-flex rounded-full bg-primary-foreground/15 px-2.5 py-1 text-[10px] font-semibold">Mode {activeMode === "advertiser" ? "Annonceur" : "Éditeur"}</p></div>
          <UserRound className="ml-auto hidden h-20 w-20 opacity-10 sm:block" strokeWidth={1} />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {links.map(({ to, icon: Icon, title, text, color }) => <Link key={to} to={to} className={`${card} card-hover pressable group flex items-center gap-4`}><span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${color}`}><Icon className="h-5 w-5" /></span><div className="min-w-0 flex-1"><p className="font-semibold">{title}</p><p className="mt-0.5 text-[12px] text-subtle">{text}</p></div><ChevronRight className="h-4 w-4 text-subtle transition-transform group-hover:translate-x-1" /></Link>)}
      </div>
      <Link to="/app/aide" className={`${card} mt-6 flex items-center justify-between gap-3 text-[13px]`}><span><b>Besoin d'aide ?</b><span className="ml-2 text-subtle">Notre centre d'aide répond aux questions courantes.</span></span><ArrowRight className="h-4 w-4 shrink-0 text-primary" /></Link>
      <button className={`${btnGhost} mt-6 w-full text-danger`} onClick={() => { logout(); navigate({ to: "/" }); }}><LogOut className="h-4 w-4" />Se déconnecter</button>
    </div>
  );
}
