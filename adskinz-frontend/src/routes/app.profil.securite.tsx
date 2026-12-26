import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { Check, KeyRound, Mail, Send, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api/endpoints";
import { useApiMutation } from "@/hooks/use-api";
import { meKey, useAuth } from "@/lib/auth";
import { useT } from "@/i18n";
import { PageHeader, Section, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { card } from "@/components/app/Q";
import { seo } from "@/components/public/PublicShell";
import { TelegramLogin } from "@/components/public/TelegramLogin";
import type { TelegramUser } from "@/lib/telegram";

export const Route = createFileRoute("/app/profil/securite")({
  head: () => seo("Sécurité du compte — AdsKinz", "Gère ton mot de passe et tes méthodes de connexion AdsKinz."),
  component: Security,
});

function Security() {
  const { user } = useAuth();
  const { t } = useT();
  const qc = useQueryClient();
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const change = useApiMutation((v: { cur: string; next: string }) => api.auth.changePassword({ current_password: v.cur || undefined, new_password: v.next }), { success: t("sec.passwordChanged"), onSuccess: () => { setPassword(""); setCurrent(""); } });
  const linkTg = useApiMutation((u: TelegramUser) => api.auth.linkTelegram(u as unknown as Record<string, string | number>), { success: t("sec.telegramLinked"), onSuccess: (u) => qc.setQueryData(meKey, u) });
  const onTelegram = useCallback((u: TelegramUser) => linkTg.mutate(u), [linkTg]);
  if (!user) return null;
  return (
    <div className="mx-auto max-w-2xl animate-fade-in-up">
      <PageHeader eyebrow={t("sec.eyebrow")} title={t("sec.title")} subtitle={t("sec.subtitle")} backTo="/app/profil" />
      <div className="mb-6 rounded-3xl border border-success/25 bg-success/10 p-5"><ShieldCheck className="h-6 w-6 text-success" /><p className="mt-3 font-semibold">{t("sec.protectedTitle")}</p><p className="mt-1 text-[13px] text-muted-foreground">{t("sec.protectedText")}</p></div>

      <Section title={t("sec.methods")}>
        <div className={`${card} space-y-4`}>
          <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-info/10 text-info"><Send className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="text-[14px] font-semibold">Telegram</p><p className="truncate text-[12px] text-subtle">{user.telegramUsername ? `@${user.telegramUsername}` : t("sec.notLinked")}</p></div>{user.telegramUsername && <Check className="h-4 w-4 text-success" />}</div>
          <div className="border-t border-border pt-4"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Mail className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="text-[14px] font-semibold">Email</p><p className="truncate text-[12px] text-subtle">{user.email ?? t("sec.notLinked")}</p></div>{user.email && <span className="text-[11px] font-semibold text-success">{user.emailVerified ? t("sec.verified") : t("sec.pending")}</span>}</div></div>
        </div>
      </Section>

      {!user.email && <LinkEmail />}

      {!user.telegramUsername && (
        <Section title={t("sec.linkTelegramTitle")} subtitle={t("sec.linkTelegramText")}>
          <div className={card}><TelegramLogin onAuth={onTelegram} disabled={linkTg.isPending} /></div>
        </Section>
      )}

      <Section title={t("sec.password")} subtitle={user.email ? t("sec.passwordHint") : t("sec.needEmailFirst")}>
        {user.email && (
          <div className={`${card} space-y-3`}>
            {user.hasPassword && <label className="block text-[13px] font-semibold">{t("sec.currentPassword")}<input type="password" autoComplete="current-password" className={`${inputCls} mt-2`} value={current} onChange={(e) => setCurrent(e.target.value)} /></label>}
            <label className="block text-[13px] font-semibold">{t("sec.newPassword")}<div className="relative mt-2"><KeyRound className="absolute left-3.5 top-3.5 h-4 w-4 text-subtle" /><input type="password" autoComplete="new-password" className={`${inputCls} pl-10`} value={password} onChange={(e) => setPassword(e.target.value)} /></div></label>
            <button className={btnPrimary} disabled={password.length < 8 || (user.hasPassword && !current) || change.isPending} onClick={() => change.mutate({ cur: current, next: password })}>{t("sec.changePassword")}</button>
          </div>
        )}
      </Section>
    </div>
  );
}

function LinkEmail() {
  const { t } = useT();
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const start = useApiMutation(() => api.auth.linkEmail({ email: email.trim(), password: pw, password_confirm: pw2 }), { onSuccess: (r) => { setSentTo(r.email); toast.success(t("sec.codeSent", { email: r.email })); } });
  const verify = useApiMutation((c: string) => api.auth.linkEmailVerify({ code: c }), { success: t("sec.emailLinked"), onSuccess: (u) => qc.setQueryData(meKey, u) });
  const mismatch = pw2.length > 0 && pw !== pw2;
  return (
    <Section title={t("sec.linkEmailTitle")} subtitle={t("sec.linkEmailText")}>
      <div className={`${card} space-y-3`}>
        {!sentTo ? (
          <>
            <input type="email" autoComplete="email" autoCapitalize="none" className={inputCls} placeholder={t("sec.emailField")} value={email} onChange={(e) => setEmail(e.target.value)} />
            <input type="password" autoComplete="new-password" className={inputCls} placeholder={t("sec.passwordField")} value={pw} onChange={(e) => setPw(e.target.value)} />
            <input type="password" autoComplete="new-password" className={inputCls} placeholder={t("sec.confirmField")} value={pw2} onChange={(e) => setPw2(e.target.value)} />
            {mismatch && <p className="text-[12px] text-danger">{t("sec.mismatch")}</p>}
            <button className={`${btnPrimary} w-full`} disabled={!/^\S+@\S+\.\S+$/.test(email.trim()) || pw.length < 8 || pw !== pw2 || start.isPending} onClick={() => start.mutate(undefined)}>{t("sec.sendCode")}</button>
          </>
        ) : (
          <>
            <p className="text-[13px] text-muted-foreground">{t("sec.codeSent", { email: sentTo })}</p>
            <input inputMode="numeric" maxLength={6} className={`${inputCls} num tracking-[0.3em]`} placeholder={t("sec.codeField")} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} autoFocus />
            <button className={`${btnPrimary} w-full`} disabled={code.length !== 6 || verify.isPending} onClick={() => verify.mutate(code)}>{t("sec.confirm")}</button>
          </>
        )}
      </div>
    </Section>
  );
}
