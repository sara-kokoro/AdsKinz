import { Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { PublicShell } from "./PublicShell";

type Item = { h: string; p: string[]; list?: string[] };

const UPDATED = "4 décembre 2026";

const TERMS: Item[] = [
  {
    h: "1. Objet et champ d'application",
    p: [
      "Les présentes conditions générales (« Conditions ») régissent l'accès et l'utilisation de la plateforme AdsKinz, accessible depuis adskinz.me et ses sous-domaines, ainsi que depuis Telegram via les bots @adskinzbot et @adskinz2bot et les Mini Apps qui y sont rattachées (ensemble, le « Service »).",
      "Le Service met en relation deux catégories d'utilisateurs : les annonceurs, qui créent et financent des campagnes publicitaires, et les éditeurs, propriétaires de chaînes Telegram ou de Mini Apps, qui diffusent ces campagnes et perçoivent une part des revenus générés. Un même compte peut cumuler les deux rôles.",
      "En créant un compte ou en utilisant le Service de quelque manière que ce soit, tu acceptes sans réserve les présentes Conditions. Si tu n'es pas d'accord avec l'une de leurs dispositions, tu dois cesser d'utiliser le Service.",
    ],
  },
  {
    h: "2. Qui peut utiliser AdsKinz",
    p: [
      "Le Service est ouvert aux personnes majeures (ou ayant l'âge légal de majorité dans leur pays de résidence) disposant de la capacité juridique de contracter, ainsi qu'aux personnes morales agissant par l'intermédiaire d'un représentant habilité.",
      "Tu es seul responsable de vérifier que l'utilisation d'AdsKinz, notamment la détention de crypto-monnaies et la perception de revenus publicitaires, est licite dans ta juridiction de résidence. AdsKinz ne garantit pas que le Service soit adapté ou autorisé dans tous les pays.",
    ],
  },
  {
    h: "3. Compte, identité et sécurité",
    p: [
      "Un compte peut être créé par e-mail et mot de passe, ou via le widget de connexion Telegram (@adskinz2bot). Un même compte Telegram ne peut être rattaché qu'à un seul compte AdsKinz ; aucune fusion automatique n'est effectuée entre deux comptes distincts.",
      "Le rôle choisi à l'inscription (annonceur ou éditeur) détermine uniquement l'écran d'accueil par défaut. Les deux profils partagent un portefeuille commun et peuvent être activés à la demande ; tu peux changer de mode à tout moment dans les paramètres sans perdre ton solde, tes campagnes ou tes chaînes.",
      "Tu es responsable de la confidentialité de tes identifiants et de toute activité effectuée depuis ton compte. Préviens-nous sans délai si tu soupçonnes un accès non autorisé.",
      "Il n'existe pas aujourd'hui de fonctionnalité de réinitialisation automatique de mot de passe en cas d'oubli ; contacte l'assistance pour recouvrer l'accès à ton compte.",
    ],
  },
  {
    h: "4. Campagnes publicitaires (annonceurs)",
    p: [
      "Une campagne devient active dès sa création, sans validation préalable, et commence à être diffusée dès qu'elle dispose d'un budget. Chaque campagne dispose d'un budget isolé : elle ne peut jamais dépenser plus que ce qui lui a été alloué.",
      "Le premier financement ou la recharge d'une campagne est soumis à un montant minimum, actuellement fixé à 3 $. Ce minimum, comme les plafonds et planchers d'enchère (coût pour mille affichages, coût par clic) et le budget quotidien minimum, peuvent être ajustés par AdsKinz à tout moment ; la version en vigueur au moment de l'action concernée s'applique.",
      "Une campagne doit comporter entre un et six créatifs publicitaires. Chaque créatif respecte le format imposé par Telegram (texte limité, titre, bouton choisi parmi une liste de libellés prédéfinis, lien de destination en https, image facultative) ; au moins un créatif actif doit exister en permanence pour que la campagne continue à être diffusée. La rotation entre créatifs d'une même campagne est équitable et ne peut être choisie par l'annonceur.",
      "Si une campagne est arrêtée définitivement ou si son budget est réduit, la part non dépensée est reversée au portefeuille de l'annonceur, au prorata de son origine (voir article 7).",
      "AdsKinz n'exerce pas de modération préalable des campagnes ; elle se réserve toutefois le droit de suspendre, mettre en pause ou arrêter une campagne, à tout moment et sans préavis, si son contenu enfreint l'article 9 ou la réglementation applicable.",
    ],
  },
  {
    h: "5. Chaînes Telegram et Mini Apps (éditeurs)",
    p: [
      "Pour être éligible à la diffusion publicitaire, une chaîne doit compter au minimum 500 abonnés, vérifiés en temps réel auprès de Telegram, et désigner @adskinzbot comme administrateur avec les droits de publication et de suppression de messages. Une chaîne qui repasse sous ce seuil est automatiquement suspendue.",
      "Après validation, une chaîne entre dans une période de confiance de 72 heures durant laquelle la diffusion est limitée à une publicité par jour, avant de passer en diffusion normale (jusqu'à trois publicités par jour).",
      "Les Mini Apps intègrent les publicités interstitielles via le kit de développement Kinz-ID fourni par AdsKinz. L'éditeur est responsable de la bonne intégration de ce kit et du respect, par sa Mini App, des règles de la plateforme Telegram.",
      "Les gains générés par une chaîne ou une Mini App sont crédités sur le solde gagné du compte de l'éditeur, selon la répartition de revenus définie à l'article 6.",
    ],
  },
  {
    h: "6. Répartition des revenus",
    p: [
      "Sur chaque diffusion publicitaire rémunérée, AdsKinz conserve une commission de 45 % ; le solde, soit 55 %, est crédité à l'éditeur dont le support a diffusé l'annonce. Ce taux peut évoluer ; le taux applicable est celui en vigueur au moment de la diffusion facturée.",
    ],
  },
  {
    h: "7. Portefeuille, dépôts et retraits",
    p: [
      "Le portefeuille de chaque compte distingue deux soldes. Le solde déposé correspond aux sommes rechargées par l'utilisateur ; il sert exclusivement à financer des campagnes ou un abonnement Premium et n'est en aucun cas retirable. Le solde gagné correspond aux gains d'éditeur et aux commissions de parrainage ; il peut être retiré ou réutilisé pour financer des campagnes.",
      "Lorsqu'une dépense est effectuée, le solde déposé est utilisé en priorité, puis le solde gagné. Lorsqu'une campagne est remboursée, le remboursement est réparti au prorata de la façon dont elle avait été financée, afin qu'un dépôt ne devienne jamais retirable par ce biais.",
      "Les recharges s'effectuent en USDT, sur les réseaux TON, TRC20 ou BEP20. Aucun montant minimum n'est imposé par AdsKinz pour recharger son solde, sous réserve des minimums techniques et frais propres à chaque réseau crypto, indiqués au moment du dépôt. Le paiement par carte bancaire et par PayPal sera proposé prochainement.",
      "Les retraits sont actuellement disponibles en USDT sur le réseau TON, vers une adresse fournie par l'utilisateur, à partir de 10 $, avec un délai de traitement pouvant aller jusqu'à 48 heures. Les retraits en FCFA et en naira seront proposés prochainement. Le droit au retrait n'est ouvert qu'une fois la première chaîne de l'éditeur approuvée, avec un délai de carence de 72 heures après cette approbation.",
      "AdsKinz n'est ni une banque, ni un établissement de monnaie électronique, ni un prestataire de services sur actifs numériques au sens d'une réglementation spécifique. Les soldes du portefeuille ne génèrent aucun intérêt et ne constituent pas un dépôt bancaire garanti.",
    ],
  },
  {
    h: "8. Parrainage et abonnement Premium",
    p: [
      "Chaque utilisateur peut parrainer d'autres utilisateurs au moyen d'un lien ou d'un code personnel. Un éditeur perçoit une commission de 3 % sur les gains de ses filleuls ; un annonceur perçoit une commission de 5 % sur les dépôts de ses filleuls. Ces commissions sont créditées sur le solde gagné du parrain.",
      "L'abonnement Premium annonceur, au tarif de 9,99 $ pour 30 jours, donne accès à un badge distinctif et, lorsque la fonctionnalité sera disponible, à la génération assistée par IA de visuels publicitaires. Le renouvellement n'est pas automatique sauf activation expresse de cette option par l'utilisateur, qui peut la désactiver à tout moment ; aucun remboursement au prorata n'est accordé en cas de résiliation en cours de période.",
    ],
  },
  {
    h: "9. Contenu autorisé et usages interdits",
    p: [
      "Tout contenu diffusé sur AdsKinz, qu'il s'agisse d'un créatif publicitaire, du nom ou de la description d'une chaîne ou d'une Mini App, doit être licite, conforme aux conditions d'utilisation de Telegram et respectueux des présentes Conditions.",
    ],
    list: [
      "Contenu illégal, frauduleux, ou faisant la promotion d'activités illégales dans le pays de diffusion ou de destination",
      "Hameçonnage, fausses promesses de gain, systèmes pyramidaux ou schémas de Ponzi",
      "Contenu pour adultes, violent, haineux, discriminatoire ou incitant à la haine",
      "Usurpation d'identité d'un tiers, d'une marque ou d'une institution",
      "Conseils financiers, médicaux ou juridiques présentés comme professionnels sans l'être",
      "Logiciels malveillants, liens trompeurs ou toute tentative de contourner les mécanismes de suivi ou de facturation d'AdsKinz",
    ],
  },
  {
    h: "10. Suspension et résiliation",
    p: [
      "AdsKinz peut suspendre ou clôturer un compte, une campagne, une chaîne ou une Mini App, à tout moment, en cas de manquement aux présentes Conditions, de fraude avérée ou suspectée, ou sur demande d'une autorité compétente. Les sommes correspondant au solde déposé restant, hors litige en cours, peuvent faire l'objet d'un remboursement sur demande motivée adressée à l'assistance.",
      "Tu peux cesser d'utiliser le Service à tout moment. La clôture d'un compte n'éteint pas les obligations déjà nées, notamment le paiement de sommes dues ou la restitution de gains perçus de façon frauduleuse.",
    ],
  },
  {
    h: "11. Responsabilité et garanties",
    p: [
      "Le Service est fourni « en l'état ». AdsKinz ne garantit pas une disponibilité ininterrompue, l'absence d'erreurs, ni un niveau de revenus publicitaires déterminé pour les éditeurs ou un niveau de performance déterminé pour les campagnes des annonceurs.",
      "Les crypto-monnaies acceptées sur AdsKinz sont soumises à une volatilité de marché et à des risques techniques propres à leurs réseaux respectifs (congestion, frais, irréversibilité des transactions). AdsKinz ne peut être tenue responsable des pertes résultant de l'envoi d'une transaction vers une adresse ou un réseau erroné par l'utilisateur, ni des fluctuations de valeur entre le moment d'un dépôt et son utilisation.",
      "Dans toute la mesure permise par la loi applicable, la responsabilité d'AdsKinz envers un utilisateur est limitée au montant du solde déposé de son compte au moment du fait générateur.",
    ],
  },
  {
    h: "12. Modification des Conditions",
    p: [
      "AdsKinz peut modifier les présentes Conditions à tout moment. Toute modification substantielle sera signalée sur le Service avec une date de mise à jour. La poursuite de l'utilisation du Service après l'entrée en vigueur d'une modification vaut acceptation de celle-ci.",
    ],
  },
  {
    h: "13. Droit applicable et litiges",
    p: [
      "Les présentes Conditions sont régies par le droit togolais. À défaut de résolution amiable dans un délai raisonnable, tout litige relatif à leur validité, leur interprétation ou leur exécution relève de la compétence des juridictions togolaises, sous réserve des dispositions impératives éventuellement applicables dans le pays de résidence de l'utilisateur consommateur.",
    ],
  },
  {
    h: "14. Contact",
    p: [
      "Pour toute question relative aux présentes Conditions, tu peux contacter l'assistance AdsKinz depuis la rubrique Aide de ton compte, ou par les canaux de support indiqués sur le site.",
    ],
  },
];

const PRIVACY: Item[] = [
  {
    h: "1. Qui est responsable de tes données",
    p: [
      "La présente politique décrit comment AdsKinz collecte, utilise et protège les données personnelles des utilisateurs du Service, qu'ils soient annonceurs, éditeurs, ou simples visiteurs du site adskinz.me.",
      "AdsKinz est éditée et exploitée à titre indépendant. Pour toute question relative à tes données ou pour exercer l'un des droits décrits à l'article 7, contacte l'assistance depuis la rubrique Aide de ton compte.",
    ],
  },
  {
    h: "2. Données que nous collectons",
    p: ["Selon la façon dont tu utilises le Service, nous collectons :"],
    list: [
      "Les informations de compte : adresse e-mail, mot de passe (stocké sous forme chiffrée, jamais en clair), nom affiché, langue préférée",
      "Les informations liées à Telegram : identifiant Telegram, nom d'utilisateur, photo de profil, lorsque tu utilises la connexion via le widget Telegram ; jamais ton mot de passe Telegram, qui ne transite jamais par AdsKinz",
      "Les informations relatives aux chaînes et Mini Apps que tu déclares : identifiant, nombre d'abonnés, catégorie, statut d'administration du bot",
      "Les informations de paiement nécessaires au service : adresses de dépôt et de retrait crypto que tu fournis, historique des dépôts, campagnes, gains et retraits ; AdsKinz ne stocke jamais de clé privée de wallet appartenant à un utilisateur",
      "Les données techniques de connexion : adresse IP (conservée sous forme anonymisée pour la détection de fraude), type d'appareil, journaux d'activité du compte",
      "Le contenu que tu soumets : textes, titres, liens et images de tes créatifs publicitaires",
    ],
  },
  {
    h: "3. Pourquoi nous utilisons ces données",
    p: ["Tes données sont utilisées exclusivement pour :"],
    list: [
      "Créer et sécuriser ton compte, et te permettre de basculer entre les modes annonceur et éditeur",
      "Faire fonctionner tes campagnes, tes chaînes et tes Mini Apps, et calculer les diffusions, clics et gains correspondants",
      "Traiter tes dépôts et tes retraits, et prévenir la fraude",
      "T'envoyer les notifications liées à ton compte, lorsque cette fonctionnalité est active",
      "Améliorer le Service et diagnostiquer les problèmes techniques",
      "Répondre à nos obligations légales et aux demandes des autorités compétentes",
    ],
  },
  {
    h: "4. Avec qui tes données sont partagées",
    p: [
      "Tes données ne sont jamais vendues. Elles peuvent être partagées, dans la stricte mesure nécessaire, avec : les prestataires techniques qui hébergent le Service et sa base de données, les services tiers utilisés pour l'envoi d'e-mails, Telegram lui-même pour le fonctionnement de la connexion, des bots et des Mini Apps, et les autorités compétentes lorsque la loi l'exige.",
      "Un éditeur peut voir les créatifs publicitaires diffusés sur ses propres chaînes ou Mini Apps, ainsi que des statistiques agrégées de diffusion ; il ne voit jamais les informations de compte ou de paiement des annonceurs.",
    ],
  },
  {
    h: "5. Durée de conservation",
    p: [
      "Tes données de compte sont conservées tant que ton compte est actif. Les données nécessaires au respect d'obligations comptables, fiscales ou de lutte contre la fraude sont conservées au-delà de la clôture du compte, pour la durée exigée par la réglementation applicable.",
      "Les journaux techniques et données de connexion anonymisées sont conservés pour une durée limitée, strictement nécessaire à la détection de fraude et à la sécurité du Service.",
    ],
  },
  {
    h: "6. Sécurité",
    p: [
      "Les mots de passe sont stockés sous forme chiffrée. Les connexions au Service sont chiffrées (HTTPS). L'accès aux données de production est limité aux besoins techniques du Service. Aucun système n'étant infaillible, nous t'invitons à utiliser un mot de passe unique et robuste et à ne jamais le communiquer à un tiers, y compris à quiconque se présentant comme membre de l'assistance AdsKinz.",
    ],
  },
  {
    h: "7. Tes droits",
    p: [
      "Tu peux à tout moment consulter et modifier tes informations de compte depuis les paramètres. Tu peux demander l'export de ton historique d'activité et de transactions, ainsi que la suppression de ton compte, en t'adressant à l'assistance.",
      "Selon ton pays de résidence, tu peux disposer de droits supplémentaires (accès, rectification, effacement, limitation, opposition, portabilité). Nous traiterons toute demande dans un délai raisonnable, dans les limites imposées par nos obligations légales de conservation.",
    ],
  },
  {
    h: "8. Cookies et traceurs",
    p: [
      "Le site utilise uniquement les cookies et le stockage local strictement nécessaires au fonctionnement du Service : maintien de ta session de connexion, mémorisation de ta langue et de tes préférences d'affichage. Nous n'utilisons pas de cookies publicitaires tiers ni de traceurs à des fins de suivi marketing sur le site adskinz.me.",
    ],
  },
  {
    h: "9. Transferts internationaux",
    p: [
      "Compte tenu de la nature du Service, tes données peuvent être traitées par des prestataires situés dans des pays différents du tien, y compris en dehors de ton pays de résidence. Nous veillons à ce que ces prestataires offrent des garanties de sécurité appropriées.",
    ],
  },
  {
    h: "10. Modification de cette politique",
    p: [
      "Cette politique peut être mise à jour pour refléter une évolution du Service ou de la réglementation applicable. La date de dernière mise à jour figure en haut de cette page ; toute modification substantielle te sera signalée sur le Service.",
    ],
  },
];

const SECTIONS = {
  terms: { title: "Conditions d'utilisation", items: TERMS },
  privacy: { title: "Politique de confidentialité", items: PRIVACY },
} as const;

export function LegalPage({ kind }: { kind: keyof typeof SECTIONS }) {
  const s = SECTIONS[kind];
  return (
    <PublicShell>
      <article className="mx-auto max-w-3xl px-5 pb-24 pt-6">
        <Link to="/" className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary"><ChevronLeft className="h-4 w-4" />AdsKinz</Link>
        <h1 className="mt-4 font-display text-[30px] font-bold tracking-tight">{s.title}</h1>
        <p className="mt-2 text-[12px] text-subtle">Dernière mise à jour : {UPDATED}. Ce document a été rédigé pour refléter le fonctionnement réel d'AdsKinz ; une relecture par un professionnel du droit reste recommandée avant toute utilisation commerciale, notamment pour les aspects financiers et crypto propres à chaque pays.</p>
        <div className="mt-8 space-y-7">
          {s.items.map((item) => (
            <section key={item.h}>
              <h2 className="text-[17px] font-bold">{item.h}</h2>
              <div className="mt-2 space-y-3">
                {item.p.map((para, i) => (
                  <p key={i} className="text-[15px] leading-relaxed text-muted-foreground">{para}</p>
                ))}
              </div>
              {item.list && (
                <ul className="mt-3 space-y-1.5 border-l-2 border-border pl-4">
                  {item.list.map((li, i) => (
                    <li key={i} className="text-[14px] leading-relaxed text-muted-foreground">{li}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </article>
    </PublicShell>
  );
}
