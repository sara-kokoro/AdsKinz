import { useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Copy, ExternalLink, Info } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { btnGhost, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { SlotsEditor, SlotsSummary, countSlots, type Slots } from "@/components/app/SlotsGrid";
import { useApiMutation } from "@/hooks/use-api";
import { api } from "@/lib/api/endpoints";
import { CATEGORIES, LIMITS, categoryLabel, languageLabel } from "@/lib/constants";
import { fmtDate, fmtInt, fmtRelative } from "@/lib/format";
import { useT } from "@/i18n";
import type { ChannelInfo, ChannelStats } from "@/lib/api/types";

const TEXT = {
  fr: {
    open: "Détails du canal", tabs: { overview: "Aperçu", hours: "Horaires", dates: "Dates" },
    rejection: "Motif du refus", rejectionHint: "Corrige ce point puis ajoute de nouveau ta chaîne.",
    activity: "Activité", clicks: "Clics du jour (UTC)", live: "Pubs en ligne", adsToday: "Pubs aujourd’hui", lastAd: "Dernière pub publiée",
    trust: "Période de confiance", trustLeft: (h: number) => `${h} h restantes`, trustDone: "Terminée", trustNone: "Pas encore démarrée",
    trustEnd: "Fin le", identity: "Identité", chatId: "ID Telegram", username: "Nom d’utilisateur", publicLink: "Lien public",
    privateLink: "Lien privé (secours)", admin: "Admin du canal", language: "Langue", category: "Catégorie", source: "Source de la catégorie",
    manual: "Choisie à la main", keywords: "Détectée par mots-clés", ai: "Détectée par l’IA", auto: "Détectée automatiquement", unknown: "Non classée",
    description: "Description", subs: "Abonnés mis à jour", bot: "Dernier contrôle du bot", botOk: "Bot administrateur", botKo: "Bot non administrateur",
    publisher: "Éditeur", maxAds: "Pubs max / jour", copy: "Copié", never: "Jamais", save: "Enregistrer les horaires", saved: "Horaires enregistrés",
    catSaved: "Catégorie enregistrée", changeCat: "Changer la catégorie", editHours: "Choisis les créneaux où les pubs peuvent partir.",
    created: "Création", approved: "Approbation", started: "Démarrage de la diffusion", suspended: "Suspension", archived: "Archivage",
    notYet: "Pas encore", loading: "Chargement…", error: "Impossible de charger les détails.",
  },
  en: {
    open: "Channel details", tabs: { overview: "Overview", hours: "Hours", dates: "Dates" },
    rejection: "Rejection reason", rejectionHint: "Fix this, then submit your channel again.",
    activity: "Activity", clicks: "Clicks today (UTC)", live: "Live ads", adsToday: "Ads today", lastAd: "Last ad posted",
    trust: "Trust period", trustLeft: (h: number) => `${h} h left`, trustDone: "Finished", trustNone: "Not started yet",
    trustEnd: "Ends on", identity: "Identity", chatId: "Telegram ID", username: "Username", publicLink: "Public link",
    privateLink: "Private link (fallback)", admin: "Channel admin", language: "Language", category: "Category", source: "Category source",
    manual: "Chosen by hand", keywords: "Detected from keywords", ai: "Detected by AI", auto: "Detected automatically", unknown: "Not classified",
    description: "Description", subs: "Subscribers updated", bot: "Last bot check", botOk: "Bot is admin", botKo: "Bot is not admin",
    publisher: "Publisher", maxAds: "Max ads / day", copy: "Copied", never: "Never", save: "Save hours", saved: "Hours saved",
    catSaved: "Category saved", changeCat: "Change category", editHours: "Pick the slots when ads may go out.",
    created: "Created", approved: "Approved", started: "Delivery started", suspended: "Suspended", archived: "Archived",
    notYet: "Not yet", loading: "Loading…", error: "Could not load the details.",
  },
};
type Tab = "overview" | "hours" | "dates";

const handle = (v?: string | null) => (v ? v.replace(/^@+/, "") : "");
const tgUrl = (v?: string | null) => (v && /^https?:\/\//.test(v) ? v : "");

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section><h3 className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-subtle">{title}</h3>{children}</section>;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 text-[13px]">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-all text-right">{children || children === 0 ? children : <span className="text-subtle">—</span>}</dd>
    </div>
  );
}

