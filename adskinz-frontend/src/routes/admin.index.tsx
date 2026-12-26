import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/endpoints";
import { PageHeader, Section, StatCard } from "@/components/app/PageHeader";
import { Q } from "@/components/app/Q";
import { fmtInt, fmtUsd } from "@/lib/format";

export const Route = createFileRoute("/admin/")({ component: Overview });

function Overview() {
  const o = useQuery({ queryKey: ["admin", "overview"], queryFn: api.admin.overview, refetchInterval: 30_000 });
  return (
    <>
      <PageHeader title="Aperçu" subtitle="L'essentiel de la plateforme en un coup d'œil" />
      <Q q={o}>
        {(d) => (
          <>
            <Section title="À traiter" action={<Link to="/admin/moderation">Ouvrir la modération</Link>}>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                <StatCard label="Campagnes" value={fmtInt(d.pendingCampaigns)} />
                <StatCard label="Chaînes" value={fmtInt(d.pendingChannels)} />
                <StatCard label="Mini Apps" value={fmtInt(d.pendingMiniApps)} />
                <StatCard label="Retraits" value={fmtInt(d.pendingWithdrawals)} />
                <StatCard label="Anomalies" value={fmtInt(d.openAnomalies)} />
              </div>
            </Section>
            <Section title="Plateforme">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatCard label="Campagnes actives" value={fmtInt(d.activeCampaigns)} />
                <StatCard label="Chaînes actives" value={fmtInt(d.activeChannels)} />
                <StatCard label="Annonceurs" value={fmtInt(d.advertisers)} />
                <StatCard label="Éditeurs" value={fmtInt(d.publishers)} />
              </div>
            </Section>
            <Section title="Argent">
              <div className="grid grid-cols-2 gap-3">
                <StatCard label="Dû aux éditeurs" value={fmtUsd(d.balanceOwedToPublishers)} />
                <StatCard label="Commission du jour" value={fmtUsd(d.commissionToday)} />
              </div>
            </Section>
          </>
        )}
      </Q>
    </>
  );
}
