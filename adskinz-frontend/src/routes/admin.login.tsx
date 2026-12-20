import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ShieldCheck } from "lucide-react";
import { btnGhost, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { api } from "@/lib/api/endpoints";
import { getSession, setSession } from "@/lib/api/session";
import { errorMessage } from "@/lib/errors";

export const Route = createFileRoute("/admin/login")({ component: AdminLogin });

function AdminLogin() {
  const navigate = useNavigate();
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (getSession("admin")) navigate({ to: "/admin" });
  }, [navigate]);

  const ask = async () => {
    setBusy(true);
    try {
      await api.admin.requestCode();
      setSent(true);
      toast.success("Code envoyé par email.");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api.admin.verifyCode({ code, password });
      setSession({ accessToken: r.access_token, refreshToken: r.refresh_token, expiresAt: Date.now() + r.expires_in * 1000 }, "admin");
      navigate({ to: "/admin" });
    } catch (e2) {
      toast.error(errorMessage(e2));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ambient-page flex min-h-screen items-center justify-center bg-background px-5 text-foreground">
      <div className="w-full max-w-sm rounded-3xl border border-border bg-surface p-6">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl gradient-brand"><ShieldCheck className="h-6 w-6 text-primary-foreground" /></span>
        <h1 className="mt-4 font-display text-[24px] font-bold">Console admin</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">Accès réservé. Un code à 8 chiffres est envoyé à l'email de la console.</p>
        {!sent ? (
          <button disabled={busy} onClick={ask} className={`${btnPrimary} mt-5 w-full`}>Recevoir le code</button>
        ) : (
          <form onSubmit={verify} className="mt-5 space-y-3">
            <input className={`${inputCls} num tracking-[0.3em]`} inputMode="numeric" maxLength={8} placeholder="Code à 8 chiffres" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} autoFocus />
            <input type="password" autoComplete="current-password" className={inputCls} placeholder="Mot de passe de la console" value={password} onChange={(e) => setPassword(e.target.value)} />
            <button disabled={busy || code.length !== 8 || !password} className={`${btnPrimary} w-full`}>Se connecter</button>
            <button type="button" disabled={busy} onClick={ask} className={`${btnGhost} w-full`}>Renvoyer un code</button>
          </form>
        )}
      </div>
    </div>
  );
}
