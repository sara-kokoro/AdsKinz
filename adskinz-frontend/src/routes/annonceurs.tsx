import { createFileRoute } from "@tanstack/react-router";
import { AudienceLanding } from "@/components/public/AudienceLanding";
import { seo } from "@/components/public/PublicShell";

export const Route = createFileRoute("/annonceurs")({
  head: () => seo("Annonceurs — AdsKinz", "Diffusez vos publicités sur Telegram."),
  component: () => <AudienceLanding audience="advertisers" />,
});
