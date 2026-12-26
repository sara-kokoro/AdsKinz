import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/lib/api/endpoints";
import { q, useApiMutation } from "@/hooks/use-api";
import { PageHeader, btnGhost, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { Q, card } from "@/components/app/Q";
import { fmtUsd } from "@/lib/format";
import { t, getLang } from "@/i18n";
import { MomoLogos } from "@/components/app/MomoLogos";
import { MethodLogo } from "@/components/app/DepositList";
import { currencyLabel, currencyOf } from "@/lib/payins";
import { CountrySelect } from "@/components/app/CountrySelect";
import { FCFA_COUNTRIES, OPERATORS, type Country } from "@/lib/payouts";

export const Route = createFileRoute("/app/wallet/retirer")({
  validateSearch: (s: Record<string, unknown>): { m?: "mobile" } => (s.m === "mobile" ? { m: "mobile" } : {}),
  component: Withdraw,
});

function Withdraw() {
  const navigate = useNavigate();
  const w = useQuery(q.withdrawals);
  const [amount, setAmount] = useState("");
  const [address, setAddress] = useState("");
  const [network, setNetwork] = useState<"ton" | "bnb">("ton");
  const [method, setMethod] = useState<"mobile" | "paypal" | "crypto">(Route.useSearch().m ?? "crypto");
  const [country, setCountry] = useState<Country | null>(null);
  const [operator, setOperator] = useState("");
  const [holder, setHolder] = useState("");
  const lang = getLang() === "en" ? "en" : "fr";
  const L = (fr: string, en: string) => (lang === "en" ? en : fr);
  const n = Number(amount);
  const rates = useQuery({ queryKey: ["momo-rates"], queryFn: api.wallet.momoRates });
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
        const addr = address.trim();
        const valid =
          method === "paypal" ? /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(addr)
          : method === "mobile" ? !!country && !!operator && holder.trim().length >= 3 && /^\d{7,12}$/.test(addr.replace(/[\s().+-]/g, ""))
          : network === "ton" ? /^U[Qf][A-Za-z0-9_-]{10,}$/.test(addr) : /^0x[a-fA-F0-9]{40}$/.test(addr);
        const ok = d.eligible && n >= min && n <= max && valid;
        const currency = country ? (FCFA_COUNTRIES.includes(country.code) ? "XOF" : currencyOf(country.code)) : null;
        // Pays sans taux connu (ex. Ouganda) : pas d'estimation.
        const known = currency && !(currency === "XOF" && country && !FCFA_COUNTRIES.includes(country.code));
        const rate = known ? (currency === "XOF" && d.fcfaRate ? Number(d.fcfaRate) : rates.data?.withdraw[currency!]) : undefined;
        const local = method === "mobile" && rate ? Math.floor(n * rate) : null;
        return (
          <div className={`${card} space-y-3`}>
            <p className="text-[13px] text-muted-foreground">{t("wallet.withdrawable")} <b className="num text-foreground">{fmtUsd(max)}</b></p>
            {!d.eligible && <p className="text-[12px] text-danger">{t("wallet.withdrawalsArenTOpen")}</p>}
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <input type="number" aria-label={t("camp.amount")} className={`${inputCls} num`} placeholder={t("wallet.amountIn")} value={amount} onChange={(e) => setAmount(e.target.value)} />
              <button className={btnGhost} onClick={() => setAmount(String(max))}>Max</button>
            </div>
            <div className="grid grid-cols-3 gap-2">{(["crypto", "paypal", "mobile"] as const).map((m) => (
              <button key={m} aria-pressed={method === m} onClick={() => { setMethod(m); setAddress(""); }} className={`pressable flex flex-col items-center gap-2 rounded-2xl border p-3 text-[12px] font-semibold ${method === m ? "border-primary bg-primary/10" : "border-border"}`}>
                {m === "mobile" ? <span className="flex h-9 items-center"><MomoLogos className="h-5 w-5" /></span> : <MethodLogo name={m} src={m === "crypto" ? "/networks/ton.png" : "/networks/paypal.png"} />}
                {m === "mobile" ? "Mobile Money" : m === "paypal" ? "PayPal" : "Crypto"}
              </button>))}</div>
            {method === "mobile" && <>
              <CountrySelect value={country} lang={lang} onChange={(c) => { setCountry(c); setOperator(c.ops.length === 1 ? c.ops[0] : ""); }} />
              {country && <div className="grid grid-cols-2 gap-2">{country.ops.map((o) => (
                <button key={o} type="button" aria-pressed={operator === o} onClick={() => setOperator(o)} className={`flex items-center gap-2 rounded-xl border p-2.5 text-left text-[13px] font-semibold ${operator === o ? "border-primary ring-2 ring-primary" : "border-border"}`}>
                  <img src={`/afriq/${o}.png`} alt="" className="h-8 w-8 shrink-0 rounded-lg object-contain" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} />
                  <span className="min-w-0">{OPERATORS[o]}</span>
                </button>))}</div>}
              <input className={inputCls} inputMode="tel" placeholder={country ? L(`Numéro sans +${country.dial}`, `Number without +${country.dial}`) : L("Numéro de téléphone", "Phone number")} value={address} onChange={(e) => setAddress(e.target.value)} />
              <input className={inputCls} maxLength={60} placeholder={L("Nom du titulaire du compte", "Account holder name")} value={holder} onChange={(e) => setHolder(e.target.value)} />
              {local !== null && n >= min && <p className="text-[13px]">{L("Vous recevrez environ", "You will receive about")} <b className="num">{local.toLocaleString("fr-FR")} {currencyLabel(currency!)}</b></p>}
            </>}
            {method === "paypal" && <input type="email" className={inputCls} placeholder={L("Email PayPal", "PayPal email")} value={address} onChange={(e) => setAddress(e.target.value)} autoCapitalize="none" autoCorrect="off" />}
            {method === "crypto" && <>
              <div className="grid grid-cols-2 gap-2">{(["ton", "bnb"] as const).map((n) => <button key={n} onClick={() => { setNetwork(n); setAddress(""); }} className={`${network === n ? btnPrimary : btnGhost} flex items-center justify-center gap-2`}><MethodLogo name={n} src={`/networks/${n}.png`} />{n === "ton" ? "USDT · TON" : "USDT · BEP20"}</button>)}</div>
              <input className={inputCls} placeholder={network === "ton" ? t("wallet.tonAddressUq") : t("wallet.bscAddress0x")} value={address} onChange={(e) => setAddress(e.target.value)} autoCapitalize="none" autoCorrect="off" />
              {addr.length > 0 && !valid && <p className="text-[12px] text-danger">{t("wallet.badAddress", { net: network === "ton" ? "TON" : "BEP20" })}</p>}
            </>}
            {n > 0 && n < min && <p className="text-[12px] text-danger">{t("wallet.minWithdraw", { min: fmtUsd(min) })}</p>}
            {n > max && <p className="text-[12px] text-danger">{t("wallet.amountExceedsYourWithdrawable")}</p>}
            <p className="text-[12px] text-subtle">{t("wallet.withdrawNote", { min: fmtUsd(min) })}</p>
            <button className={`${btnPrimary} w-full`} disabled={!ok || wd.isPending} onClick={() => wd.mutate(method === "mobile" ? { amount: n, address: addr, network: "mobile", country: country!.code, operator, holder: holder.trim() } : { amount: n, address: addr, network: method === "paypal" ? "paypal" : network })}>{t("wallet.requestWithdrawal")}</button>
          </div>
        );
      }}</Q>
    </div>
  );
}
