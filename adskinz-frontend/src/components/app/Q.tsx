import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ErrorCard } from "./PageHeader";

export function Q<T>({ q, children, empty }: { q: UseQueryResult<T>; children: (d: T) => ReactNode; empty?: ReactNode }) {
  if (q.isPending) return <div className="shimmer h-28 rounded-3xl border border-border" />;
  if (q.isError) return <ErrorCard onRetry={() => q.refetch()} />;
  if (empty && Array.isArray(q.data) && q.data.length === 0) return <>{empty}</>;
  return <>{children(q.data)}</>;
}

export function Empty({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="dot-grid rounded-3xl border border-dashed border-border bg-surface/40 p-8 text-center text-[13px] text-muted-foreground">
      <p className="mx-auto max-w-sm">{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export const card = "surface-highlight rounded-3xl border border-border bg-surface p-4 sm:p-5";
export const rowCard = "pressable card-hover grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-3xl border border-border bg-surface p-4 surface-highlight";
