import type { LedgerEntry } from "@/lib/api/types";
import { fmtRelative } from "@/lib/format";
import { MoneyText } from "./MoneyText";

export function Ledger({ entries }: { entries: LedgerEntry[] }) {
  return (
    <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">
      {entries.map((e) => (
        <li key={e.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
          <div className="min-w-0"><p className="truncate text-[14px]">{e.description ?? e.type}</p><p className="text-[12px] text-subtle">{e.createdAt ? fmtRelative(e.createdAt) : ""}</p></div>
          <MoneyText value={e.amount} sign className="font-semibold" />
        </li>
      ))}
    </ul>
  );
}
