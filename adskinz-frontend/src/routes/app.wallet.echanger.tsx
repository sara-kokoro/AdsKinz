import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/lib/api/endpoints";
import { q, useApiMutation } from "@/hooks/use-api";
import { PageHeader, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { Q, card } from "@/components/app/Q";
import { fmtInt, fmtUsd } from "@/lib/format";
import { t } from "@/i18n";
import type { Wallet } from "@/lib/api/types";

export const Route = createFileRoute("/app/wallet/echanger")({ component: Page });

function Page() {
  const w = useQuery(q.wallet);
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title={t("x.exchange")} backTo="/app/wallet" />
      <Q q={w}>{(d) => <Body w={d} />}</Q>
    </div>
  );
}

function Body({ w }: { w: Wallet }) {
  const [amount, setAmount] = useState("");
  const n = Number(amount);
  const rate = w.rates.withdrawFcfaPerUsdt;
  const ex = useApiMutation(() => api.wallet.exchange(n), { invalidate: [["wallet"], ["ledger"]], success: t("x.exchanged"), onSuccess: () => setAmount("") });
  return (
    <div className={`${card} space-y-3`}>
      <p className="text-[13px] text-subtle">{t("x.earnedAvailable")} <b className="num text-foreground">{fmtUsd(w.earned)}</b></p>
      <p className="text-[13px] text-subtle">{t("x.fcfaBalance")} <b className="num text-foreground">{fmtInt(w.fcfa)} F</b></p>
      <p className="num text-[13px] text-subtle">1 USDT = {rate} F</p>
      {!w.exchangeEnabled && <p className="rounded-2xl bg-primary/10 p-3 text-[13px]">{t("x.exchangeSoon")}</p>}
      <input type="number" inputMode="decimal" className={`${inputCls} num`} placeholder={`min. ${w.minExchangeUsd} $`} value={amount} onChange={(e) => setAmount(e.target.value)} />
      <p className="num text-[15px] font-bold">{fmtInt(Math.floor((n || 0) * rate))} FCFA</p>
      <button className={`${btnPrimary} w-full`} disabled={!w.exchangeEnabled || ex.isPending || !(n >= w.minExchangeUsd && n <= w.earned)} onClick={() => ex.mutate(undefined)}>{t("x.exchange")}</button>
    </div>
  );
}
