import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Copy, Info } from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ChannelLogo } from "@/components/app/ChannelLogo";
import { StatusBadge } from "@/components/app/StatusBadge";
import { btnGhost } from "@/components/app/PageHeader";
import { q } from "@/hooks/use-api";
import { fmtDate, fmtInt, fmtUsd } from "@/lib/format";
import { categoryLabel, languageLabel } from "@/lib/constants";
import { t, useT } from "@/i18n";
import { reasonText } from "@/lib/channel-reason";
import type { Channel } from "@/lib/api/types";

const when = (iso: string | null | undefined) => (iso ? fmtDate(iso) : t("cd.never"));
const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

// 08:00, 08:30, 09:00 → « 08:00–09:30 » : on regroupe les demi-heures consécutives.
function slotRanges(minutes: number[]): string {
  const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const sorted = [...new Set(minutes)].sort((a, b) => a - b);
  const out: string[] = [];
  let start: number | undefined;
  let prev: number | undefined;
  for (const m of sorted) {
    if (start === undefined) { start = m; prev = m; continue; }
    if (m - (prev as number) === 30) { prev = m; continue; }
    out.push(`${hhmm(start)}–${hhmm((prev as number) + 30)}`);
    start = m; prev = m;
  }
  if (start !== undefined) out.push(`${hhmm(start)}–${hhmm((prev as number) + 30)}`);
  return out.join(", ");
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6 first:mt-0">
      <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.13em] text-subtle">{title}</h3>
      <dl className="divide-y divide-border rounded-2xl border border-border bg-surface px-4">{children}</dl>
    </section>
  );
}
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3 text-[13px]">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-right font-medium">{children}</dd>
    </div>
  );
}
const Link = ({ href }: { href: string }) => <a href={href} target="_blank" rel="noopener noreferrer" className="break-all text-primary underline">{href}</a>;

export function ChannelDetailsButton({ c }: { c: Channel }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={`${btnGhost} w-full`} onClick={() => setOpen(true)}><Info className="h-4 w-4" />{t("cd.allDetails")}</button>
      <ChannelDetailsSheet c={c} open={open} onOpenChange={setOpen} />
    </>
  );
}

