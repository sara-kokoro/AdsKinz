import { useMemo, useState } from "react";
import { useT } from "@/i18n";

/**
 * Horaires de diffusion préférés.
 * Format backend : { mon: [480, 510, ...], ... } = minutes depuis minuit UTC, pas de 30 min.
 * Un jour absent ou vide = aucune restriction ce jour-là.
 */
export type Slots = Record<string, number[]>;

export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export const HALF_HOURS = Array.from({ length: 48 }, (_, i) => i * 30);

export const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

const TEXT = {
  fr: {
    any: "Toute heure", utc: "Heures en UTC", now: "Maintenant", clearDay: "Vider ce jour", allDay: "Toute la journée",
    copy: "Copier sur tous les jours", reset: "Tout effacer", hint: "Aucun créneau choisi sur un jour = les pubs peuvent partir à toute heure ce jour-là.",
    selected: (n: number) => `${n} créneau${n > 1 ? "x" : ""} de 30 min`, none: "Aucune restriction",
  },
  en: {
    any: "Any time", utc: "Times in UTC", now: "Now", clearDay: "Clear this day", allDay: "All day",
    copy: "Copy to every day", reset: "Clear all", hint: "No slot selected on a day = ads may go out at any time that day.",
    selected: (n: number) => `${n} slot${n > 1 ? "s" : ""} of 30 min`, none: "No restriction",
  },
};

export function dayLabel(key: string, lang: string, style: "long" | "short" = "long") {
  const i = WEEKDAYS.indexOf(key as (typeof WEEKDAYS)[number]);
  return new Intl.DateTimeFormat(lang, { weekday: style, timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1 + Math.max(0, i))));
}

/** [480, 510, 540, 1080] -> "08:00–09:30, 18:00–18:30" */
export function toRanges(slots: number[] | undefined): string[] {
  const s = [...new Set(slots ?? [])].sort((a, b) => a - b);
  const out: string[] = [];
  let start = -1;
  let prev = -1;
  const flush = () => { if (start >= 0) out.push(`${hhmm(start)}–${hhmm(prev + 30)}`); };
  for (const m of s) {
    if (start >= 0 && m === prev + 30) { prev = m; continue; }
    flush();
    start = m;
    prev = m;
  }
  flush();
  return out;
}

export const countSlots = (v: Slots | null | undefined) => Object.values(v ?? {}).reduce((n, d) => n + d.length, 0);

/** Résumé lisible, une ligne par jour. */
export function SlotsSummary({ value }: { value: Slots | null | undefined }) {
  const { lang } = useT();
  const x = TEXT[lang];
  const v = value ?? {};
  const restricted = WEEKDAYS.filter((d) => v[d]?.length).length;
  return (
    <div>
      <p className="mb-3 text-[12px] text-subtle">{restricted === 0 ? x.none : x.utc}</p>
      <dl className="space-y-2.5">
        {WEEKDAYS.map((d) => {
          const ranges = toRanges(v[d]);
          return (
            <div key={d} className="flex items-start justify-between gap-4 text-[13px]">
              <dt className="capitalize text-muted-foreground">{dayLabel(d, lang)}</dt>
              <dd className="min-w-0 text-right">
                {ranges.length === 0
                  ? <span className="text-subtle">{x.any}</span>
                  : <span className="num flex flex-wrap justify-end gap-1.5">{ranges.map((r) => <span key={r} className="rounded-lg bg-primary/10 px-2 py-0.5 text-[12px] font-semibold text-primary">{r}</span>)}</span>}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

/** Éditeur : un jour à la fois, 48 pastilles de 30 minutes. */
export function SlotsEditor({ value, onChange, disabled }: { value: Slots; onChange: (v: Slots) => void; disabled?: boolean }) {
  const { lang } = useT();
  const x = TEXT[lang];
  const [day, setDay] = useState<string>(() => WEEKDAYS.find((d) => value[d]?.length) ?? "mon");
  const current = useMemo(() => new Set(value[day] ?? []), [value, day]);
  const nowUtc = new Date();
  const nowSlot = nowUtc.getUTCHours() * 60 + Math.floor(nowUtc.getUTCMinutes() / 30) * 30;
  const todayKey = WEEKDAYS[(nowUtc.getUTCDay() + 6) % 7];

  const setDaySlots = (d: string, slots: number[]) => {
    const next: Slots = { ...value };
    if (slots.length === 0) delete next[d];
    else next[d] = [...new Set(slots)].sort((a, b) => a - b);
    onChange(next);
  };
  const toggle = (m: number) => {
    if (disabled) return;
    const s = new Set(current);
    if (s.has(m)) s.delete(m); else s.add(m);
    setDaySlots(day, [...s]);
  };
  const copyToAll = () => {
    const slots = value[day] ?? [];
    const next: Slots = {};
    if (slots.length) for (const d of WEEKDAYS) next[d] = [...slots];
    onChange(next);
  };

  return (
    <div className="space-y-4">
      <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
        {WEEKDAYS.map((d) => {
          const n = value[d]?.length ?? 0;
          const on = d === day;
          return (
            <button key={d} type="button" onClick={() => setDay(d)} className={`pressable relative inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-[13px] font-semibold capitalize ${on ? "gradient-brand text-primary-foreground" : "border border-border bg-surface text-muted-foreground"}`}>
              {dayLabel(d, lang, "short")}
              {n > 0 && <span className={`num rounded-full px-1.5 text-[10px] ${on ? "bg-white/25" : "bg-primary/15 text-primary"}`}>{n}</span>}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-subtle">
        <span>{x.utc}</span>
        <span className="num">{current.size ? x.selected(current.size) : x.none}</span>
      </div>

      <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
        {HALF_HOURS.map((m) => {
          const on = current.has(m);
          const isNow = day === todayKey && m === nowSlot;
          return (
            <button key={m} type="button" disabled={disabled} aria-pressed={on} onClick={() => toggle(m)}
              title={isNow ? x.now : undefined}
              className={`num min-h-10 rounded-lg border text-[12px] font-semibold transition-colors disabled:opacity-50 ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background/60 text-muted-foreground"} ${isNow ? "ring-2 ring-magenta/60" : ""}`}>
              {hhmm(m)}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={disabled} onClick={() => setDaySlots(day, HALF_HOURS)} className="pressable min-h-9 rounded-lg border border-border bg-surface px-3 text-[12px] font-semibold disabled:opacity-50">{x.allDay}</button>
        <button type="button" disabled={disabled || current.size === 0} onClick={() => setDaySlots(day, [])} className="pressable min-h-9 rounded-lg border border-border bg-surface px-3 text-[12px] font-semibold disabled:opacity-50">{x.clearDay}</button>
        <button type="button" disabled={disabled || current.size === 0} onClick={copyToAll} className="pressable min-h-9 rounded-lg border border-border bg-surface px-3 text-[12px] font-semibold disabled:opacity-50">{x.copy}</button>
        <button type="button" disabled={disabled || countSlots(value) === 0} onClick={() => onChange({})} className="pressable min-h-9 rounded-lg border border-danger/30 bg-surface px-3 text-[12px] font-semibold text-danger disabled:opacity-50">{x.reset}</button>
      </div>
      <p className="text-[11px] text-subtle">{x.hint}</p>
    </div>
  );
}
