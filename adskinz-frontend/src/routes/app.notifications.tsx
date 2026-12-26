import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/endpoints";
import { q, useApiMutation } from "@/hooks/use-api";
import { PageHeader } from "@/components/app/PageHeader";
import { Q, Empty, card } from "@/components/app/Q";
import { fmtRelative } from "@/lib/format";
import { t } from "@/i18n";

export const Route = createFileRoute("/app/notifications")({ component: Notifs });

function Notifs() {
  const n = useQuery(q.notifications);
  const read = useApiMutation(api.account.markRead, { invalidate: [["notifications"]] });
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Notifications" backTo="/app" action={<button className="pressable text-[13px] font-semibold text-primary" onClick={() => read.mutate(undefined)}>{t("notif.markAllAsRead")}</button>} />
      <Q q={n} empty={<Empty text={t("notif.nothingNew")} />}>{(xs) => <div className="space-y-2">{xs.map((x) => (
        <div key={x.id} className={`${card} ${x.read ? "opacity-70" : "border-primary/40"}`}>
          <p className="font-semibold">{x.title}</p><p className="text-[13px] text-muted-foreground">{x.body}</p><p className="mt-1 text-[11px] text-subtle">{fmtRelative(x.createdAt)}</p>
        </div>))}</div>}</Q>
    </div>
  );
}
