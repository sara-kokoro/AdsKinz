import { useEffect, useState } from "react";
import { Section, btnPrimary } from "@/components/app/PageHeader";
import { card } from "@/components/app/Q";
import { StartTimes, DAYS, fitTimes, toSlots } from "@/components/app/StartTimes";
import { api } from "@/lib/api/endpoints";
import { useApiMutation } from "@/hooks/use-api";
import { LIMITS } from "@/lib/constants";
import { t } from "@/i18n";
import type { Channel } from "@/lib/api/types";

export function ChannelScheduleCard({ c }: { c: Channel }) {
  const n = Math.min(c.adsPerDay, LIMITS.maxAdsPerDay);
  const saved = DAYS.map((d) => c.preferredSlots?.[d]).find((v) => v?.length) ?? [];
  const [times, setTimes] = useState(() => fitTimes(saved, n));
  useEffect(() => setTimes(fitTimes(saved, n)), [n, saved.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = useApiMutation(() => api.channels.update(c.id, { preferredSlots: toSlots(times) }), { invalidate: [["channel", c.id], ["channels"]], success: t("x.timesSaved") });
  if (!n) return null;
  return (
    <Section title={t("x.timesTitle")}>
      <div className={`${card} space-y-3`}>
        <StartTimes times={times} onChange={setTimes} />
        <button className={`${btnPrimary} w-full`} disabled={save.isPending} onClick={() => save.mutate(undefined)}>{t("x.save")}</button>
      </div>
    </Section>
  );
}
