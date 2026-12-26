import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { api, type Placement } from "@/lib/api/endpoints";
import { q, useApiMutation } from "@/hooks/use-api";
import { PageHeader, btnGhost, btnPrimary } from "@/components/app/PageHeader";
import { Empty, Q, card } from "@/components/app/Q";
import { ChannelLogo } from "@/components/app/ChannelLogo";
import { fmtInt } from "@/lib/format";
import { t, getLang } from "@/i18n";

export const Route = createFileRoute("/app/campagne/$id_/diffusions")({
  validateSearch: (s: Record<string, unknown>): { page?: number } => {
    const page = Math.floor(Number(s["page"]));
    return page > 1 ? { page } : {};
  },
  component: Diffusions,
});

function Diffusions() {
  const { id } = Route.useParams();
  const { page = 1 } = Route.useSearch();
  const navigate = Route.useNavigate();
  const campaign = useQuery(q.campaign(id));
  const list = useQuery({ queryKey: ["placements", id, page], queryFn: () => api.campaigns.placements(id, page) });

  useEffect(() => window.scrollTo({ top: 0 }), [page]);

  const go = (n: number) => navigate({ search: n > 1 ? { page: n } : {} });

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("priv.where")} subtitle={campaign.data?.name} backTo={`/app/campagne/${id}`} />
      <Q q={list}>
        {(d) => {
          const total = d.total ?? d.items.length;
          const pages = Math.max(1, Math.ceil(total / (d.pageSize || 10)));
          if (!total) return <Empty text={t("priv.notYet")} />;
          return (
            <>
              <p className="mb-3 text-[13px] text-subtle">{t("priv.total", { n: total })}</p>
              <ul className="space-y-3">
                {d.items.map((p) => <Row key={p.placementId} campaignId={id} p={p} />)}
              </ul>
              {!d.items.length && <Link to="." search={{}} className="text-[13px] font-semibold text-primary">{t("priv.prev")}</Link>}
              {pages > 1 && (
                <nav className="mt-5 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                  <button className={btnGhost} disabled={page <= 1} onClick={() => go(page - 1)}>{t("priv.prev")}</button>
                  <span className="num text-[13px] text-subtle">{t("priv.pageOf", { page, pages })}</span>
                  <button className={btnPrimary} disabled={page >= pages} onClick={() => go(page + 1)}>{t("priv.next")}</button>
                </nav>
              )}
            </>
          );
        }}
      </Q>
    </div>
  );
}

function Row({ campaignId, p }: { campaignId: string; p: Placement }) {
  const invite = useApiMutation(() => api.campaigns.invite(campaignId, p.placementId), {});
  const date = new Date(p.postedAt).toLocaleString(getLang() === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const showActions = p.channelLink || p.live;
  return (
    <li className={card}>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
        <ChannelLogo src={p.channelLogo} name={p.channelName} className="h-12 w-12" textClass="text-[18px]" />
        <div className="min-w-0">
          <p className="break-words font-semibold leading-snug">{p.channelName}</p>
          <p className="num mt-1 text-[12px] text-subtle">{date}{p.isPrivate ? `, ${t("priv.private")}` : ""}</p>
          <p className="mt-1 flex gap-3 text-[12px]">
            <span className={p.live ? "font-semibold text-primary" : "text-subtle"}>{p.live ? t("priv.online") : t("priv.ended")}</span>
            <span className="num text-subtle">{t("priv.views", { n: fmtInt(p.views ?? 0) })}</span>
          </p>
        </div>
      </div>
      {showActions && (
        <div className="mt-3 flex flex-wrap gap-2">
          {p.channelLink && <Ext href={p.channelLink} label={t("priv.seeChannel")} />}
          {p.live && !p.isPrivate && p.postLink && <Ext href={p.postLink} label={t("priv.seeAd")} primary />}
          {p.live && p.isPrivate && !invite.data && (
            <button className={btnPrimary} disabled={invite.isPending} onClick={() => invite.mutate(undefined)}>{t("priv.getLink")}</button>
          )}
          {p.live && invite.data && (
            <>
              <Ext href={invite.data.inviteLink} label={t("priv.join")} primary />
              {invite.data.postLink && <Ext href={invite.data.postLink} label={t("priv.seeAd")} />}
            </>
          )}
        </div>
      )}
    </li>
  );
}

function Ext({ href, label, primary }: { href: string; label: string; primary?: boolean }) {
  return <a className={primary ? btnPrimary : btnGhost} href={href} target="_blank" rel="noopener noreferrer">{label}</a>;
}