function CopyValue({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" aria-label={label} onClick={() => navigator.clipboard.writeText(value).then(() => { setDone(true); toast.success(label); setTimeout(() => setDone(false), 1500); })} className="inline-flex items-center gap-1.5 text-right">
      <span className="num break-all">{value}</span>{done ? <Check className="h-3.5 w-3.5 shrink-0 text-success" /> : <Copy className="h-3.5 w-3.5 shrink-0 text-subtle" />}
    </button>
  );
}

function ExtLink({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary underline">{children}<ExternalLink className="h-3 w-3 shrink-0" /></a>;
}

function Metric({ label, value, tone }: { label: string; value: ReactNode; tone?: "danger" | "ok" }) {
  return (
    <div className="rounded-2xl border border-border bg-background/60 p-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-subtle">{label}</p>
      <p className={`num mt-1 text-[17px] font-bold ${tone === "danger" ? "text-danger" : tone === "ok" ? "text-success" : ""}`}>{value}</p>
    </div>
  );
}

/** Heures restantes : valeur du backend si fournie, sinon calculée depuis la date de démarrage. */
function trustState(info: ChannelInfo, stats?: ChannelStats) {
  const endIso = info.trustEndsAt ?? (info.startedAt ? new Date(new Date(info.startedAt).getTime() + LIMITS.trustHours * 3_600_000).toISOString() : null);
  if (!endIso) return { kind: "none" as const, endIso: null, hours: 0, pct: 0 };
  const msLeft = new Date(endIso).getTime() - Date.now();
  const hours = stats?.trustHoursLeft ?? info.trustHoursLeft ?? Math.max(0, Math.floor(msLeft / 3_600_000));
  if (msLeft <= 0) return { kind: "done" as const, endIso, hours: 0, pct: 100 };
  return { kind: "running" as const, endIso, hours, pct: Math.min(100, Math.max(0, 100 - (msLeft / (LIMITS.trustHours * 3_600_000)) * 100)) };
}

type Props = { info: ChannelInfo; stats?: ChannelStats; channelId?: string; editable?: boolean; extra?: { publisherEmail?: string | null; botAdminVerified?: boolean; language?: string | null } };

function Overview({ info, stats, channelId, editable, extra }: Props) {
  const { lang } = useT();
  const x = TEXT[lang];
  const date = (v?: string | null) => (v ? fmtDate(v) : null);
  const trust = trustState(info, stats);
  const src = info.categorySource ? ({ manual: x.manual, keywords: x.keywords, ai: x.ai } as Record<string, string>)[info.categorySource] ?? x.auto : x.unknown;
  const pubLink = tgUrl(info.publicLink);
  const privLink = tgUrl(info.privateLink);
  const botOk = stats?.botAdminVerified ?? info.botAdminVerified ?? extra?.botAdminVerified;
  const setCat = useApiMutation((c: string) => api.channels.update(channelId!, { category: c }), { invalidate: [["channels"], ["channel", channelId ?? ""]], success: x.catSaved });
  const maxAds = stats?.effectiveMaxAdsPerDay ?? info.effectiveMaxAdsPerDay ?? info.maxAdsPerDay;
  const adsToday = stats?.adsToday ?? info.adsToday;

  return (
    <div className="space-y-6">
      {info.rejectionReason && (
        <div className="rounded-2xl border border-danger/30 bg-danger/10 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-danger">{x.rejection}</p>
          <p className="mt-1.5 whitespace-pre-wrap break-words text-[14px]">{info.rejectionReason}</p>
          {editable && <p className="mt-2 text-[12px] text-muted-foreground">{x.rejectionHint}</p>}
        </div>
      )}

      <Section title={x.activity}>
        <div className="grid grid-cols-2 gap-2.5">
          {stats && <Metric label={x.clicks} value={fmtInt(stats.last24hClicks)} />}
          {stats && <Metric label={x.live} value={fmtInt(stats.livePostsCount)} />}
          {adsToday !== undefined && maxAds !== undefined && <Metric label={x.adsToday} value={`${adsToday} / ${maxAds}`} />}
          {extra && info.maxAdsPerDay !== undefined && <Metric label={x.maxAds} value={info.maxAdsPerDay} />}
          <Metric label={x.lastAd} value={info.lastAdPostedAt ? fmtRelative(info.lastAdPostedAt) : x.never} />
          {botOk !== undefined && <Metric label={x.bot} value={botOk ? x.botOk : x.botKo} tone={botOk ? "ok" : "danger"} />}
        </div>
      </Section>

      <Section title={x.trust}>
        <div className="rounded-2xl border border-border bg-background/60 p-4">
          {trust.kind === "none" && <p className="text-[13px] text-muted-foreground">{x.trustNone}</p>}
          {trust.kind === "done" && <p className="text-[13px] font-semibold text-success">{x.trustDone}</p>}
          {trust.kind === "running" && <>
            <div className="flex items-baseline justify-between"><p className="num text-[20px] font-bold text-magenta">{x.trustLeft(trust.hours)}</p><p className="text-[12px] text-subtle">{x.trustEnd} {fmtDate(trust.endIso)}</p></div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-hover"><div className="h-full rounded-full gradient-brand" style={{ width: `${trust.pct}%` }} /></div>
          </>}
        </div>
      </Section>

      <Section title={x.identity}>
        <dl className="space-y-2.5">
          {extra?.publisherEmail !== undefined && <Row label={x.publisher}>{extra.publisherEmail}</Row>}
          <Row label={x.chatId}>{info.telegramChatId && <CopyValue value={info.telegramChatId} label={x.copy} />}</Row>
          <Row label={x.username}>{info.telegramUsername && <ExtLink href={`https://t.me/${handle(info.telegramUsername)}`}>@{handle(info.telegramUsername)}</ExtLink>}</Row>
          <Row label={x.publicLink}>{pubLink && <ExtLink href={pubLink}>{pubLink.replace(/^https?:\/\//, "")}</ExtLink>}</Row>
          <Row label={x.privateLink}>{privLink && <ExtLink href={privLink}>{privLink.replace(/^https?:\/\//, "")}</ExtLink>}</Row>
          <Row label={x.admin}>{info.adminUsername && <ExtLink href={`https://t.me/${handle(info.adminUsername)}`}>@{handle(info.adminUsername)}</ExtLink>}</Row>
          <Row label={x.language}>{(info.declaredLanguage ?? info.language ?? extra?.language) ? languageLabel((info.declaredLanguage ?? info.language ?? extra?.language) as string) : null}</Row>
          <Row label={x.category}>{info.category ? categoryLabel(info.category) : x.unknown}</Row>
          <Row label={x.source}>{src}</Row>
        </dl>
        {editable && channelId && (
          <label className="mt-3 block text-[12px] font-semibold text-muted-foreground">{x.changeCat}
            <select className={`${inputCls} mt-1.5`} value={info.category ?? ""} disabled={setCat.isPending} onChange={(e) => e.target.value && setCat.mutate(e.target.value)}>
              {!info.category && <option value="">—</option>}
              {CATEGORIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
            </select>
          </label>
        )}
      </Section>

      <Section title={x.description}>
        <p className="whitespace-pre-wrap break-words text-[13px] text-muted-foreground">{info.description || "—"}</p>
      </Section>

      <Section title={x.subs}><p className="text-[13px]">{date(info.subscribersUpdatedAt) ?? "—"}</p></Section>
    </div>
  );
}

function Hours({ info, channelId, editable }: { info: ChannelInfo; channelId?: string; editable?: boolean }) {
  const { lang } = useT();
  const x = TEXT[lang];
  const saved: Slots = info.preferredSlots ?? {};
  const [draft, setDraft] = useState<Slots>(saved);
  useEffect(() => setDraft(saved), [JSON.stringify(saved)]); // eslint-disable-line react-hooks/exhaustive-deps
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const save = useApiMutation(() => api.channels.update(channelId!, { preferredSlots: draft }), { invalidate: [["channels"], ["channel", channelId ?? ""]], success: x.saved });
  if (!editable || !channelId) return <SlotsSummary value={saved} />;
  return (
    <div className="space-y-4">
      <p className="text-[13px] text-muted-foreground">{x.editHours}</p>
      <SlotsEditor value={draft} onChange={setDraft} disabled={save.isPending} />
      <button type="button" disabled={!dirty || save.isPending} onClick={() => save.mutate(undefined)} className={`${btnPrimary} w-full`}>{x.save}{countSlots(draft) > 0 ? ` (${countSlots(draft)})` : ""}</button>
    </div>
  );
}

function Dates({ info }: { info: ChannelInfo }) {
  const { lang } = useT();
  const x = TEXT[lang];
  const items: [string, string | null | undefined][] = [
    [x.created, info.createdAt], [x.approved, info.approvedAt], [x.started, info.startedAt], [x.lastAd, info.lastAdPostedAt],
    [x.subs, info.subscribersUpdatedAt], [x.bot, info.botAdminLastCheckedAt], [x.suspended, info.suspendedAt], [x.archived, info.archivedAt],
  ];
  return (
    <ol className="space-y-0">
      {items.map(([label, iso], i) => (
        <li key={label} className="flex gap-3">
          <div className="flex flex-col items-center"><span className={`mt-1.5 h-2.5 w-2.5 rounded-full ${iso ? "bg-primary" : "border border-border bg-background"}`} />{i < items.length - 1 && <span className="w-px flex-1 bg-border" />}</div>
          <div className="pb-4"><p className="text-[13px] font-semibold">{label}</p><p className={`num text-[12px] ${iso ? "text-muted-foreground" : "text-subtle"}`}>{iso ? `${fmtDate(iso)} · ${fmtRelative(iso)}` : x.notYet}</p></div>
        </li>
      ))}
    </ol>
  );
}

function Body(props: Props) {
  const { lang } = useT();
  const x = TEXT[lang];
  const [tab, setTab] = useState<Tab>("overview");
  const n = countSlots(props.info.preferredSlots);
  return (
    <div>
      <div className="mb-5 flex gap-1.5">
        {(["overview", "hours", "dates"] as Tab[]).map((id) => (
          <button key={id} type="button" onClick={() => setTab(id)} className={`pressable inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold ${tab === id ? "gradient-brand text-primary-foreground" : "border border-border bg-surface text-muted-foreground"}`}>
            {x.tabs[id]}{id === "hours" && n > 0 && <span className={`num rounded-full px-1.5 text-[10px] ${tab === id ? "bg-white/25" : "bg-primary/15 text-primary"}`}>{n}</span>}
          </button>
        ))}
      </div>
      {tab === "overview" && <Overview {...props} />}
      {tab === "hours" && <Hours info={props.info} channelId={props.channelId} editable={props.editable} />}
      {tab === "dates" && <Dates info={props.info} />}
    </div>
  );
}

function Shell({ open, setOpen, children }: { open?: boolean; setOpen?: (v: boolean) => void; children: ReactNode }) {
  const { lang } = useT();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" className={`${btnGhost} w-full`}><Info className="h-4 w-4" />{TEXT[lang].open}</button>
      </DialogTrigger>
      <DialogContent className="max-h-[88dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>{TEXT[lang].open}</DialogTitle></DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

/** Éditeur : fenêtre détaillée avec horaires modifiables et catégorie modifiable. */
export function ChannelDetails({ info, stats, channelId }: { info: ChannelInfo; stats?: ChannelStats; channelId: string }) {
  return <Shell><Body info={info} stats={stats} channelId={channelId} editable /></Shell>;
}

/** Console admin : lecture seule, chargée à l’ouverture. */
export function AdminChannelDetails({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const { lang } = useT();
  const x = TEXT[lang];
  const q = useQuery({ queryKey: ["admin", "channel", id], queryFn: () => api.admin.channel(id), enabled: open });
  return (
    <Shell open={open} setOpen={setOpen}>
      {q.data
        ? <Body info={q.data} extra={{ publisherEmail: q.data.publisherEmail, botAdminVerified: q.data.botAdminVerified, language: q.data.declaredLanguage }} />
        : <p className="text-[13px] text-muted-foreground">{q.isError ? x.error : x.loading}</p>}
    </Shell>
  );
}
