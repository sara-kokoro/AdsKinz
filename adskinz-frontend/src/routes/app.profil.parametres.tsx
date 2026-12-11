import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Check, Mail, Megaphone, Radio, Send } from "lucide-react";
import { api } from "@/lib/api/endpoints";
import { useApiMutation } from "@/hooks/use-api";
import { meKey, useAuth } from "@/lib/auth";
import { useT } from "@/i18n";
import { PageHeader, Section, btnGhost, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { card } from "@/components/app/Q";
import { seo } from "@/components/public/PublicShell";

export const Route = createFileRoute("/app/profil/parametres")({
  head: () => seo("Paramètres du profil — AdsKinz", "Modifie ton nom, ta langue et ton mode AdsKinz."),
  component: SettingsPage,
});

function SettingsPage() {
  const { user, activeMode, switchMode } = useAuth();
  const { lang, setLang } = useT();
  const qc = useQueryClient();
  const [name, setName] = useState(user?.displayName ?? "");
  const [busy, setBusy] = useState(false);
  const save = useApiMutation((n: string) => api.auth.updateMe({ display_name: n }), { success: "Profil enregistré", onSuccess: (u) => qc.setQueryData(meKey, u) });
  if (!user) return null;
  const pickMode = async (mode: "advertiser" | "publisher") => {
    if (mode === activeMode) return;
    setBusy(true);
    try { await switchMode(mode); } finally { setBusy(false); }
  };
  return (
    <div className="mx-auto max-w-2xl animate-fade-in-up">
      <PageHeader eyebrow="Personnalisation" title="Paramètres" subtitle="Fais fonctionner AdsKinz à ta façon." backTo="/app/profil" />
      <Section title="Informations">
        <div className={`${card} space-y-4`}>
          <label className="block text-[13px] font-semibold">Nom affiché<input className={`${inputCls} mt-2`} value={name} onChange={(e) => setName(e.target.value)} /></label>
          <button className={btnPrimary} disabled={name.trim().length < 2 || save.isPending} onClick={() => save.mutate(name.trim())}>Enregistrer le nom</button>
          <div className="space-y-2 border-t border-border pt-4 text-[13px]">
            <p className="flex items-center gap-2 text-muted-foreground"><Mail className="h-4 w-4 text-primary" />{user.email ?? "Aucun email lié"}{user.emailVerified && <Check className="h-4 w-4 text-success" />}</p>
            <p className="flex items-center gap-2 text-muted-foreground"><Send className="h-4 w-4 text-primary" />{user.telegramUsername ? `@${user.telegramUsername}` : "Telegram non lié"}</p>
          </div>
        </div>
      </Section>
      <Section title="Mode actif" subtitle="Ton solde et tes données restent identiques.">
        <div className="grid grid-cols-2 gap-3">
          {([["advertiser", Megaphone, "Annonceur"], ["publisher", Radio, "Éditeur"]] as const).map(([mode, Icon, label]) => <button key={mode} disabled={busy} onClick={() => pickMode(mode)} className={`${activeMode === mode ? "border-primary bg-primary/10" : "border-border bg-surface"} pressable relative rounded-3xl border p-5 text-left`}><Icon className={`h-5 w-5 ${activeMode === mode ? "text-primary" : "text-subtle"}`} /><p className="mt-4 font-semibold">{label}</p>{activeMode === mode && <Check className="absolute right-4 top-4 h-4 w-4 text-primary" />}</button>)}
        </div>
      </Section>
      <Section title="Langue de l'interface"><div className="flex gap-2">{(["fr", "en"] as const).map((l) => <button key={l} onClick={() => setLang(l)} className={`${l === lang ? btnPrimary : btnGhost} flex-1`}>{l === "fr" ? "Français" : "English"}</button>)}</div></Section>
    </div>
  );
}
