import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { q } from "@/hooks/use-api";
import { PageHeader, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { Q, card } from "@/components/app/Q";
import { fmtInt, fmtUsd } from "@/lib/format";
import { getLang } from "@/i18n";
import type { Wallet } from "@/lib/api/types";

export const Route = createFileRoute("/app/wallet/echanger")({ component: Page });

const L = (fr: string, en: string) => (getLang() === "en" ? en : fr);

function Page() {
  const w = useQuery(q.wallet);
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title={L("Convertir en FCFA", "Convert to FCFA")} backTo="/app/wallet" />
      <Q q={w}>{(d) => <Body w={d} />}</Q>
    </div>
  );
}

function Body({ w }: { w: Wallet }) {
  const [amount, setAmount] = useState("");
  const rate = w.rates.withdrawFcfaPerUsdt;
  const n = amount === "" ? w.earned : Number(amount);
  return (
    <div className={`${card} space-y-3`}>
      <p className="text-[13px] text-subtle">{L("Gains disponibles :", "Available earnings:")} <b className="num text-foreground">{fmtUsd(w.earned)}</b></p>
      <p className="num text-[13px] text-subtle">1 $ = {rate} F</p>
      <input type="number" inputMode="decimal" className={`${inputCls} num`} placeholder={L("Montant en $", "Amount in $")} value={amount} onChange={(e) => setAmount(e.target.value)} />
      <p className="num text-[24px] font-bold">{fmtInt(Math.floor(Math.max(n || 0, 0) * rate))} FCFA</p>
      <p className="text-[12px] text-subtle">{L(`Pas d’échange à faire : la conversion est automatique au retrait Mobile Money (minimum ${fmtUsd(w.minWithdrawalUsd)}).`, `No exchange needed: conversion is automatic when you withdraw to Mobile Money (minimum ${fmtUsd(w.minWithdrawalUsd)}).`)}</p>
      <Link to="/app/wallet/retirer" search={{ m: "mobile" }} className={`${btnPrimary} w-full`}>{L("Retirer en Mobile Money", "Withdraw to Mobile Money")}</Link>
    </div>
  );
}
