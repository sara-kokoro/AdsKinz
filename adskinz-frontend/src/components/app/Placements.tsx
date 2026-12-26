import { useQuery } from "@tanstack/react-query";
import { api, type Placement } from "@/lib/api/endpoints";
import { useApiMutation } from "@/hooks/use-api";
import { Section } from "@/components/app/PageHeader";
import { card } from "@/components/app/Q";
import { t } from "@/i18n";

const linkCls = "text-[13px] font-semibold text-primary underline";

function Ext({ href, label }: { href: string; label: string }) {
  return <a className={linkCls} href={href} target="_blank" rel="noopener noreferrer">{label}</a>;
}

function Row({ campaignId, p }: { campaignId: string; p: Placement }) {
  const invite = useApiMutation(() => api.campaigns.invite(campaignId, p.placementId), {});
  return (
    <div className={card}>
      <p className="font-semibold">{p.channelName}</p>
      <p className="text-[12px] text-subtle">{new Date(p.postedAt).toLocaleString()}{p.isPrivate ? ` · ${t("priv.private")}` : ""}{p.live ? "" : ` · ${t("priv.ended")}`}</p>
      {p.channelLink && <div className="mt-2"><Ext href={p.channelLink} label={p.channelLink.replace("https://", "")} /></div>}
      {p.live && (
        <div className="mt-2 flex flex-wrap gap-4">
          {!p.isPrivate && p.postLink && <Ext href={p.postLink} label={t("priv.seeAd")} />}
          {p.isPrivate && !invite.data && <button className={linkCls} disabled={invite.isPending} onClick={() => invite.mutate(undefined)}>{t("priv.getLink")}</button>}
          {invite.data && <><Ext href={invite.data.inviteLink} label={t("priv.join")} />{invite.data.postLink && <Ext href={invite.data.postLink} label={t("priv.seeAd")} />}</>}
        </div>
      )}
    </div>
  );
}

export function Placements({ campaignId }: { campaignId: string }) {
  const list = useQuery({ queryKey: ["placements", campaignId], queryFn: () => api.campaigns.placements(campaignId) });
  if (!list.data) return null;
  return (
    <Section title={t("priv.where")}>
      <div className="space-y-2">{!list.data.items.length && <p className="text-[13px] text-subtle">{t("priv.notYet")}</p>}{list.data.items.map((p) => <Row key={p.placementId} campaignId={campaignId} p={p} />)}</div>
    </Section>
  );
}
