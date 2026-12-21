import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { seo } from "@/components/public/PublicShell";
import { PayRelayCard, useRelayPolling } from "@/components/public/PayRelayCard";
import { btnGhost, btnPrimary } from "@/components/app/PageHeader";
import { initRelayPayment, JKPAY_URL, RelayError } from "@/lib/pay-relay";
import { t } from "@/i18n";

export const Route = createFileRoute("/pay/$token/")({
  head: () => seo("Paiement sécurisé — AdsKinz", "Redirection vers ton paiement Mobile Money."),
  component: PayRelay,
});

function PayRelay() {
  const { token } = Route.useParams();
  const [step, setStep] = useState<"init" | "waiting" | "error">("init");
  const [errorMessage, setErrorMessage] = useState("");
  const started = useRef(false);

  const start = useCallback(async () => {
    setStep("init");
    try {
      const r = await initRelayPayment(token);
      if (r.payment_url && r.payment_url.startsWith("https://")) {
        window.location.assign(r.payment_url);
        return;
      }
      // Déjà initié (rechargement de la page) : on suit simplement le statut.
      setStep("waiting");
    } catch (e) {
      setErrorMessage(e instanceof RelayError ? e.message : t("pay.somethingWentWrong"));
      setStep("error");
    }
  }, [token]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    start();
  }, [start]);

  const polled = useRelayPolling(token, step === "waiting");

  if (step === "init") {
    return <PayRelayCard phase="loading" title={t("pay.redirecting")} description={t("pay.donTCloseThis")} />;
  }
  if (step === "error" || polled.phase === "error") {
    return (
      <PayRelayCard phase="error" title={t("pay.paymentUnavailable")} description={errorMessage || polled.message}>
        {step === "error" && <button onClick={start} className={btnPrimary}>{t("common.retry")}</button>}
        <a href={JKPAY_URL} className={btnGhost}>{t("pay.backToJessikapay")}</a>
      </PayRelayCard>
    );
  }
  if (polled.phase === "success") {
    return (
      <PayRelayCard phase="success" title={t("pay.paymentConfirmed")} description={t("pay.yourDepositWasReceived")}>
        <a href={JKPAY_URL} className={btnPrimary}>{t("pay.backToJessikapay")}</a>
      </PayRelayCard>
    );
  }
  if (polled.phase === "failed") {
    return (
      <PayRelayCard phase="failed" title={t("pay.paymentFailed")} description={t("pay.thePaymentDidnT")}>
        <a href={JKPAY_URL} className={btnPrimary}>{t("pay.backToJessikapay")}</a>
      </PayRelayCard>
    );
  }
  return <PayRelayCard phase="pending" title={t("pay.waitingForPayment")} description={t("pay.approveTheTransactionOn")} />;
}
