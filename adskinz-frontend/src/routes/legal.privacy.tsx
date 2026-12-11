import { createFileRoute } from "@tanstack/react-router";
import { PublicShell, seo } from "@/components/public/PublicShell";
import { LegalPage } from "@/components/public/LegalPage";

export const Route = createFileRoute("/legal/privacy")({
  head: () => seo("Confidentialité — AdsKinz", "Comment AdsKinz utilise et protège tes données."),
  component: () => <LegalPage kind="privacy" />,
});
