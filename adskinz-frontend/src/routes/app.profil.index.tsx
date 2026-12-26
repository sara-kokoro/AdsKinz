import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Archive, ArrowRight, ChevronRight, Crown, Gift, LogOut, Settings, ShieldCheck, UserRound } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { t, useT } from "@/i18n";
import { Avatar } from "@/components/app/Avatar";
import { q } from "@/hooks/use-api";
import { PageHeader, btnGhost } from "@/components/app/PageHeader";
import { card } from "@/components/app/Q";
import { seo } from "@/components/public/PublicShell";

export const Route = createFileRoute("/app/profil/")({
  head: () => seo("Mon profil — AdsKinz", "Accède à tes informations, ta sécurité, ton parrainage et Premium."),
  component: Profile,
});

const links = [
  { to: "/app/profil/parametres", icon: Settings, title: "set.title", text: "set.subtitleShort", color: "bg-primary/10 text-primary" },
  { to: "/app/profil/securite", icon: ShieldCheck, title: "set.security", text: "set.securityText", color: "bg-success/10 text-success" },
  { to: "/app/profil/parrainage", icon: Gift, title: "set.referral", text: "set.referralText", color: "bg-magenta/10 text-magenta" },
  { to: "/app/profil/archives", icon: Archive, title: "set.archives", text: "set.archivesText", color: "bg-info/10 text-info" },
  { to: "/app/profil/premium", icon: Crown, title: "set.premium", text: "set.premiumText", color: "bg-warning/10 text-warning" },
] as const;

function Profile() {
  const { user, activeMode, logout } = useAuth();
  const { t } = useT();
  const navigate = useNavigate();
  const advStats = useQuery({ ...q.advStats, enabled: activeMode === "advertiser" });
  if (!user) return null;
  const isPremium = advStats.data?.isPremium ?? false;
  return (
    <div className="mx-auto max-w-4xl animate-fade-in-up">
      <PageHeader eyebrow={t("set.yourAccount")} title={t("set.profile")} subtitle={t("set.profileSubtitle")} />
      <div className="hero-panel mb-6 rounded-[30px] p-6 text-primary-foreground sm:p-7">
        <div className="relative z-10 flex items-center gap-4">
          <Avatar src={user.avatarUrl} name={user.displayName} />
          <div className="min-w-0"><div className="flex items-center gap-2"><h2 className="truncate font-display text-[24px] font-bold">{user.displayName}</h2>{isPremium && <span className="rounded-lg bg-primary-foreground px-2 py-0.5 text-[10px] font-bold text-primary">PRO</span>}</div><p className="mt-1 truncate text-[13px] opacity-80">{user.email ?? (user.telegramUsername ? `@${user.telegramUsername}` : t("prof.adskinzAccount"))}</p><p className="mt-2 inline-flex rounded-full bg-primary-foreground/15 px-2.5 py-1 text-[10px] font-semibold">{t("prof.modeLabel", { mode: activeMode === "advertiser" ? t("auth.advertiserTitle") : t("auth.publisherTitle") })}</p></div>
          <UserRound className="ml-auto hidden h-20 w-20 opacity-10 sm:block" strokeWidth={1} />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {links.map(({ to, icon: Icon, title, text, color }) => <Link key={to} to={to} className={`${card} card-hover pressable group flex items-center gap-4`}><span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${color}`}><Icon className="h-5 w-5" /></span><div className="min-w-0 flex-1"><p className="font-semibold">{t(title)}</p><p className="mt-0.5 text-[12px] text-subtle">{t(text)}</p></div><ChevronRight className="h-4 w-4 text-subtle transition-transform group-hover:translate-x-1" /></Link>)}
      </div>
      <Link to="/app/aide" className={`${card} mt-6 flex items-center justify-between gap-3 text-[13px]`}><span><b>{t("set.help")}</b><span className="ml-2 text-subtle">{t("set.helpText")}</span></span><ArrowRight className="h-4 w-4 shrink-0 text-primary" /></Link>
      <button className={`${btnGhost} mt-6 w-full text-danger`} onClick={() => { logout(); navigate({ to: "/" }); }}><LogOut className="h-4 w-4" />{t("set.logout")}</button>
    </div>
  );
}
