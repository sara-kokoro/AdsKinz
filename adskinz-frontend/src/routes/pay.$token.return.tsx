import { createFileRoute } from "@tanstack/react-router";
import { seo } from "@/components/public/PublicShell";
import { PayRelayCard, useRelayPolling } from "@/components/public/PayRelayCard";
import { btnPrimary } from "@/components/app/PageHeader";
import { JKPAY_URL } from "@/lib/pay-relay";

export const Route = createFileRoute("/pay/$token/return")({
  head: () => seo("Résultat du paiement — AdsKinz", "Vérification du statut de ton paiement."),
  component: PayReturn,
});

function PayReturn() {
  const { token } = Route.useParams();
  const polled = useRelayPolling(token, true);
  const back = <a href={JKPAY_URL} className={btnPrimary}>Retour à JessiKaPay</a>;

  if (polled.phase === "success") {
    return <PayRelayCard phase="success" title="Paiement confirmé" description="Ton dépôt a bien été reçu.">{back}</PayRelayCard>;
  }
  if (polled.phase === "failed") {
    return <PayRelayCard phase="failed" title="Paiement échoué" description="Le paiement n'a pas abouti. Aucun montant n'a été crédité.">{back}</PayRelayCard>;
  }
  if (polled.phase === "error") {
    return <PayRelayCard phase="error" title="Lien invalide" description={polled.message}>{back}</PayRelayCard>;
  }
  return <PayRelayCard phase="pending" title="Vérification du paiement…" description="Cela peut prendre quelques instants. Ne ferme pas cette page." />;
}
