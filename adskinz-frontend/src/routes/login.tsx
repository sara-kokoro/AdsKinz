import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Megaphone, Radio } from "lucide-react";
import { PublicShell, seo } from "@/components/public/PublicShell";
import { TelegramLogin } from "@/components/public/TelegramLogin";
import { useTelegramAuth } from "@/components/public/useTelegramAuth";
import { btnPrimary, inputCls } from "@/components/app/PageHeader";
import { api, anyMocks } from "@/lib/api/endpoints";
import type { Mode } from "@/lib/api/types";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { parseLoginSearch } from "@/lib/search";
import { useT } from "@/i18n";

export const Route = createFileRoute("/login")({
  validateSearch: parseLoginSearch,
  head: () => seo("Connexion — AdsKinz", "Connecte-toi à AdsKinz avec Telegram ou ton email."),
  component: Login,
});

const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

function Login() {
  const { t } = useT();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { status, startSession } = useAuth();
  const [tab, setTab] = useState<"login" | "register">(search.role ? "register" : "login");
  const [role, setRole] = useState<Mode>(search.role ?? "advertiser");
  const [f, setF] = useState({ email: "", password: "", confirm: "", name: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const tg = useTelegramAuth(search.role, search.redirect);

  useEffect(() => {
    if (status === "authenticated" && !search.expired) navigate({ to: (search.redirect ?? "/app") as string });
  }, [status, search.expired, search.redirect, navigate]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!emailOk(f.email)) return setErr(t("auth.emailInvalid"));
    if (f.password.length < 8) return setErr(t("auth.pwShort"));
    if (tab === "register" && f.password !== f.confirm) return setErr(t("auth.pwMismatch"));
    setBusy(true);
    try {
      if (tab === "login") {
        await startSession(await api.auth.login({ email: f.email, password: f.password }));
        navigate({ to: (search.redirect ?? "/app") as string });
      } else {
        const body = { email: f.email, password: f.password, password_confirm: f.confirm, display_name: f.name || f.email.split("@")[0] || "Moi", role };
        await api.auth.register(search.ref ? { ...body, referral_code: search.ref } : body);
        navigate({ to: "/verify-email", search: { email: f.email } });
      }
    } catch (e2) {
      toast.error(errorMessage(e2));
    } finally {
      setBusy(false);
    }
  };

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  return (
    <PublicShell>
      <div className="mx-auto max-w-md px-5 pt-6">
        <h1 className="font-display text-[28px] font-bold tracking-tight">{t("auth.title")}</h1>
        <p className="mt-1 text-[14px] text-muted-foreground">{t("auth.subtitle")}</p>
        {search.expired && <p className="mt-4 rounded-xl border border-warning/30 bg-warning/10 p-3 text-[13px]">{t("auth.expired")}</p>}

        <div className="mt-6"><TelegramLogin onAuth={tg.onAuth} disabled={tg.busy} /></div>
        <div className="my-5 flex items-center gap-3 text-[12px] text-subtle"><span className="h-px flex-1 bg-border" />{t("common.or")}<span className="h-px flex-1 bg-border" /></div>

        <div className="mb-4 grid grid-cols-2 rounded-xl bg-surface p-1">
          {(["login", "register"] as const).map((k) => (
            <button key={k} onClick={() => setTab(k)} className={`h-10 rounded-lg text-[14px] font-semibold ${tab === k ? "gradient-brand text-primary-foreground" : "text-muted-foreground"}`}>{t(k === "login" ? "auth.loginTab" : "auth.registerTab")}</button>
          ))}
        </div>

        <form onSubmit={submit} className="space-y-3">
          {tab === "register" && (
            <>
              <p className="text-[13px] font-semibold text-muted-foreground">{t("auth.roleQuestion")}</p>
              <div className="grid grid-cols-2 gap-2">
                {([["advertiser", Megaphone, "auth.advertiserTitle"], ["publisher", Radio, "auth.publisherTitle"]] as const).map(([r, Icon, k]) => (
                  <button type="button" key={r} onClick={() => setRole(r)} className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border text-[14px] font-semibold ${role === r ? "border-primary bg-primary/10 text-primary" : "border-border bg-surface"}`}><Icon className="h-4 w-4" />{t(k)}</button>
                ))}
              </div>
              <label className="block text-[13px]">{t("auth.displayName")}<input className={`${inputCls} mt-1`} value={f.name} onChange={set("name")} /></label>
            </>
          )}
          <label className="block text-[13px]">{t("auth.email")}<input type="email" autoComplete="email" className={`${inputCls} mt-1`} value={f.email} onChange={set("email")} /></label>
          <label className="block text-[13px]">{t("auth.password")}<input type="password" autoComplete={tab === "login" ? "current-password" : "new-password"} className={`${inputCls} mt-1`} value={f.password} onChange={set("password")} /></label>
          {tab === "register" && <label className="block text-[13px]">{t("auth.passwordConfirm")}<input type="password" className={`${inputCls} mt-1`} value={f.confirm} onChange={set("confirm")} /></label>}
          {err && <p className="text-[13px] text-danger">{err}</p>}
          <button disabled={busy} className={`${btnPrimary} w-full`}>{t(tab === "login" ? "auth.submitLogin" : "auth.submitRegister")}</button>
        </form>
        {anyMocks() && <p className="mt-4 text-center text-[12px] text-subtle">{t("auth.mockHint")}</p>}
        <p className="mt-6 text-center text-[12px] text-subtle"><Link to="/legal/terms" className="underline">{t("landing.terms")}</Link> · <Link to="/legal/privacy" className="underline">{t("landing.privacy")}</Link></p>
      </div>
    </PublicShell>
  );
}
