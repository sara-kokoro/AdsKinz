import { createFileRoute } from "@tanstack/react-router";
import { seo } from "@/components/public/PublicShell";
import { PayRelayCard, useRelayPolling } from "@/components/public/PayRelayCard";
import { btnPrimary } from "@/components/app/PageHeader";
import { JKPAY_URL } from "@/lib/pay-relay";
import { t } from "@/i18n";

export const Route = createFileRoute("/pay/$token/return")({
  head: () => seo("Résultat du paiement — AdsKinz", "Vérification du statut de ton paiement."),
  component: PayReturn,
});

function PayReturn() {
  const { token } = Route.useParams();
  const polled = useRelayPolling(token, true);
  const back = <a href={JKPAY_URL} className={btnPrimary}>{t("pay.backToJessikapay")}</a>;

  if (polled.phase === "success") {
    return <PayRelayCard phase="success" title={t("pay.paymentConfirmed")} description={t("pay.yourDepositWasReceived2")}>{back}</PayRelayCard>;
  }
  if (polled.phase === "failed") {
    return <PayRelayCard phase="failed" title={t("pay.paymentFailed")} description={t("pay.thePaymentDidnT")}>{back}</PayRelayCard>;
  }
  if (polled.phase === "error") {
    return <PayRelayCard phase="error" title={t("pay.invalidLink")} description={polled.message}>{back}</PayRelayCard>;
  }
  return <PayRelayCard phase="pending" title={t("pay.checkingThePayment")} description={t("pay.thisMayTakeA")} />;
}
