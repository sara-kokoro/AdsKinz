import { createFileRoute } from "@tanstack/react-router";
import { AudienceLanding } from "@/components/public/AudienceLanding";
import { seo } from "@/components/public/PublicShell";

export const Route = createFileRoute("/editeurs")({
  head: () => seo("Éditeurs — AdsKinz", "Gagnez de l’argent avec votre chaîne ou Mini App Telegram."),
  component: () => <AudienceLanding audience="publishers" />,
});
