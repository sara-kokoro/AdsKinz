import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { seo } from "@/components/public/PublicShell";
import { PayRelayCard, useRelayPolling } from "@/components/public/PayRelayCard";
import { btnGhost, btnPrimary } from "@/components/app/PageHeader";
import { initRelayPayment, JKPAY_URL, RelayError } from "@/lib/pay-relay";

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
      setErrorMessage(e instanceof RelayError ? e.message : "Une erreur est survenue.");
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
    return <PayRelayCard phase="loading" title="Redirection en cours…" description="Ne ferme pas cette page, tu vas être redirigé vers le paiement." />;
  }
  if (step === "error" || polled.phase === "error") {
    return (
      <PayRelayCard phase="error" title="Paiement impossible" description={errorMessage || polled.message}>
        {step === "error" && <button onClick={start} className={btnPrimary}>Réessayer</button>}
        <a href={JKPAY_URL} className={btnGhost}>Retour à JessiKaPay</a>
      </PayRelayCard>
    );
  }
  if (polled.phase === "success") {
    return (
      <PayRelayCard phase="success" title="Paiement confirmé" description="Ton dépôt a bien été reçu. Tu peux retourner sur JessiKaPay.">
        <a href={JKPAY_URL} className={btnPrimary}>Retour à JessiKaPay</a>
      </PayRelayCard>
    );
  }
  if (polled.phase === "failed") {
    return (
      <PayRelayCard phase="failed" title="Paiement échoué" description="Le paiement n'a pas abouti. Aucun montant n'a été crédité.">
        <a href={JKPAY_URL} className={btnPrimary}>Retour à JessiKaPay</a>
      </PayRelayCard>
    );
  }
  return <PayRelayCard phase="pending" title="En attente du paiement" description="Valide la transaction sur ton téléphone. Cette page se met à jour toute seule." />;
}
