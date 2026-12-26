import { fmtUsd } from "@/lib/format";

export function MoneyText({ value, sign, className = "" }: { value: number; sign?: boolean; className?: string }) {
  const color = sign && value > 0 ? "text-success" : "";
  return <span className={`num ${color} ${className}`}>{fmtUsd(value, { sign: !!sign })}</span>;
}
