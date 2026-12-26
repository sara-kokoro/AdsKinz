import { useState } from "react";
import { card } from "@/components/app/Q";
import { fmtDate, fmtInt, fmtUsd } from "@/lib/format";
import { useT } from "@/i18n";
import type { DailyPoint } from "@/lib/api/types";

type Metric = "impressions" | "clicks" | "amount";

export function StatsChart({ series, money }: { series?: DailyPoint[]; money: "earnings" | "spend" }) {
  const { t } = useT();
  const [metric, setMetric] = useState<Metric>("impressions");
  const [days, setDays] = useState(7);
  const [picked, setPicked] = useState<number | null>(null);
  // Absent tant que le backend n'est pas redéployé.
  if (!series) return null;
  const data = series.slice(-days);
  const value = (p: DailyPoint) => Number(p[metric]);
  const show = (n: number) => (metric === "amount" ? fmtUsd(n) : fmtInt(n));
  const total = data.reduce((s, p) => s + value(p), 0);
  const views = data.reduce((s, p) => s + p.impressions, 0);
  const clicks = data.reduce((s, p) => s + p.clicks, 0);
  const max = Math.max(...data.map(value), 0);
  const day = picked === null ? undefined : data[picked];
  const chip = (on: boolean) => `pressable min-h-9 rounded-full border px-3 text-[12px] font-semibold ${on ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground"}`;
  const labels: Record<Metric, string> = { impressions: t("stats.views"), clicks: t("stats.clicks"), amount: t(`stats.${money}`) };
  return (
    <div className={`${card} mb-7`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[17px] font-bold">{t("stats.title")}</h2>
        <div className="flex gap-1">{[7, 30].map((n) => <button key={n} className={chip(days === n)} onClick={() => { setDays(n); setPicked(null); }}>{t("stats.days", { n })}</button>)}</div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1">{(Object.keys(labels) as Metric[]).map((m) => <button key={m} className={chip(metric === m)} onClick={() => setMetric(m)}>{labels[m]}</button>)}</div>
      <p className="num mt-4 font-display text-[28px] font-bold">{show(day ? value(day) : total)}</p>
      <p className="text-[12px] text-subtle">{day ? fmtDate(day.date) : t("stats.total")}</p>
      {max === 0 ? (
        <p className="py-8 text-center text-[13px] text-subtle">{t("stats.empty")}</p>
      ) : (
        <>
          <div className="mt-3 flex h-32 items-end gap-[3px]">
            {data.map((p, i) => (
              <button key={p.date} aria-label={`${fmtDate(p.date)} : ${show(value(p))}`} onClick={() => setPicked(picked === i ? null : i)} className="flex h-full flex-1 items-end">
                <span className={`block w-full rounded-t ${picked === i ? "bg-magenta" : "bg-primary"}`} style={{ height: `${Math.max((value(p) / max) * 100, 2)}%` }} />
              </button>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-subtle">{t("stats.tap")}</p>
        </>
      )}
      {views > 0 && <p className="mt-2 text-[13px] text-muted-foreground">{t("stats.per100", { n: ((clicks / views) * 100).toFixed(2) })}</p>}
    </div>
  );
}
