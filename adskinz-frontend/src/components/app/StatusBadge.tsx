import { t } from "@/i18n";

const tone: Record<string, string> = {
  active: "bg-success/15 text-success", confirmed: "bg-success/15 text-success", paid: "bg-success/15 text-success", approved: "bg-success/15 text-success",
  paused: "bg-warning/15 text-warning", paused_insufficient_balance: "bg-warning/15 text-warning", no_budget: "bg-warning/15 text-warning",
  pending: "bg-info/15 text-info", pending_moderation: "bg-info/15 text-info", awaiting_confirmation: "bg-info/15 text-info",
  approved_not_started: "bg-primary/15 text-primary", building_trust: "bg-magenta/15 text-magenta",
  stopped: "bg-surface-hover text-muted-foreground", inactive: "bg-surface-hover text-muted-foreground",
  suspended: "bg-danger/15 text-danger", rejected: "bg-danger/15 text-danger", failed: "bg-danger/15 text-danger",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone[status] ?? "bg-surface-hover text-muted-foreground"}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {t(`status.${status}`)}
    </span>
  );
}
