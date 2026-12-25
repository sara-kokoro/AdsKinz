import { createFileRoute, Link } from "@tanstack/react-router";
import { PageHeader, btnPrimary } from "@/components/app/PageHeader";
import { StartChecklist } from "@/components/app/StartChecklist";
import { card } from "@/components/app/Q";
import { LIMITS, POSTING_BOT, SUPPORT_EMAIL, SUPPORT_TELEGRAM } from "@/lib/constants";
import { t } from "@/i18n";

export const Route = createFileRoute("/app/aide")({ component: Help });

// Fonction (et non constante de module) : les textes doivent suivre la langue choisie.
const faq = (): [string, string][] => [
  [t("help.howMuchDoesA"), t("help.faqShare", { pct: LIMITS.publisherShare * 100 })],
  [t("help.whyIsMyChannel"), t("help.faqSuspended", { bot: POSTING_BOT, min: LIMITS.minChannelSubscribers })],
  [t("help.whatIsTheTrust"), t("help.faqTrust", { hours: LIMITS.trustHours })],
  [t("help.whatHappensToMy"), t("help.theUnspentAmountReturns")],
  [t("help.howLongDoesA"), t("help.within48HoursVia")],
];

function Help() {
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <PageHeader title={t("help.title")} />
      <StartChecklist keepWhenDone />
      {faq().map(([qq, a]) => (
        <details key={qq} className={card}><summary className="cursor-pointer font-semibold">{qq}</summary><p className="mt-2 text-[13px] text-muted-foreground">{a}</p></details>
      ))}
      <div className={`${card} space-y-2`}>
        <p className="font-semibold">{t("help.needAHuman")}</p>
        {SUPPORT_TELEGRAM && <a className={btnPrimary} href={`https://t.me/${SUPPORT_TELEGRAM.replace("@", "")}`} target="_blank" rel="noreferrer">{t("help.messageUsOnTelegram")}</a>}
        {SUPPORT_EMAIL && <a className="block text-[13px] text-primary" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>}
        {!SUPPORT_TELEGRAM && !SUPPORT_EMAIL && <p className="text-[13px] text-subtle">{t("help.supportContactComingSoon")}</p>}
        <Link to="/docs/sdk" className="block text-[13px] text-primary">{t("help.sdkDocumentation")}</Link>
      </div>
    </div>
  );
}
