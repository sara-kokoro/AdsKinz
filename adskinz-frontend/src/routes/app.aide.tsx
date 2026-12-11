import { createFileRoute, Link } from "@tanstack/react-router";
import { PageHeader, btnPrimary } from "@/components/app/PageHeader";
import { card } from "@/components/app/Q";
import { LIMITS, POSTING_BOT, SUPPORT_EMAIL, SUPPORT_TELEGRAM } from "@/lib/constants";

export const Route = createFileRoute("/app/aide")({ component: Help });

const FAQ = [
  ["Combien gagne un éditeur ?", `${LIMITS.publisherShare * 100} % de ce que paient les annonceurs pour les vues sur ta chaîne.`],
  ["Pourquoi ma chaîne est suspendue ?", `Soit @${POSTING_BOT} n'est plus administrateur, soit la chaîne a moins de ${LIMITS.minChannelSubscribers} abonnés.`],
  ["Qu'est-ce que la période de confiance ?", `Les ${LIMITS.trustHours} premières heures, nous vérifions la qualité des vues avant de verser les gains.`],
  ["Que devient mon budget si j'arrête une campagne ?", "Le montant non dépensé revient immédiatement sur ton solde."],
  ["Combien de temps pour un retrait ?", "Sous 48 h, en Mobile Money ou en USDT."],
];

function Help() {
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <PageHeader title="Aide" />
      {FAQ.map(([qq, a]) => (
        <details key={qq} className={card}><summary className="cursor-pointer font-semibold">{qq}</summary><p className="mt-2 text-[13px] text-muted-foreground">{a}</p></details>
      ))}
      <div className={`${card} space-y-2`}>
        <p className="font-semibold">Besoin d'un humain ?</p>
        {SUPPORT_TELEGRAM && <a className={btnPrimary} href={`https://t.me/${SUPPORT_TELEGRAM.replace("@", "")}`} target="_blank" rel="noreferrer">Écrire sur Telegram</a>}
        {SUPPORT_EMAIL && <a className="block text-[13px] text-primary" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>}
        {!SUPPORT_TELEGRAM && !SUPPORT_EMAIL && <p className="text-[13px] text-subtle">Contact du support bientôt disponible.</p>}
        <Link to="/docs/sdk" className="block text-[13px] text-primary">Documentation SDK</Link>
      </div>
    </div>
  );
}
