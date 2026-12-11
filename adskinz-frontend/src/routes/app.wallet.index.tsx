import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { q } from "@/hooks/use-api";
import { PageHeader, Section, StatCard, btnGhost, btnPrimary } from "@/components/app/PageHeader";
import { Q, Empty } from "@/components/app/Q";
import { Ledger } from "@/components/app/Ledger";
import { fmtUsd } from "@/lib/format";

export const Route = createFileRoute("/app/wallet/")({ component: WalletPage });

function WalletPage() {
  const w = useQuery(q.wallet);
  const l = useQuery(q.ledger);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Portefeuille" />
      <Q q={w}>{(d) => (
        <>
          <div className="mb-4 rounded-3xl gradient-brand p-5 text-primary-foreground">
            <p className="text-[12px] uppercase tracking-wider opacity-80">Solde total</p>
            <p className="num font-display text-[32px] font-bold">{fmtUsd(d.total)}</p>
          </div>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Déposé" value={fmtUsd(d.deposited)} />
            <StatCard label="Gagné" value={fmtUsd(d.earned)} />
            <StatCard label="En attente" value={fmtUsd(d.held)} />
            <StatCard label="Retirable" value={fmtUsd(d.withdrawable)} />
          </div>
        </>
      )}</Q>
      <div className="mb-6 grid grid-cols-2 gap-2">
        <Link to="/app/wallet/recharger" className={btnPrimary}>Recharger</Link>
        <Link to="/app/wallet/retirer" className={btnGhost}>Retirer</Link>
      </div>
      <Section title="Derniers mouvements" action={<Link to="/app/wallet/historique">Tout voir</Link>}>
        <Q q={l} empty={<Empty text="Aucun mouvement." />}>{(res) => <Ledger entries={res.items.slice(0, 6)} />}</Q>
      </Section>
    </div>
  );
}
