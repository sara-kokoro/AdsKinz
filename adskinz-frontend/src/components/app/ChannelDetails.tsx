import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Info } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { btnGhost } from "@/components/app/PageHeader";
import { api } from "@/lib/api/endpoints";
import { fmtDate, fmtInt } from "@/lib/format";
import { useT } from "@/i18n";
import type { ChannelInfo, ChannelStats } from "@/lib/api/types";

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const TEXT = {
  fr: {
    open: "Détails du canal", identity: "Identité", description: "Description", chatId: "ID Telegram", username: "Nom d’utilisateur",
    publicLink: "Lien public", privateLink: "Lien privé", admin: "Admin du canal", source: "Source de la catégorie",
    manual: "Choisie à la main", auto: "Détectée automatiquement", schedule: "Horaires de diffusion (UTC)", any: "Toute heure",
    activity: "Activité", clicks: "Clics (24 h)", live: "Pubs en ligne", trust: "Heures de confiance restantes", history: "Dates",
    subs: "Abonnés mis à jour", bot: "Dernier contrôle du bot", created: "Création", approved: "Approbation", started: "Démarrage",
    suspended: "Suspension", archived: "Archivage", lastAd: "Dernière pub", rejection: "Motif du refus",
  },
  en: {
    open: "Channel details", identity: "Identity", description: "Description", chatId: "Telegram ID", username: "Username",
    publicLink: "Public link", privateLink: "Private link", admin: "Channel admin", source: "Category source",
    manual: "Chosen manually", auto: "Detected automatically", schedule: "Posting times (UTC)", any: "Any time",
    activity: "Activity", clicks: "Clicks (24h)", live: "Live ads", trust: "Trust hours left", history: "Dates",
    subs: "Subscribers updated", bot: "Last bot check", created: "Created", approved: "Approved", started: "Started",
    suspended: "Suspended", archived: "Archived", lastAd: "Last ad", rejection: "Rejection reason",
  },
};
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

function Rows({ title, rows }: { title: string; rows: [string, string | number | null | undefined][] }) {
  return (
    <section>
      <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-subtle">{title}</h3>
      <dl className="space-y-2">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-start justify-between gap-4 text-[13px]">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 break-all text-right">{value === 0 || value ? value : "—"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Body({ info, stats }: { info: ChannelInfo; stats?: ChannelStats }) {
  const { lang } = useT();
  const x = TEXT[lang];
  const date = (v?: string | null) => (v ? fmtDate(v) : null);
  const source = info.categorySource ? (info.categorySource === "manual" ? x.manual : x.auto) : null;
  const slots = info.preferredSlots ?? {};
  return (
    <div className="space-y-6">
      {info.rejectionReason && <Rows title={x.rejection} rows={[[x.rejection, info.rejectionReason]]} />}
      <Rows title={x.identity} rows={[[x.chatId, info.telegramChatId], [x.username, info.telegramUsername && `@${info.telegramUsername}`], [x.publicLink, info.publicLink], [x.privateLink, info.privateLink], [x.admin, info.adminUsername], [x.source, source]]} />
      <Rows title={x.description} rows={[[x.description, info.description]]} />
      <Rows title={x.schedule} rows={DAYS.map((d, i) => {
        const day = new Intl.DateTimeFormat(lang, { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1 + i)));
        return [day, slots[d]?.length ? slots[d].map(hhmm).join(", ") : x.any];
      })} />
      {stats && <Rows title={x.activity} rows={[[x.clicks, fmtInt(stats.last24hClicks)], [x.live, stats.livePostsCount], [x.trust, stats.trustHoursLeft]]} />}
      <Rows title={x.history} rows={[[x.subs, date(info.subscribersUpdatedAt)], [x.bot, date(info.botAdminLastCheckedAt)], [x.created, date(info.createdAt)], [x.approved, date(info.approvedAt)], [x.started, date(info.startedAt)], [x.lastAd, date(info.lastAdPostedAt)], [x.suspended, date(info.suspendedAt)], [x.archived, date(info.archivedAt)]]} />
    </div>
  );
}

function Shell({ open, setOpen, children }: { open?: boolean; setOpen?: (v: boolean) => void; children: React.ReactNode }) {
  const { lang } = useT();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" className={`${btnGhost} w-full`}><Info className="h-4 w-4" />{TEXT[lang].open}</button>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>{TEXT[lang].open}</DialogTitle></DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function ChannelDetails({ info, stats }: { info: ChannelInfo; stats?: ChannelStats }) {
  return <Shell><Body info={info} stats={stats} /></Shell>;
}

export function AdminChannelDetails({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const { t } = useT();
  const q = useQuery({ queryKey: ["admin", "channel", id], queryFn: () => api.admin.channel(id), enabled: open });
  return (
    <Shell open={open} setOpen={setOpen}>
      {q.data ? <Body info={q.data} /> : <p className="text-[13px] text-muted-foreground">{t(q.isError ? "common.loadError" : "common.loading")}</p>}
    </Shell>
  );
}
