import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { q } from "@/hooks/use-api";
import { PageHeader, Section, StatCard, btnGhost, btnPrimary } from "@/components/app/PageHeader";
import { Q, Empty } from "@/components/app/Q";
import { Ledger } from "@/components/app/Ledger";
import { fmtUsd } from "@/lib/format";
import { t, getLang } from "@/i18n";

export const Route = createFileRoute("/app/wallet/")({ component: WalletPage });

function WalletPage() {
  const w = useQuery(q.wallet);
  const l = useQuery(q.ledger);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("wallet.wallet")} />
      <Q q={w}>{(d) => (
        <>
          <div className="mb-4 rounded-3xl gradient-brand p-5 text-primary-foreground">
            <p className="text-[12px] uppercase tracking-wider opacity-80">{t("landing.walletBalance")}</p>
            <p className="num font-display text-[32px] font-bold">{fmtUsd(d.total)}</p>
          </div>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label={t("landing.walletDeposit")} value={fmtUsd(d.deposited)} />
            <StatCard label={t("landing.walletEarn")} value={fmtUsd(d.earned)} />
            <StatCard label={t("status.awaiting_confirmation")} value={fmtUsd(d.held)} />
            <StatCard label={t("wallet.withdrawable2")} value={fmtUsd(d.withdrawable)} />
          </div>
        </>
      )}</Q>
      <div className="mb-6 grid grid-cols-2 gap-2">
        <Link to="/app/wallet/recharger" className={btnPrimary}>{t("dash.topUp")}</Link>
        <Link to="/app/wallet/retirer" className={btnGhost}>{t("landing.walletWithdraw")}</Link>
        <Link to="/app/wallet/echanger" className={`${btnGhost} col-span-2`}>{getLang() === "en" ? "Convert to FCFA" : "Convertir en FCFA"}</Link>
      </div>
      <Section title={t("wallet.latestActivity")} action={<Link to="/app/wallet/historique">{t("common.seeAll")}</Link>}>
        <Q q={l} empty={<Empty text={t("wallet.noActivity")} />}>{(res) => <Ledger entries={res.items.slice(0, 6)} />}</Q>
      </Section>
    </div>
  );
}
