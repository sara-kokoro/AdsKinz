import { createFileRoute } from "@tanstack/react-router";
import { Docs } from "@/components/public/Docs";
import { seo } from "@/components/public/PublicShell";

export const Route = createFileRoute("/docs/sdk")({
  head: () => seo("Documentation — AdsKinz", "Chaînes, Mini Apps, SDK Kinz-ID, campagnes et retraits sur AdsKinz."),
  component: Docs,
});
