import { format, formatDistanceToNow } from "date-fns";
import { enUS, fr } from "date-fns/locale";
import { getLang } from "@/i18n";

const NBSP = "\u202F";

function group(n: number, decimals: number) {
  const fixed = Math.abs(n).toFixed(decimals);
  const [int = "0", dec] = fixed.split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return dec ? `${grouped}.${dec}` : grouped;
}

export const fmtUsd = (n: number | null | undefined, opts: { sign?: boolean; compact?: boolean } = {}) => {
  const v = n ?? 0;
  const sign = v < 0 ? "−" : opts.sign && v > 0 ? "+" : "";
  if (opts.compact && Math.abs(v) >= 1000) return `${sign}$${(Math.abs(v) / 1000).toFixed(1)}k`;
  return `${sign}$${group(v, 2)}`;
};
export const fmtFcfa = (n: number) => `${group(Math.round(n), 0)}\u00A0F\u00A0CFA`;
export const fmtInt = (n: number) => group(Math.round(n), 0);
export const fmtPercent = (n: number, d = 2) => `${n.toFixed(d)}\u00A0%`;
export const fmtDate = (iso: string, pattern = "dd/MM/yyyy HH:mm") =>
  format(new Date(iso), pattern, { locale: getLang() === "fr" ? fr : enUS });
export const fmtRelative = (iso: string) =>
  formatDistanceToNow(new Date(iso), { addSuffix: true, locale: getLang() === "fr" ? fr : enUS });