export function ChannelDetailsSheet({ c, open, onOpenChange }: { c: Channel; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { lang } = useT();
  const stats = useQuery({ ...q.channelStats(c.id), enabled: open });
  const st = stats.data;
  const [copied, setCopied] = useState(false);
  const copyId = async () => {
    if (c.telegramChatId == null) return;
    try { await navigator.clipboard.writeText(String(c.telegramChatId)); setCopied(true); toast.success(t("cd.idCopied")); setTimeout(() => setCopied(false), 1500); } catch { /* presse-papiers indisponible */ }
  };
  const dayLabel = (key: string) => {
    const i = DAYS.indexOf(key as (typeof DAYS)[number]);
    if (i < 0) return key;
    // 5 janvier 2026 = lundi
    return new Intl.DateTimeFormat(lang, { weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 0, 5 + i)));
  };
  const slotDays = DAYS.filter((d) => c.preferredSlots?.[d]?.length);
  const trust = c.trustHoursLeft > 0 && c.trustEndsAt ? t("cd.trustLeft", { h: c.trustHoursLeft, date: fmtDate(c.trustEndsAt) }) : t("cd.trustOver");
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[90vh] overflow-y-auto rounded-t-3xl border-border bg-background px-5 pb-10 pt-6 sm:mx-auto sm:max-w-xl">
        <SheetHeader className="mb-5 text-left">
          <div className="flex items-center gap-3">
            <ChannelLogo src={c.logoUrl} name={c.title} className="h-12 w-12" textClass="text-[18px]" />
            <div className="min-w-0"><SheetTitle className="truncate text-[17px]">{c.title}</SheetTitle><SheetDescription className="text-[12px]">{t("cd.title")}</SheetDescription></div>
          </div>
        </SheetHeader>

        <Block title={t("cd.identity")}>
          <Row label={t("cd.telegramId")}>
            {c.telegramChatId != null ? <button onClick={copyId} className="inline-flex items-center gap-2 font-mono">{c.telegramChatId}{copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5 text-subtle" />}</button> : t("cd.unknown")}
          </Row>
          <Row label={t("cd.username")}>{c.telegramUsername ?? t("cd.never")}</Row>
          <Row label={t("cd.publicLink")}>{c.publicLink ? <Link href={c.publicLink} /> : t("cd.never")}</Row>
          {c.privateLink && <Row label={t("cd.privateLink")}><Link href={c.privateLink} /></Row>}
          {c.adminUsername && <Row label={t("cd.adminUsername")}>{c.adminUsername}</Row>}
          <Row label={t("cd.category")}>{categoryLabel(c.category)}{c.categorySource ? <span className="block text-[11px] font-normal text-subtle">{c.categorySource === "manual" ? t("cd.categoryManual") : t("cd.categoryAuto")}</span> : null}</Row>
          <Row label={t("cd.language")}>{languageLabel(c.language)}</Row>
          {c.description && <Row label={t("cd.description")}><span className="whitespace-pre-wrap font-normal">{c.description}</span></Row>}
        </Block>

        <Block title={t("cd.statusSection")}>
          <Row label={t("cd.status")}><StatusBadge status={c.status} /></Row>
          {(c.status === "rejected" || c.rejectionReason) && <Row label={t("cd.rejectionReason")}><span className="font-normal text-danger">{reasonText(c.rejectionReason) || t("cd.noReason")}</span></Row>}
          <Row label={t("cd.botAccess")}><span className={c.botAdminVerified ? "text-success" : "text-warning"}>{c.botAdminVerified ? t("cd.botOk") : t("cd.botMissing")}</span></Row>
          <Row label={t("cd.botChecked")}>{when(c.botAdminCheckedAt)}</Row>
          <Row label={t("cd.trust")}>{trust}</Row>
        </Block>

        <Block title={t("cd.audience")}>
          <Row label={t("cd.subscribers")}>{fmtInt(c.subscribers)}</Row>
          <Row label={t("cd.subsUpdated")}>{when(c.subscribersUpdatedAt)}</Row>
          <Row label={t("cd.adsPerDay")}>{t("cd.adsPerDayValue", { max: c.adsPerDay, eff: c.effectiveAdsPerDay })}</Row>
          <Row label={t("cd.adsToday")}>{c.adsToday}</Row>
          <Row label={t("cd.liveAds")}>{st ? st.livePostsCount : "…"}</Row>
          <Row label={t("cd.lastAd")}>{when(c.lastAdPostedAt)}</Row>
          <Row label={t("cd.slots")}>
            {slotDays.length === 0 ? t("cd.noSlots") : <span className="block space-y-1">{slotDays.map((d) => <span key={d} className="block font-normal"><b className="font-semibold capitalize">{dayLabel(d)}</b> {slotRanges(c.preferredSlots?.[d] ?? [])}</span>)}</span>}
          </Row>
        </Block>

        <Block title={t("cd.performance")}>
          <Row label={t("cd.views24h")}>{st ? fmtInt(st.last24hImpressions) : "…"}</Row>
          <Row label={t("cd.clicks24h")}>{st ? fmtInt(st.last24hClicks) : "…"}</Row>
          <Row label={t("cd.earned24h")}>{st ? fmtUsd(st.last24hEarnings) : "…"}</Row>
          <Row label={t("cd.lifetimeViews")}>{fmtInt(c.views)}</Row>
          <Row label={t("cd.lifetimeClicks")}>{st ? fmtInt(st.lifetimeClicks) : "…"}</Row>
          <Row label={t("cd.lifetimeEarnings")}>{fmtUsd(c.earned)}</Row>
        </Block>

        <Block title={t("cd.history")}>
          <Row label={t("cd.createdOn")}>{when(c.createdAt)}</Row>
          <Row label={t("cd.approvedOn")}>{when(c.approvedAt)}</Row>
          <Row label={t("cd.startedOn")}>{when(c.startedAt)}</Row>
          {c.suspendedAt && <Row label={t("cd.suspendedOn")}>{when(c.suspendedAt)}</Row>}
          {c.archivedAt && <Row label={t("cd.archivedOn")}>{when(c.archivedAt)}</Row>}
        </Block>
      </SheetContent>
    </Sheet>
  );
}
