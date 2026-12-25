import { PublicShell } from "@/components/public/PublicShell";
import { useT } from "@/i18n";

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
   "Rechargez votre solde, créez la campagne et son visuel, choisissez le ciblage et l’enchère. Elle est diffusée après modération. Vous pouvez mettre votre texte en forme : gras, italique, souligné, citation et spoiler.",
   [
    "CPM : à partir de 0,50 $ pour un post et 0,80 $ pour un interstitiel, 10 $ au maximum.",
    "CPC : à partir de 0,010 $ (0,013 $ par défaut).",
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

const SECTIONS_EN: typeof SECTIONS = [{"id": "demarrer", "title": "Getting started", "blocks": ["AdsKinz is a Telegram ad network. Advertisers run ads; publishers display them in their channels or Mini Apps and get paid.", ["Create your account on adskinz.me and confirm your email.", "Choose your role: advertiser or publisher. A single wallet holds your balances."]]}, {"id": "chaine", "title": "Add a channel", "blocks": ["Requirements:", ["At least 200 subscribers and a public link.", "@adskinzbot as administrator, with rights to post and delete messages."], "Steps: add the channel under “Managed”, wait for approval, then press Start. Until it is started, it receives no ads.", "The first 72 hours are a trust period, limited to one ad per day. A channel that drops below the minimum or removes the bot rights is suspended."]}, {"id": "sdk", "title": "Mini Apps and Kinz-ID SDK", "blocks": ["Add your Mini App under “Managed”. Once approved, copy its key from its detail page. Then add the script:", {"c": "<script src=\"https://telegram.org/js/telegram-web-app.js\"></script>\n<script src=\"https://api.adskinz.me/sdk/kinz.js\" data-kinz-id=\"YOUR_KEY\"></script>"}, "Show a full-screen ad when you want:", {"c": "KinzID.showInterstitial();"}, ["Show the ad between two screens, not on first load.", "If you registered the Mini App bot token, calls must come from that Mini App.", "If no ad is available, nothing is displayed: your app must carry on normally."]]}, {"id": "annonceurs", "title": "Launch a campaign", "blocks": ["Top up your balance, create the campaign and its creative, choose targeting and bid. It runs after moderation. You can format your text: bold, italic, underline, quote and spoiler.", ["CPM: from $0.50 for a post and $0.80 for an interstitial, up to $10.", "CPC: from $0.010 (default $0.013).", "Budget top-up: $3 minimum."], "If your balance no longer covers the budget, the campaign is paused and its posts are removed."]}, {"id": "retraits", "title": "Withdrawals", "blocks": ["Minimum: $10. Only one withdrawal can be in progress at a time.", ["Crypto: USDT on TON or BEP20.", "PayPal: enter the account email.", "Mobile Money: choose country, operator, number and account holder name. For CFA franc countries: $1 = 510 FCFA."], "Requests are reviewed before payment. If rejected, the amount returns to your balance."]}, {"id": "parrainage", "title": "Referrals", "blocks": ["Share your link from “Profile → Referrals”.", ["3% of the earnings of referred publishers.", "5% of the deposits of referred advertisers."]]}, {"id": "regles", "title": "Rules and help", "blocks": [["Never click your own ads and never buy fake subscribers or clicks: fraudulent revenue is cancelled.", "Ads and channels are moderated.", "AdsKinz will never ask for your password or codes."], "Need help? Contact support: https://t.me/kingcey"]}];

export function Docs() {
  const { lang } = useT();
  const en = lang === "en";
  const sections = en ? SECTIONS_EN : SECTIONS;
  return (
    <PublicShell>
      <div className="mx-auto max-w-6xl gap-10 px-5 pb-16 pt-8 lg:grid lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label={en ? "Contents" : "Sommaire"} className="mb-8 lg:sticky lg:top-24 lg:self-start">
          <p className="mb-2 text-[12px] font-bold uppercase tracking-wider text-subtle">{en ? "Contents" : "Sommaire"}</p>
          <ul className="space-y-1 rounded-2xl border border-border bg-surface p-3">
            {sections.map((s) => <li key={s.id}><a href={`#${s.id}`} className="block rounded-lg px-2 py-1.5 text-[14px] hover:bg-muted">{s.title}</a></li>)}
          </ul>
        </nav>
        <article className="min-w-0">
          <h1 className="font-display text-[32px] font-bold tracking-tight">{en ? "AdsKinz documentation" : "Documentation AdsKinz"}</h1>
          {sections.map((s) => (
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
