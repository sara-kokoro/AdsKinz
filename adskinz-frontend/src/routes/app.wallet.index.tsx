import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { q } from "@/hooks/use-api";
import { PageHeader, Section, StatCard } from "@/components/app/PageHeader";
import { Q, Empty } from "@/components/app/Q";
import { Ledger } from "@/components/app/Ledger";
import { fmtUsd } from "@/lib/format";
import { t, getLang } from "@/i18n";
import { DepositList } from "@/components/app/DepositList";
import { ArrowDownToLine, ArrowUpFromLine, Repeat } from "lucide-react";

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
            <div className="flex items-center gap-2">
              <img src="/logo-192.png" alt="" className="h-7 w-7" />
              <p className="text-[12px] uppercase tracking-wider opacity-80">{t("landing.walletBalance")}</p>
            </div>
            <p className="num font-display text-[36px] font-bold">{fmtUsd(d.total)}</p>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center text-[12px] font-semibold">
              <Link to="/app/wallet/recharger" className="pressable flex flex-col items-center gap-1 rounded-2xl bg-black/20 p-3"><ArrowDownToLine className="h-5 w-5" />{t("dash.topUp")}</Link>
              <Link to="/app/wallet/retirer" className="pressable flex flex-col items-center gap-1 rounded-2xl bg-black/20 p-3"><ArrowUpFromLine className="h-5 w-5" />{t("landing.walletWithdraw")}</Link>
              <Link to="/app/wallet/echanger" className="pressable flex flex-col items-center gap-1 rounded-2xl bg-black/20 p-3"><Repeat className="h-5 w-5" />{getLang() === "en" ? "Convert" : "Convertir"}</Link>
            </div>
          </div>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label={t("landing.walletDeposit")} value={fmtUsd(d.deposited)} />
            <StatCard label={t("landing.walletEarn")} value={fmtUsd(d.earned)} />
            <StatCard label={t("status.awaiting_confirmation")} value={fmtUsd(d.held)} />
            <StatCard label={t("wallet.withdrawable2")} value={fmtUsd(d.withdrawable)} />
          </div>
        </>
      )}</Q>
      <Section title={t("wallet.deposits")} action={<Link to="/app/wallet/historique">{t("common.seeAll")}</Link>}>
        <DepositList limit={3} />
      </Section>
      <Section title={t("wallet.latestActivity")} action={<Link to="/app/wallet/historique">{t("common.seeAll")}</Link>}>
        <Q q={l} empty={<Empty text={t("wallet.noActivity")} />}>{(res) => <Ledger entries={res.items.slice(0, 6)} />}</Q>
      </Section>
    </div>
  );
}
