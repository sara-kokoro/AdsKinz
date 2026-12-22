import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { q } from "@/hooks/use-api";
import { t, useT } from "@/i18n";
import { PageHeader, inputCls } from "@/components/app/PageHeader";
import { Q, card } from "@/components/app/Q";
import { CRYPTO_NETWORKS } from "@/lib/constants";
import { api } from "@/lib/api/endpoints";

export const Route = createFileRoute("/app/wallet/recharger")({ component: TopUp });

function TopUp() {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageHeader title={t("dash.topUp")} backTo="/app/wallet" />
      <Crypto />
      <p className="text-center text-[12px] text-subtle">{t("wallet.mobileMoneyIsComing")}</p>
    </div>
  );
}

// Avertissements en français (le serveur les envoie en anglais). Un réseau absent d'ici utilise le texte du serveur.
const WARNINGS_FR: Record<string, (fee: number) => string> = {
  ton: () => "Envoie uniquement de l'USDT sur le réseau TON, avec le mémo/commentaire exactement comme affiché. Un dépôt sans mémo ne peut pas être crédité automatiquement.",
  trc20: (fee) => `Envoie uniquement de l'USDT sur le réseau TRON (TRC20). Des frais de réseau de ${fee} USDT sont déduits avant le crédit.`,
  bnb: () => "Envoie uniquement de l'USDT sur le réseau BNB Smart Chain (BEP20). Un autre jeton ou un autre réseau entraîne une perte définitive des fonds.",
  btc: () => "Envoie uniquement du Bitcoin (BTC) sur le réseau Bitcoin.",
};

type NetworkOption = { id: string; label: string; asset: string; provider?: string; min_deposit?: number };

async function copyText(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    toast.error(t("wallet.copyFailed"));
  }
}

function Crypto() {
  // La liste vient du serveur : un réseau configuré apparaît tout seul. Repli sur la liste locale si l'appel échoue.
  const nets = useQuery(q.depositNetworks);
  const options: NetworkOption[] = nets.data?.items?.length ? nets.data.items : CRYPTO_NETWORKS.map((n) => ({ id: n.id as string, label: n.label as string, asset: n.asset as string }));
  const [chosen, setChosen] = useState<string | null>(null);
  const current = options.find((o) => o.id === chosen) ?? options[0];
  return (
    <div className={`${card} space-y-3`}>
      <select aria-label={t("wallet.network")} className={inputCls} value={current?.id ?? ""} onChange={(e) => setChosen(e.target.value)}>
        {options.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
      </select>
      {current && (current.provider === "paymento"
        ? <Checkout key={current.id} option={current} />
        : <Address key={current.id} net={current.id} />)}
    </div>
  );
}

function Address({ net }: { net: string }) {
  const { lang } = useT();
  const addr = useQuery(q.depositAddress(net));
  const [memoCopied, setMemoCopied] = useState(false);
  const copyMemo = (memo: string) => copyText(memo, t("wallet.memoCopied")).then(() => setMemoCopied(true));
  return (
    <Q q={addr}>{(a) => (
      <div className="space-y-3 text-center">
        {a.memo && (
          <button onClick={() => copyMemo(a.memo!)} className="pressable w-full rounded-2xl border-2 border-danger bg-background p-3 text-left">
            <span className="block text-[13px] font-semibold text-danger">{t(a.memo_required ? "wallet.memoRequired" : "wallet.memoOptional")}</span>
            <span className="mt-1 block break-all font-mono text-[17px] font-bold">{a.memo}</span>
            <span className="mt-2 flex items-center gap-1.5 text-[12px] text-subtle">
              {memoCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {t(memoCopied ? "wallet.memoCopied" : "wallet.memoTapToCopy")}
            </span>
          </button>
        )}
        <div className="mx-auto w-fit rounded-2xl bg-white p-3"><QRCodeSVG value={a.qr_payload || a.address} size={168} /></div>
        <button onClick={() => copyText(a.address, t("wallet.addressCopied"))} className="pressable flex w-full items-center gap-2 rounded-xl bg-background px-3 py-2 text-left font-mono text-[12px]">
          <span className="min-w-0 flex-1 break-all">{a.address}</span><Copy className="h-4 w-4 shrink-0" />
        </button>
        <p className="text-[12px] text-subtle">{t(a.confirmations_required > 1 ? "wallet.depositNoteN" : "wallet.depositNote1", { min: a.min_deposit, n: a.confirmations_required })}</p>
        {a.warning && <p className="text-[12px] text-danger">{lang === "fr" ? (WARNINGS_FR[a.network]?.(a.fee_usdt) ?? a.warning) : a.warning}</p>}
      </div>
    )}</Q>
  );
}

function Checkout({ option }: { option: NetworkOption }) {
  const min = option.min_deposit ?? 5;
  const [amount, setAmount] = useState("");
  const value = Number(amount.replace(",", "."));
  const pay = useMutation({
    mutationFn: () => api.wallet.paymentoOrder(option.id, value),
    onSuccess: (r) => window.location.assign(r.payment_url),
    onError: (e: Error) => toast.error(e.message),
  });
  const check = useMutation({
    mutationFn: api.wallet.paymentoCheck,
    onSuccess: (r) => toast[r.credited ? "success" : "message"](t(r.credited ? "wallet.paymentCredited" : "wallet.paymentPending")),
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <div className="space-y-3">
      <input className={inputCls} inputMode="decimal" aria-label={t("wallet.amountUsd")} placeholder={t("wallet.amountUsd")} value={amount} onChange={(e) => setAmount(e.target.value)} />
      <button disabled={!(value >= min) || pay.isPending} onClick={() => pay.mutate()} className="pressable w-full rounded-xl bg-primary px-3 py-3 font-semibold text-primary-foreground disabled:opacity-50">
        {t("wallet.payWith", { coin: option.label })}
      </button>
      <p className="text-center text-[12px] text-subtle">{t("wallet.paymentoHint", { min, coin: option.label })}</p>
      <button disabled={check.isPending} onClick={() => check.mutate()} className="pressable w-full text-center text-[13px] underline">{t("wallet.checkPayment")}</button>
    </div>
  );
}
