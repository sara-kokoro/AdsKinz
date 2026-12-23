import { createFileRoute } from "@tanstack/react-router";
import { PublicShell, seo } from "@/components/public/PublicShell";

export const Route = createFileRoute("/docs/sdk")({
  head: () => seo("SDK Kinz-ID pour Mini Apps — AdsKinz", "Intègre la monétisation AdsKinz dans ta Mini App Telegram."),
  component: SdkDocs,
});

const SNIPPET = `<script src="https://api.adskinz.me/sdk/kinz-id.js" data-key="TA_CLE_SDK"></script>
<script>
  KinzID.showInterstitial(); // affiche une annonce plein écran
</script>`;

function SdkDocs() {
  return (
    <PublicShell>
      <article className="mx-auto max-w-3xl px-5 pt-6">
        <h1 className="font-display text-[30px] font-bold tracking-tight">SDK Kinz-ID</h1>
        <p className="mt-2 text-[15px] text-muted-foreground">Monétise ta Mini App Telegram avec des annonces interstitielles. Une clé, deux lignes de code.</p>
        <h2 className="mt-8 text-[18px] font-bold">1. Récupère ta clé</h2>
        <p className="mt-2 text-[15px] text-muted-foreground">Ajoute ta Mini App dans « Géré → Mini Apps ». Après validation, sa clé SDK s'affiche sur sa page de détail. Ne la partage pas publiquement.</p>
        <h2 className="mt-8 text-[18px] font-bold">2. Intègre le script</h2>
        <pre className="mt-3 overflow-x-auto rounded-2xl border border-border bg-surface p-4 text-[13px]"><code>{SNIPPET}</code></pre>
        <h2 className="mt-8 text-[18px] font-bold">3. Bonnes pratiques</h2>
        <ul className="mt-2 list-disc space-y-2 pl-5 text-[15px] text-muted-foreground">
          <li>Affiche une annonce entre deux écrans ou deux parties, jamais au premier chargement.</li>
          <li>Ne clique jamais sur tes propres annonces : les revenus frauduleux sont annulés.</li>
          <li>Les gains remontent dans ton portefeuille unique. Les retraits sont actuellement disponibles en USDT ; le FCFA et le naira arrivent bientôt.</li>
        </ul>
      </article>
    </PublicShell>
  );
}
