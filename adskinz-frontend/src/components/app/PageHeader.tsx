import { t } from "@/i18n";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function PageHeader({ title, subtitle, backTo, action, eyebrow }: { title: string; subtitle?: string; backTo?: string; action?: ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
      <div className="flex min-w-0 items-center gap-3">
        {backTo && (
          <Link to={backTo} aria-label={t("common.back")} className="pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-border bg-surface text-muted-foreground">
            <ChevronLeft className="h-5 w-5" />
          </Link>
        )}
        <div className="min-w-0">
          {eyebrow && <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-primary">{eyebrow}</p>}
          <h1 className="truncate font-display text-[25px] font-bold tracking-tight sm:text-[30px]">{title}</h1>
          {subtitle && <p className="mt-0.5 truncate text-[13px] text-subtle">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function Section({ title, action, children, subtitle }: { title: string; action?: ReactNode; children: ReactNode; subtitle?: string }) {
  return (
    <section className="mb-7">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-bold tracking-tight">{title}</h2>
          {subtitle && <p className="mt-0.5 text-[12px] text-subtle">{subtitle}</p>}
        </div>
        {action && <div className="shrink-0 text-[13px] font-medium text-primary">{action}</div>}
      </div>
      {children}
    </section>
  );
}

export function ErrorCard({ onRetry, message }: { onRetry: () => void; message?: string }) {
  return (
    <div className="rounded-3xl border border-danger/30 bg-danger/10 p-4 text-[13px]">
      <p>{message ?? t("common.loadError")}</p>
      <button onClick={onRetry} className="pressable mt-2 font-semibold text-primary">{t("common.retry")}</button>
    </div>
  );
}

export function StatCard({ label, value, icon: Icon, hint }: { label: string; value: string; icon?: LucideIcon; hint?: string }) {
  return (
    <div className="surface-highlight rounded-3xl border border-border bg-surface p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-[0.13em] text-subtle">{label}</p>
        {Icon && <Icon className="h-4 w-4 text-primary" />}
      </div>
      <p className="num mt-2 font-display text-[22px] font-bold tracking-tight sm:text-[25px]">{value}</p>
      {hint && <p className="mt-1 text-[11px] text-subtle">{hint}</p>}
    </div>
  );
}

export const btnPrimary = "pressable inline-flex min-h-11 items-center justify-center gap-2 rounded-xl gradient-brand px-4 text-[14px] font-semibold text-primary-foreground shadow-lg shadow-primary/25 disabled:opacity-50";
export const btnGhost = "pressable inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 text-[14px] font-semibold text-foreground disabled:opacity-50";
export const inputCls = "h-12 w-full rounded-xl border border-border bg-background/60 px-3.5 text-[15px] text-foreground outline-hidden placeholder:text-subtle focus:border-primary focus:ring-2 focus:ring-primary/15";
