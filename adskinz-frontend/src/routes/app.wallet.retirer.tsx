import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/lib/api/endpoints";
import { q, useApiMutation } from "@/hooks/use-api";
import { PageHeader, btnGhost, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { Q, card } from "@/components/app/Q";
import { fmtUsd } from "@/lib/format";
import { t } from "@/i18n";

export const Route = createFileRoute("/app/wallet/retirer")({ component: Withdraw });

function Withdraw() {
  const navigate = useNavigate();
  const w = useQuery(q.withdrawals);
  const [amount, setAmount] = useState("");
  const [address, setAddress] = useState("");
  const [network, setNetwork] = useState<"ton" | "bnb">("ton");
  const n = Number(amount);
  const wd = useApiMutation(api.wallet.withdraw, {
    invalidate: [["wallet"], ["withdrawals"], ["wallet", "ledger"]],
    success: t("wallet.withdrawalRequestSent"),
    onSuccess: () => navigate({ to: "/app/wallet/historique" }),
  });
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageHeader title={t("landing.walletWithdraw")} backTo="/app/wallet" />
      <Q q={w}>{(d) => {
        const max = d.availableBalance;
        const min = d.minimum;
        const ok = d.eligible && n >= min && n <= max && (network === "ton" ? /^U[Qf][A-Za-z0-9_-]{10,}$/.test(address.trim()) : /^0x[a-fA-F0-9]{40}$/.test(address.trim()));
        return (
          <div className={`${card} space-y-3`}>
            <p className="text-[13px] text-muted-foreground">{t("wallet.withdrawable")} <b className="num text-foreground">{fmtUsd(max)}</b></p>
            {!d.eligible && <p className="text-[12px] text-danger">{t("wallet.withdrawalsArenTOpen")}</p>}
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <input type="number" aria-label={t("camp.amount")} className={`${inputCls} num`} placeholder={t("wallet.amountIn")} value={amount} onChange={(e) => setAmount(e.target.value)} />
              <button className={btnGhost} onClick={() => setAmount(String(max))}>Max</button>
            </div>
            <div className="grid grid-cols-2 gap-2">{(["ton", "bnb"] as const).map((n) => <button key={n} onClick={() => { setNetwork(n); setAddress(""); }} className={network === n ? btnPrimary : btnGhost}>{n === "ton" ? "USDT · TON" : "USDT · BEP20"}</button>)}</div>
            <input className={inputCls} placeholder={network === "ton" ? t("wallet.tonAddressUq") : t("wallet.bscAddress0x")} value={address} onChange={(e) => setAddress(e.target.value)} autoCapitalize="none" autoCorrect="off" />
            {address.trim().length > 0 && !ok && n >= min && n <= max && <p className="text-[12px] text-danger">{t("wallet.badAddress", { net: network === "ton" ? "TON" : "BEP20" })}</p>}
            {n > 0 && n < min && <p className="text-[12px] text-danger">{t("wallet.minWithdraw", { min: fmtUsd(min) })}</p>}
            {n > max && <p className="text-[12px] text-danger">{t("wallet.amountExceedsYourWithdrawable")}</p>}
            <p className="text-[12px] text-subtle">{t("wallet.withdrawNote", { min: fmtUsd(min) })}</p>
            <button className={`${btnPrimary} w-full`} disabled={!ok || wd.isPending} onClick={() => wd.mutate({ amount: n, address: address.trim(), network })}>{t("wallet.requestWithdrawal")}</button>
          </div>
        );
      }}</Q>
    </div>
  );
}
