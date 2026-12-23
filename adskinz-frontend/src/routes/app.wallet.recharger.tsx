import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Copy } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { q } from "@/hooks/use-api";
import { api } from "@/lib/api/endpoints";
import { t, useT } from "@/i18n";
import { PageHeader, inputCls } from "@/components/app/PageHeader";
import { Q, card } from "@/components/app/Q";
import { CRYPTO_NETWORKS } from "@/lib/constants";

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
  eth: (fee) => `Envoie uniquement de l'USDT sur le réseau Ethereum (ERC20). Des frais de ${fee} USDT sont déduits, et un dépôt sous le minimum affiché n'est pas crédité.`,
  btc: () => "Envoie uniquement du Bitcoin (BTC) sur le réseau Bitcoin.",
};

const NETWORK_NAMES: Record<string, string> = { ton: "TON", trc20: "Tron", bnb: "BNB Chain", eth: "Ethereum" };

// Logo : dépose public/networks/<nom>.svg. Sans fichier, une pastille avec l'initiale s'affiche.
function Icon({ name }: { name: string }) {
  const [missing, setMissing] = useState(false);
  if (missing) return <span className="flex h-5 w-5 items-center justify-center rounded-full bg-card text-[10px] uppercase">{name[0]}</span>;
  return <img src={`/networks/${name}.svg`} alt="" className="h-5 w-5" onError={() => setMissing(true)} />;
}

function Crypto() {
  const { lang } = useT();
  // La liste vient du serveur : un réseau configuré apparaît tout seul. Repli sur la liste locale si l'appel échoue.
  const nets = useQuery(q.depositNetworks);
  const options = nets.data?.items?.length ? nets.data.items : CRYPTO_NETWORKS.map((n) => ({ id: n.id as string, label: n.label as string, asset: n.asset as string, provider: undefined as string | undefined, min_deposit: undefined as number | undefined }));
  const [chosen, setChosen] = useState<string | null>(null);
  const net = chosen && options.some((o) => o.id === chosen) ? chosen : (options[0]?.id ?? "ton");
  const current = options.find((o) => o.id === net);
  const hosted = current?.provider === "paymento";
  const addr = useQuery({ ...q.depositAddress(net), enabled: !hosted });
  const usdt = options.filter((o) => o.asset === "USDT" && o.provider !== "paymento");
  const hasBtc = options.some((o) => o.id === "btc");
  const coin = net === "btc" ? "btc" : "usdt";
  const tile = (active: boolean) => `pressable flex flex-1 items-center justify-center gap-2 rounded-xl border px-3 py-2 text-[13px] font-semibold ${active ? "border-primary bg-primary/10" : "border-transparent bg-background"}`;
  return (
    <div className={`${card} space-y-3`}>
      <div className="flex gap-2">
        <button className={tile(coin === "usdt")} onClick={() => setChosen(usdt[0]?.id ?? "ton")}><Icon name="usdt" />USDT</button>
        {hasBtc && <button className={tile(coin === "btc")} onClick={() => setChosen("btc")}><Icon name="btc" />Bitcoin</button>}
      </div>
      {coin === "usdt" && (
        <div aria-label={t("wallet.network")} className="grid grid-cols-2 gap-2">
          {usdt.map((n) => (
            <button key={n.id} className={tile(net === n.id)} onClick={() => setChosen(n.id)}><Icon name={n.id} />{NETWORK_NAMES[n.id] ?? n.label}</button>
          ))}
        </div>
      )}
      {hosted ? <Hosted key={net} network={net} min={current?.min_deposit ?? 1} fr={lang === "fr"} /> : <Q q={addr}>{(a) => (
        <div className="space-y-3 text-center">
          <div className="mx-auto w-fit rounded-2xl bg-white p-3"><QRCodeSVG value={a.qr_payload || a.address} size={168} /></div>
          <button onClick={() => navigator.clipboard.writeText(a.address).then(() => toast.success(t("wallet.addressCopied")))} className="pressable flex w-full items-center gap-2 rounded-xl bg-background px-3 py-2 text-left font-mono text-[12px]">
            <span className="min-w-0 flex-1 break-all">{a.address}</span><Copy className="h-4 w-4 shrink-0" />
          </button>
          {a.memo && <p className="text-[13px]">{t(a.memo_required ? "wallet.memoRequired" : "wallet.memoOptional")} <b className="font-mono">{a.memo}</b></p>}
          <p className="text-[12px] text-subtle">{t(a.confirmations_required > 1 ? "wallet.depositNoteN" : "wallet.depositNote1", { min: a.min_deposit, n: a.confirmations_required })}</p>
          {a.warning && <p className="text-[12px] text-danger">{lang === "fr" ? (WARNINGS_FR[a.network]?.(a.fee_usdt) ?? a.warning) : a.warning}</p>}
        </div>
      )}</Q>}
    </div>
  );
}

// BTC, USDT (Ethereum/Solana) et USDC (Ethereum) : paiement sur la page hébergée Paymento.
function Hosted({ network, min, fr }: { network: string; min: number; fr: boolean }) {
  const [amount, setAmount] = useState(String(Math.max(min, 10)));
  const [busy, setBusy] = useState(false);
  const value = Number(amount.replace(",", "."));
  const pay = async () => {
    setBusy(true);
    try {
      const { payment_url } = await api.wallet.paymentoCheckout(network, value);
      window.location.assign(payment_url);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : fr ? "Paiement indisponible." : "Payment unavailable.");
      setBusy(false);
    }
  };
  const check = async () => {
    try {
      const { credited } = await api.wallet.paymentoCheck();
      if (credited > 0) toast.success(fr ? "Paiement crédité." : "Payment credited.");
      else toast(fr ? "Pas encore de paiement confirmé." : "No confirmed payment yet.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : fr ? "Vérification impossible." : "Check failed.");
    }
  };
  return (
    <div className="space-y-3">
      <input aria-label={fr ? "Montant en USD" : "Amount in USD"} inputMode="decimal" className={inputCls} value={amount} onChange={(e) => setAmount(e.target.value)} />
      <button disabled={busy || !(value >= min)} onClick={pay} className="pressable w-full rounded-xl bg-primary px-3 py-2 font-semibold text-primary-foreground disabled:opacity-50">
        {busy ? "..." : fr ? "Payer en crypto" : "Pay with crypto"}
      </button>
      <button onClick={check} className="pressable w-full rounded-xl bg-background px-3 py-2 text-[13px]">{fr ? "J’ai payé, vérifier" : "I paid, check now"}</button>
      <p className="text-[12px] text-subtle">{fr ? "Montant en USD. Ton solde est crédité après confirmation sur le réseau." : "Amount in USD. Your balance is credited after network confirmation."}</p>
    </div>
  );
}
