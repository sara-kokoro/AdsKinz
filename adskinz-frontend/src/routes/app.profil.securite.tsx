import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { KeyRound, Mail, Send, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api/endpoints";
import { useApiMutation } from "@/hooks/use-api";
import { useAuth } from "@/lib/auth";
import { PageHeader, Section, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { card } from "@/components/app/Q";
import { seo } from "@/components/public/PublicShell";

export const Route = createFileRoute("/app/profil/securite")({
  head: () => seo("Sécurité du compte — AdsKinz", "Gère ton mot de passe et tes méthodes de connexion AdsKinz."),
  component: Security,
});

function Security() {
  const { user } = useAuth();
  const [password, setPassword] = useState("");
  const change = useApiMutation((p: string) => api.auth.changePassword({ new_password: p }), { success: "Mot de passe changé", onSuccess: () => setPassword("") });
  return (
    <div className="mx-auto max-w-2xl animate-fade-in-up">
      <PageHeader eyebrow="Protection" title="Sécurité" subtitle="Garde le contrôle de ton compte." backTo="/app/profil" />
      <div className="mb-6 rounded-3xl border border-success/25 bg-success/10 p-5"><ShieldCheck className="h-6 w-6 text-success" /><p className="mt-3 font-semibold">Ta session est protégée</p><p className="mt-1 text-[13px] text-muted-foreground">Déconnecte-toi sur les appareils que tu n'utilises plus.</p></div>
      <Section title="Mot de passe" subtitle="8 caractères minimum."><div className={`${card} space-y-3`}><label className="block text-[13px] font-semibold">Nouveau mot de passe<div className="relative mt-2"><KeyRound className="absolute left-3.5 top-3.5 h-4 w-4 text-subtle" /><input type="password" autoComplete="new-password" className={`${inputCls} pl-10`} value={password} onChange={(e) => setPassword(e.target.value)} /></div></label><button className={btnPrimary} disabled={password.length < 8 || change.isPending} onClick={() => change.mutate(password)}>Changer le mot de passe</button></div></Section>
      <Section title="Méthodes de connexion"><div className={`${card} space-y-4`}><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-info/10 text-info"><Send className="h-4 w-4" /></span><div><p className="text-[14px] font-semibold">Telegram</p><p className="text-[12px] text-subtle">{user?.telegramUsername ? `@${user.telegramUsername}` : "Non lié"}</p></div></div><div className="flex items-center gap-3 border-t border-border pt-4"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Mail className="h-4 w-4" /></span><div><p className="text-[14px] font-semibold">Email</p><p className="text-[12px] text-subtle">{user?.email ?? "Non lié"}</p></div></div></div></Section>
    </div>
  );
}
