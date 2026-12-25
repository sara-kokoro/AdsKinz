import { PublicShell } from "@/components/public/PublicShell";

type Block = string | string[] | { c: string };

const SECTIONS: { id: string; title: string; blocks: Block[] }[] = [
 {
  "id": "demarrer",
  "title": "Démarrer",
  "blocks": [
   "AdsKinz est une régie publicitaire Telegram. Les annonceurs diffusent des publicités ; les éditeurs les affichent dans leurs chaînes ou Mini Apps et sont rémunérés.",
   [
    "Créez votre compte sur adskinz.me et confirmez votre email.",
    "Choisissez votre rôle : annonceur ou éditeur. Un seul portefeuille réunit vos soldes."
   ]
  ]
 },
 {
  "id": "chaine",
  "title": "Ajouter une chaîne",
  "blocks": [
   "Conditions :",
   [
    "Au moins 200 abonnés et un lien public.",
    "@adskinzbot administrateur, avec les droits de publier et de supprimer des messages."
   ],
   "Étapes : ajoutez la chaîne dans « Géré », attendez la validation, puis appuyez sur Démarrer. Tant qu’elle n’est pas démarrée, elle ne reçoit aucune publicité.",
   "Les 72 premières heures sont une période de confiance, limitée à une publicité par jour. Une chaîne qui passe sous le seuil ou retire les droits du bot est suspendue."
  ]
 },
 {
  "id": "sdk",
  "title": "Mini Apps et SDK Kinz-ID",
  "blocks": [
   "Ajoutez votre Mini App dans « Géré ». Après validation, copiez sa clé sur sa page de détail. Puis intégrez le script :",
   {
    "c": "<script src=\"https://telegram.org/js/telegram-web-app.js\"></script>\n<script src=\"https://api.adskinz.me/sdk/kinz.js\" data-kinz-id=\"VOTRE_CLE\"></script>"
   },
   "Affichez une annonce plein écran au moment voulu :",
   {
    "c": "KinzID.showInterstitial();"
   },
   [
    "Affichez l’annonce entre deux écrans, pas au premier chargement.",
    "Si vous avez enregistré le token du bot de la Mini App, les appels doivent venir de cette Mini App.",
    "S’il n’y a pas de publicité disponible, rien ne s’affiche : votre application doit continuer normalement."
   ]
  ]
 },
 {
  "id": "annonceurs",
  "title": "Lancer une campagne",
  "blocks": [
   "Rechargez votre solde, créez la campagne et son visuel, choisissez le ciblage et l’enchère. Elle est diffusée après modération.",
   [
    "CPM : à partir de 1 $ pour un post et 1,50 $ pour un interstitiel, 10 $ au maximum.",
    "CPC : de 0,01 $ à 0,05 $.",
    "Ajout de budget : 3 $ minimum."
   ],
   "Si le solde ne couvre plus le budget, la campagne est mise en pause et ses publications sont retirées."
  ]
 },
 {
  "id": "retraits",
  "title": "Retraits",
  "blocks": [
   "Minimum : 10 $. Un seul retrait peut être en cours à la fois.",
   [
    "Crypto : USDT sur TON ou BEP20.",
    "PayPal : indiquez l’email du compte.",
    "Mobile Money : choisissez le pays, l’opérateur, le numéro et le nom du titulaire. Pour les pays en franc CFA : 1 $ = 510 FCFA."
   ],
   "Les demandes sont vérifiées avant paiement. En cas de refus, le montant revient sur votre solde."
  ]
 },
 {
  "id": "parrainage",
  "title": "Parrainage",
  "blocks": [
   "Partagez votre lien depuis « Profil → Parrainage ».",
   [
    "3 % des gains des éditeurs parrainés.",
    "5 % des dépôts des annonceurs parrainés."
   ]
  ]
 },
 {
  "id": "regles",
  "title": "Règles et aide",
  "blocks": [
   [
    "Ne cliquez jamais sur vos propres publicités et n’achetez pas de faux abonnés ou clics : les revenus frauduleux sont annulés.",
    "Les publicités et les chaînes sont modérées.",
    "AdsKinz ne vous demandera jamais votre mot de passe ni vos codes."
   ],
   "Besoin d’aide ? Écrivez au support : https://t.me/kingcey"
  ]
 }
];

export function Docs() {
  return (
    <PublicShell>
      <div className="mx-auto max-w-6xl gap-10 px-5 pb-16 pt-8 lg:grid lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="Sommaire" className="mb-8 lg:sticky lg:top-24 lg:self-start">
          <p className="mb-2 text-[12px] font-bold uppercase tracking-wider text-subtle">Sommaire</p>
          <ul className="space-y-1 rounded-2xl border border-border bg-surface p-3">
            {SECTIONS.map((s) => <li key={s.id}><a href={`#${s.id}`} className="block rounded-lg px-2 py-1.5 text-[14px] hover:bg-muted">{s.title}</a></li>)}
          </ul>
        </nav>
        <article className="min-w-0">
          <h1 className="font-display text-[32px] font-bold tracking-tight">Documentation AdsKinz</h1>
          {SECTIONS.map((s) => (
            <section key={s.id} id={s.id} className="scroll-mt-24 border-b border-border py-8">
              <h2 className="text-[21px] font-bold">{s.title}</h2>
              {s.blocks.map((b, i) =>
                typeof b === "string" ? <p key={i} className="mt-3 break-words text-[15px] leading-relaxed text-muted-foreground">{b}</p>
                : Array.isArray(b) ? <ul key={i} className="mt-3 list-disc space-y-2 pl-5 text-[15px] text-muted-foreground">{b.map((x) => <li key={x}>{x}</li>)}</ul>
                : <pre key={i} className="mt-3 overflow-x-auto rounded-2xl border border-border bg-surface p-4 text-[13px]"><code>{b.c}</code></pre>,
              )}
            </section>
          ))}
        </article>
      </div>
    </PublicShell>
  );
}
