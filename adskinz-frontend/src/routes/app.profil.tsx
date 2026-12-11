import { Outlet, createFileRoute } from "@tanstack/react-router";
import { seo } from "@/components/public/PublicShell";

export const Route = createFileRoute("/app/profil")({
  head: () => seo("Profil — AdsKinz", "Ton compte, tes réglages et tes avantages AdsKinz."),
  component: ProfileLayout,
});

function ProfileLayout() {
  return <Outlet />;
}
