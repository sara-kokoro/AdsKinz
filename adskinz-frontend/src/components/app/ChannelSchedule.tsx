import { useEffect, useMemo, useState } from "react";
import { CalendarClock, Plus, X } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { btnGhost, btnPrimary, Section } from "@/components/app/PageHeader";
import { card } from "@/components/app/Q";
import { api } from "@/lib/api/endpoints";
import { useApiMutation } from "@/hooks/use-api";
import { t, useT } from "@/i18n";
import type { Channel } from "@/lib/api/types";

// ---------------------------------------------------------------------------
// Le backend stocke le planning en UTC : { jour: [minute du jour, par pas de 30] }.
// L'éditeur le montre et le modifie dans le fuseau horaire choisi (par défaut celui de l'appareil).
// ---------------------------------------------------------------------------
const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
type Day = (typeof DAYS)[number];
type Local = Record<Day, Set<number>>;
const WEEK = 7 * 1440;
const emptyLocal = (): Local => ({ mon: new Set(), tue: new Set(), wed: new Set(), thu: new Set(), fri: new Set(), sat: new Set(), sun: new Set() });

// Tous ces fuseaux ont un décalage multiple de 30 min (la grille du backend).
const ZONES = ["UTC", "Africa/Abidjan", "Africa/Lome", "Africa/Dakar", "Africa/Douala", "Africa/Lagos", "Africa/Kinshasa", "Africa/Casablanca", "Africa/Cairo", "Africa/Nairobi", "Africa/Johannesburg", "Europe/London", "Europe/Paris", "Europe/Brussels", "America/Montreal", "America/New_York", "Asia/Dubai"];
const TZ_KEY = "adskinz.tz";

function offsetMinutes(tz: string): number {
  const at = new Date(Math.floor(Date.now() / 1000) * 1000);
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(at);
  const g = (k: string) => Number(parts.find((p) => p.type === k)?.value);
  const asUtc = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second"));
  return Math.round((asUtc - at.getTime()) / 1800000) * 30; // multiple de 30 min
}
function defaultZone(): string {
  try {
    const saved = window.localStorage.getItem(TZ_KEY);
    if (saved && ZONES.includes(saved)) return saved;
    const dev = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (dev && ZONES.includes(dev)) return dev;
  } catch { /* stockage indisponible */ }
  return "UTC";
}

