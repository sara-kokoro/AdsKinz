import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Archive, Info } from "lucide-react";
import { q } from "@/hooks/use-api";
import { PageHeader, btnGhost } from "@/components/app/PageHeader";
import { Empty, Q, card } from "@/components/app/Q";
import { ChannelLogo } from "@/components/app/ChannelLogo";
import { ChannelDetailsSheet } from "@/components/app/ChannelDetailsSheet";
import { seo } from "@/components/public/PublicShell";
import { fmtDate, fmtInt, fmtUsd } from "@/lib/format";
import { t } from "@/i18n";
import type { Channel } from "@/lib/api/types";

export const Route = createFileRoute("/app/profil/archives")({
  head: () => seo("Archives — AdsKinz", "Retrouve tes chaînes supprimées, leur historique et leurs gains."),
  component: Archives,
});

function Archives() {
  const list = useQuery(q.archivedChannels);
  const [open, setOpen] = useState<Channel | null>(null);
  return (
    <div className="mx-auto max-w-2xl animate-fade-in-up">
      <PageHeader title={t("arch.title")} subtitle={t("arch.subtitle")} backTo="/app/profil" />
      <Q q={list} empty={<Empty text={t("arch.empty")} />}>
        {(cs) => (
          <div className="space-y-3">
            {cs.map((c) => (
              <div key={c.id} className={card}>
                <div className="flex items-center gap-3">
                  <ChannelLogo src={c.logoUrl} name={c.title} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold">{c.title}</p>
                    <p className="text-[12px] text-subtle">{t("arch.archivedOn", { date: c.archivedAt ? fmtDate(c.archivedAt) : "—" })}</p>
                  </div>
                  <Archive className="h-4 w-4 shrink-0 text-subtle" />
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-border pt-4 text-[12px]">
                  <div><p className="text-subtle">{t("ui.subscribersLabel")}</p><p className="num mt-1 font-bold">{fmtInt(c.subscribers)}</p></div>
                  <div><p className="text-subtle">{t("cd.lifetimeViews")}</p><p className="num mt-1 font-bold">{fmtInt(c.views)}</p></div>
                  <div><p className="text-subtle">{t("cd.lifetimeEarnings")}</p><p className="num mt-1 font-bold text-success">{fmtUsd(c.earned)}</p></div>
                </div>
                <button className={`${btnGhost} mt-4 w-full`} onClick={() => setOpen(c)}><Info className="h-4 w-4" />{t("arch.details")}</button>
              </div>
            ))}
          </div>
        )}
      </Q>
      {open && <ChannelDetailsSheet c={open} open onOpenChange={(o) => !o && setOpen(null)} />}
    </div>
  );
}
