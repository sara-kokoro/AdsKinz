import { inputCls } from "@/components/app/PageHeader";
import { t } from "@/i18n";

const SLOTS = Array.from({ length: 48 }, (_, i) => i * 30);
export const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const DEFAULTS = [540, 780, 1140];
export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

export const fitTimes = (times: number[], n: number) => {
  const out = times.slice(0, n);
  for (const d of [...DEFAULTS, ...SLOTS]) if (out.length < n && !out.includes(d)) out.push(d);
  return out;
};
export const toSlots = (times: number[]) =>
  times.length ? Object.fromEntries(DAYS.map((d) => [d, [...times].sort((a, b) => a - b)])) : null;

export function StartTimes({ times, onChange }: { times: number[]; onChange: (v: number[]) => void }) {
  return (
    <div className="space-y-2">
      {times.map((m, i) => (
        <label key={i} className="block text-[13px] font-semibold">
          {t("x.adTime", { n: i + 1 })}
          <select className={`${inputCls} num mt-1`} value={m} onChange={(e) => onChange(times.map((v, j) => (j === i ? Number(e.target.value) : v)))}>
            {SLOTS.filter((s) => s === m || !times.includes(s)).map((s) => <option key={s} value={s}>{hhmm(s)} UTC</option>)}
          </select>
        </label>
      ))}
      <p className="text-[11px] text-subtle">{t("x.timesHint")}</p>
    </div>
  );
}