const fmtOffset = (o: number) => `UTC${o >= 0 ? "+" : "−"}${String(Math.floor(Math.abs(o) / 60)).padStart(2, "0")}:${String(Math.abs(o) % 60).padStart(2, "0")}`;
const hhmm = (m: number) => `${String(Math.floor(m / 60) % 25).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const mod = (n: number, m: number) => ((n % m) + m) % m;

export function utcToLocal(slots: Record<string, number[]> | null, off: number): Local {
  const out = emptyLocal();
  DAYS.forEach((d, i) => {
    for (const m of slots?.[d] ?? []) {
      const total = mod(i * 1440 + m + off, WEEK);
      out[DAYS[Math.floor(total / 1440)] as Day].add(total % 1440);
    }
  });
  return out;
}
function localToUtc(local: Local, off: number): Record<string, number[]> | null {
  const out: Record<string, Set<number>> = {};
  DAYS.forEach((d, i) => {
    local[d].forEach((m) => {
      const total = mod(i * 1440 + m - off, WEEK);
      (out[DAYS[Math.floor(total / 1440)] as Day] ??= new Set()).add(total % 1440);
    });
  });
  const res: Record<string, number[]> = {};
  for (const [d, set] of Object.entries(out)) if (set.size) res[d] = [...set].sort((a, b) => a - b);
  return Object.keys(res).length ? res : null;
}
const toRanges = (set: Set<number>): [number, number][] => {
  const s = [...set].sort((a, b) => a - b);
  const out: [number, number][] = [];
  for (const m of s) {
    const last = out[out.length - 1];
    if (last && last[1] === m) last[1] = m + 30; else out.push([m, m + 30]);
  }
  return out;
};
const rangeLabel = ([a, b]: [number, number]) => `${hhmm(a)}–${hhmm(b)}`;
const totalHours = (l: Local) => DAYS.reduce((n, d) => n + l[d].size, 0) / 2;
const addRange = (set: Set<number>, a: number, b: number) => { for (let m = a; m < b; m += 30) set.add(m); };

const PRESETS: { key: string; ranges: [number, number][] }[] = [
  { key: "sch.morning", ranges: [[480, 720]] },
  { key: "sch.noon", ranges: [[720, 900]] },
  { key: "sch.evening", ranges: [[1020, 1320]] },
  { key: "sch.peak", ranges: [[480, 600], [720, 900], [1020, 1320]] },
];

function useDayName() {
  const { lang } = useT();
  return (d: Day) => new Intl.DateTimeFormat(lang, { weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 0, 5 + DAYS.indexOf(d))));
}

/** Carte récapitulative + bouton d'édition, à placer sur la page d'une chaîne. */
export function ChannelScheduleCard({ c }: { c: Channel }) {
  const [open, setOpen] = useState(false);
  const [tz, setTz] = useState("UTC");
  useEffect(() => setTz(defaultZone()), []);
  const dayName = useDayName();
  const local = useMemo(() => utcToLocal(c.preferredSlots, offsetMinutes(tz)), [c.preferredSlots, tz]);
  // Regroupe les jours qui ont exactement les mêmes créneaux.
  const groups = useMemo(() => {
    const map = new Map<string, Day[]>();
    for (const d of DAYS) {
      if (!local[d].size) continue;
      const key = toRanges(local[d]).map(rangeLabel).join(", ");
      map.set(key, [...(map.get(key) ?? []), d]);
    }
    return [...map.entries()];
  }, [local]);
  return (
    <Section title={t("sch.title")}>
      <div className={card}>
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><CalendarClock className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1 text-[13px]">
            {groups.length === 0 ? <p className="font-medium">{t("sch.summaryAll")}</p> : <div className="space-y-1.5">{groups.map(([ranges, days]) => <p key={ranges}><b className="capitalize">{days.length === 7 ? t("sch.everyDay") : days.map(dayName).join(", ")}</b> · <span className="num text-muted-foreground">{ranges}</span></p>)}</div>}
            <p className="mt-2 text-[11px] text-subtle">{t("sch.utcNote")}</p>
          </div>
        </div>
        <button className={`${btnGhost} mt-4 w-full`} onClick={() => setOpen(true)}>{t("sch.edit")}</button>
      </div>
      <ScheduleEditor c={c} open={open} onOpenChange={setOpen} initialTz={tz} onTzChange={setTz} />
    </Section>
  );
}

function ScheduleEditor({ c, open, onOpenChange, initialTz, onTzChange }: { c: Channel; open: boolean; onOpenChange: (o: boolean) => void; initialTz: string; onTzChange: (z: string) => void }) {
  const dayName = useDayName();
  const [tz, setTz] = useState(initialTz);
  const [limited, setLimited] = useState(false);
  const [local, setLocal] = useState<Local>(emptyLocal());
  const [adding, setAdding] = useState<Day | null>(null);
  const [from, setFrom] = useState(480);
  const [to, setTo] = useState(720);
  const off = offsetMinutes(tz);

  // À chaque ouverture : repart de ce qui est enregistré.
  useEffect(() => {
    if (!open) return;
    setTz(initialTz);
    const l = utcToLocal(c.preferredSlots, offsetMinutes(initialTz));
    setLocal(l);
    setLimited(totalHours(l) > 0);
    setAdding(null);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeTz = (z: string) => {
    // On garde les mêmes créneaux réels (UTC) : seul l'affichage change.
    const utc = localToUtc(local, off);
    setTz(z);
    setLocal(utcToLocal(utc, offsetMinutes(z)));
    try { window.localStorage.setItem(TZ_KEY, z); } catch { /* ignoré */ }
    onTzChange(z);
  };
  const update = (fn: (l: Local) => void) => setLocal((prev) => { const next = emptyLocal(); DAYS.forEach((d) => (next[d] = new Set(prev[d]))); fn(next); return next; });
  const hours = totalHours(local);
  const save = useApiMutation(() => api.channels.update(c.id, { preferredSlots: limited ? localToUtc(local, off) : null }), { invalidate: [["channel", c.id], ["channels"]], success: t("sch.saved"), onSuccess: () => onOpenChange(false) });
  const starts = Array.from({ length: 48 }, (_, i) => i * 30);
  const ends = Array.from({ length: 48 }, (_, i) => (i + 1) * 30);
  const invalid = to <= from;
  const canSave = !save.isPending && (!limited || hours > 0);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[92vh] overflow-y-auto rounded-t-3xl border-border bg-background px-5 pb-8 pt-6 sm:mx-auto sm:max-w-xl">
        <SheetHeader className="mb-4 text-left"><SheetTitle>{t("sch.title")}</SheetTitle><SheetDescription>{t("sch.intro")}</SheetDescription></SheetHeader>

        <div className="mb-4 grid grid-cols-2 gap-2">
          <button className={!limited ? btnPrimary : btnGhost} onClick={() => setLimited(false)}>{t("sch.allDay")}</button>
          <button className={limited ? btnPrimary : btnGhost} onClick={() => setLimited(true)}>{t("sch.custom")}</button>
        </div>

        {!limited ? <p className="rounded-2xl bg-primary/10 p-4 text-[13px] text-muted-foreground">{t("sch.allDayHint")}</p> : (
          <>
            <label className="mb-4 block text-[12px] font-semibold text-muted-foreground">{t("sch.timezone")}
              <select className="mt-1.5 min-h-11 w-full rounded-xl border border-border bg-surface px-3 text-[14px] text-foreground" value={tz} onChange={(e) => changeTz(e.target.value)}>
                {[...new Set([tz, ...ZONES])].map((z) => <option key={z} value={z}>{z.replace("_", " ")} ({fmtOffset(offsetMinutes(z))})</option>)}
              </select>
            </label>

            <p className="mb-2 text-[12px] font-semibold text-muted-foreground">{t("sch.presets")}</p>
            <div className="no-scrollbar -mx-1 mb-5 flex gap-2 overflow-x-auto px-1">
              {PRESETS.map((p) => <button key={p.key} className="pressable shrink-0 rounded-full border border-border bg-surface px-3.5 py-2 text-[12px] font-semibold" onClick={() => update((l) => DAYS.forEach((d) => p.ranges.forEach(([a, b]) => addRange(l[d], a, b))))}>{t(p.key)}</button>)}
              <button className="pressable shrink-0 rounded-full border border-danger/30 px-3.5 py-2 text-[12px] font-semibold text-danger" onClick={() => update((l) => DAYS.forEach((d) => l[d].clear()))}>{t("sch.clear")}</button>
            </div>

            <div className="space-y-2.5">
              {DAYS.map((d) => (
                <div key={d} className="rounded-2xl border border-border bg-surface p-3.5">
                  <div className="flex items-center gap-3">
                    <span className="w-9 text-[12px] font-bold uppercase text-muted-foreground">{dayName(d)}</span>
                    <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
                      {local[d].size === 0 ? <span className="text-[12px] text-subtle">{t("sch.noWindow")}</span> : toRanges(local[d]).map(([a, b]) => (
                        <span key={a} className="num inline-flex items-center gap-1 rounded-lg bg-background px-2.5 py-1.5 text-[12px] font-semibold">{rangeLabel([a, b])}<button aria-label="×" onClick={() => update((l) => { for (let m = a; m < b; m += 30) l[d].delete(m); })}><X className="h-3.5 w-3.5 text-subtle" /></button></span>
                      ))}
                    </div>
                    <button aria-label={t("sch.add")} className="pressable flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border" onClick={() => setAdding(adding === d ? null : d)}><Plus className="h-4 w-4" /></button>
                  </div>
                  {adding === d && (
                    <div className="mt-3 space-y-2 border-t border-border pt-3">
                      <div className="grid grid-cols-2 gap-2">
                        <label className="text-[11px] font-semibold text-muted-foreground">{t("sch.from")}<select className="mt-1 min-h-10 w-full rounded-xl border border-border bg-background px-2 text-[13px] text-foreground" value={from} onChange={(e) => setFrom(Number(e.target.value))}>{starts.map((m) => <option key={m} value={m}>{hhmm(m)}</option>)}</select></label>
                        <label className="text-[11px] font-semibold text-muted-foreground">{t("sch.to")}<select className="mt-1 min-h-10 w-full rounded-xl border border-border bg-background px-2 text-[13px] text-foreground" value={to} onChange={(e) => setTo(Number(e.target.value))}>{ends.map((m) => <option key={m} value={m}>{hhmm(m)}</option>)}</select></label>
                      </div>
                      {invalid && <p className="text-[12px] text-danger">{t("sch.invalidRange")}</p>}
                      <div className="flex gap-2">
                        <button disabled={invalid} className={`${btnPrimary} flex-1`} onClick={() => { update((l) => addRange(l[d], from, to)); setAdding(null); }}>{t("sch.add")}</button>
                        <button disabled={invalid} className={btnGhost} onClick={() => { update((l) => DAYS.forEach((x) => addRange(l[x], from, to))); setAdding(null); }}>{t("sch.copyAll")}</button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <p className="mt-3 text-center text-[12px] text-subtle">{t("sch.weekly", { h: hours })}</p>
            {hours === 0 && <p className="mt-1 text-center text-[12px] text-warning">{t("sch.needOne")}</p>}
          </>
        )}

        <button disabled={!canSave} onClick={() => save.mutate(undefined)} className={`${btnPrimary} mt-6 w-full`}>{t("sch.save")}</button>
      </SheetContent>
    </Sheet>
  );
}
