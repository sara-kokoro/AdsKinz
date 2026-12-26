import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { PublicShell, seo } from "@/components/public/PublicShell";
import { btnPrimary } from "@/components/app/PageHeader";
import { api } from "@/lib/api/endpoints";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { useT } from "@/i18n";

export const Route = createFileRoute("/verify-email")({
  validateSearch: (s: Record<string, unknown>) => ({ email: typeof s["email"] === "string" ? s["email"] : "" }),
  head: () => seo("Vérifie ton email — AdsKinz", "Saisis le code à 6 chiffres reçu par email."),
  component: Verify,
});

function Verify() {
  const { t } = useT();
  const { email } = Route.useSearch();
  const { startSession } = useAuth();
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await startSession(await api.auth.verifyEmail({ email, code }));
      navigate({ to: "/app" });
    } catch (e2) {
      toast.error(errorMessage(e2));
    } finally {
      setBusy(false);
    }
  };
  const resend = async () => {
    try {
      await api.auth.resendCode({ email });
      toast.success(t("auth.resent"));
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <PublicShell>
      <form onSubmit={submit} className="mx-auto max-w-md px-5 pt-10 text-center">
        <h1 className="font-display text-[28px] font-bold">{t("auth.verifyTitle")}</h1>
        <p className="mt-2 text-[14px] text-muted-foreground">{t("auth.verifyDesc", { email })}</p>
        <input
          inputMode="numeric" autoComplete="one-time-code" maxLength={6} aria-label="Code"
          value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          className="num mt-6 h-16 w-full rounded-2xl border border-border bg-surface text-center font-display text-[32px] tracking-[0.5em] outline-hidden focus:border-primary"
        />
        <button disabled={busy || code.length !== 6} className={`${btnPrimary} mt-4 w-full`}>{t("auth.verifySubmit")}</button>
        <button type="button" onClick={resend} className="pressable mt-4 text-[14px] font-semibold text-primary">{t("auth.resend")}</button>
      </form>
    </PublicShell>
  );
}
