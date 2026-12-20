import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Check, ChevronRight, Gift, LifeBuoy, LogOut, Mail, Megaphone, Radio, Send, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api/endpoints";
import { useApiMutation } from "@/hooks/use-api";
import { meKey, useAuth } from "@/lib/auth";
import { useT } from "@/i18n";
import { Avatar } from "@/components/app/Avatar";
import { PageHeader, Section, btnGhost, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { card } from "@/components/app/Q";
import { seo } from "@/components/public/PublicShell";

export const Route = createFileRoute("/app/profil/parametres")({
  head: () => seo("Paramètres du profil — AdsKinz", "Modifie ton nom, ta langue et ton mode AdsKinz."),
  component: SettingsPage,
});

function SettingsPage() {
  const { user, activeMode, switchMode, logout } = useAuth();
  const { t, lang, setLang } = useT();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [name, setName] = useState(user?.displayName ?? "");
  const [busy, setBusy] = useState(false);
  const save = useApiMutation((n: string) => api.auth.updateMe({ display_name: n }), { success: t("set.saved"), onSuccess: (u) => qc.setQueryData(meKey, u) });
  if (!user) return null;
  const pickMode = async (mode: "advertiser" | "publisher") => {
    if (mode === activeMode) return;
    setBusy(true);
    try { await switchMode(mode); } finally { setBusy(false); }
  };
  const rows = [
    { to: "/app/profil/securite", icon: ShieldCheck, title: t("set.security"), text: t("set.securityText"), color: "bg-success/10 text-success" },
    { to: "/app/profil/parrainage", icon: Gift, title: t("set.referral"), text: t("set.referralText"), color: "bg-magenta/10 text-magenta" },
    { to: "/app/aide", icon: LifeBuoy, title: t("set.help"), text: t("set.helpText"), color: "bg-primary/10 text-primary" },
  ] as const;
  return (
    <div className="mx-auto max-w-2xl animate-fade-in-up">
      <PageHeader eyebrow={t("set.eyebrow")} title={t("set.title")} subtitle={t("set.subtitle")} backTo="/app/profil" />
      <Section title={t("set.info")}>
        <div className={`${card} space-y-4`}>
          <div className="flex items-center gap-4"><Avatar src={user.avatarUrl} name={user.displayName} className="h-16 w-16 rounded-3xl bg-surface-hover" /><div className="min-w-0"><p className="truncate font-semibold">{user.displayName}</p>{user.telegramUsername && <p className="truncate text-[12px] text-subtle">@{user.telegramUsername}</p>}</div></div>
          <label className="block text-[13px] font-semibold">{t("set.name")}<input className={`${inputCls} mt-2`} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} /></label>
          <button className={btnPrimary} disabled={name.trim().length < 2 || name.trim() === user.displayName || save.isPending} onClick={() => save.mutate(name.trim())}>{t("set.saveName")}</button>
          <div className="space-y-3 border-t border-border pt-4 text-[13px]">
            <p className="flex items-center gap-2 text-muted-foreground"><Mail className="h-4 w-4 text-primary" /><span className="min-w-0 flex-1 truncate">{user.email ?? t("set.noEmail")}</span>{user.emailVerified ? <Check className="h-4 w-4 text-success" /> : !user.email && <Link to="/app/profil/securite" className="font-semibold text-primary">{t("set.linkEmail")}</Link>}</p>
            <p className="flex items-center gap-2 text-muted-foreground"><Send className="h-4 w-4 text-primary" />{user.telegramUsername ? `@${user.telegramUsername}` : t("set.tgNone")}</p>
          </div>
        </div>
      </Section>
      <Section title={t("set.mode")} subtitle={t("set.modeHint")}>
        <div className="grid grid-cols-2 gap-3">
          {([["advertiser", Megaphone, t("set.advertiser")], ["publisher", Radio, t("set.publisher")]] as const).map(([mode, Icon, label]) => (
            <button key={mode} disabled={busy} onClick={() => pickMode(mode)} className={`${activeMode === mode ? "border-primary bg-primary/10" : "border-border bg-surface"} pressable relative rounded-3xl border p-5 text-left`}>
              <Icon className={`h-5 w-5 ${activeMode === mode ? "text-primary" : "text-subtle"}`} />
              <p className="mt-3 font-semibold">{label}</p>
              {activeMode === mode && <Check className="absolute right-4 top-4 h-4 w-4 text-primary" />}
            </button>
          ))}
        </div>
      </Section>
      <Section title={t("set.language")}><div className="flex gap-2">{(["fr", "en"] as const).map((l) => <button key={l} onClick={() => setLang(l)} className={`${l === lang ? btnPrimary : btnGhost} flex-1`}>{l === "fr" ? "Français" : "English"}</button>)}</div></Section>
      <Section title={t("set.account")}>
        <div className="space-y-3">
          {rows.map(({ to, icon: Icon, title, text, color }) => <Link key={to} to={to} className={`${card} card-hover pressable flex items-center gap-4`}><span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${color}`}><Icon className="h-5 w-5" /></span><div className="min-w-0 flex-1"><p className="font-semibold">{title}</p><p className="mt-0.5 text-[12px] text-subtle">{text}</p></div><ChevronRight className="h-4 w-4 text-subtle" /></Link>)}
        </div>
      </Section>
      <button className={`${btnGhost} mb-4 w-full text-danger`} onClick={() => { logout(); navigate({ to: "/" }); }}><LogOut className="h-4 w-4" />{t("set.logout")}</button>
    </div>
  );
}
