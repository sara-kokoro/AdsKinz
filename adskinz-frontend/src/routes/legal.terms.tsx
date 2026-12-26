import { createFileRoute } from "@tanstack/react-router";
import { PublicShell, seo } from "@/components/public/PublicShell";
import { LegalPage } from "@/components/public/LegalPage";

export const Route = createFileRoute("/legal/terms")({
  head: () => seo("Conditions d'utilisation — AdsKinz", "Les règles d'utilisation de la régie publicitaire AdsKinz."),
  component: () => <LegalPage kind="terms" />,
});
