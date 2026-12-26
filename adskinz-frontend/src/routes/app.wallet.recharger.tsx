import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Copy, CreditCard, Smartphone } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { q } from "@/hooks/use-api";
import { api } from "@/lib/api/endpoints";
import { t, useT } from "@/i18n";
import { PageHeader, inputCls , Section } from "@/components/app/PageHeader";
import { Q, card } from "@/components/app/Q";
import { CRYPTO_NETWORKS } from "@/lib/constants";
import { DepositList } from "@/components/app/DepositList";
import { CountrySelect } from "@/components/app/CountrySelect";
import { PAYIN_COUNTRIES, currencyLabel, currencyOf, operatorLogo } from "@/lib/payins";
import type { Country } from "@/lib/payouts";

export const Route = createFileRoute("/app/wallet/recharger")({ component: TopUp });

type Method = "crypto" | "momo";
const choiceCls = "pressable flex w-full items-center gap-3 rounded-2xl border border-border bg-card p-4 text-left font-semibold disabled:opacity-60";

// Logo depuis public/… ; sans fichier, le repli s'affiche.
function Logo({ src, fallback, className = "h-7 w-7" }: { src: string | null; fallback: ReactNode; className?: string }) {
  const [missing, setMissing] = useState(false);
  if (!src || missing) return <>{fallback}</>;
  return <img src={src} alt="" className={`${className} shrink-0 rounded-md object-contain`} onError={() => setMissing(true)} />;
}

function TopUp() {
  const { lang } = useT();
  const fr = lang === "fr";
  const [method, setMethod] = useState<Method | null>(() => (typeof window !== "undefined" && window.location.search.includes("momo") ? "momo" : null));
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageHeader title={t("dash.topUp")} backTo="/app/wallet" />
      {method === null ? (
        <div className="space-y-3">
          <p className="text-[13px] text-subtle">{fr ? "Choisis ton moyen de paiement" : "Choose your payment method"}</p>
          <button className={choiceCls} onClick={() => setMethod("crypto")}>
            <span className="flex -space-x-2"><Icon name="btc" /><Icon name="ton" /></span>
            <span>Crypto / USDT</span>
          </button>
          <button className={choiceCls} disabled>
            <CreditCard className="h-7 w-7" />
            <span className="flex-1">{fr ? "Carte" : "Card"} (Visa / Mastercard)</span>
            <span className="rounded-full bg-background px-2 py-1 text-[11px]">{fr ? "Bientôt" : "Coming soon"}</span>
          </button>
          <button className={choiceCls} onClick={() => setMethod("momo")}>
            <Smartphone className="h-7 w-7" />
            <span className="flex-1">Mobile Money (Africa)</span>
            <span className="flex gap-1">{["orange", "mtn", "wave"].map((o) => <Logo key={o} src={`/afriq/${o}.png`} fallback={null} className="h-6 w-6" />)}</span>
          </button>
        </div>
      ) : (
        <>
          <button className="text-[13px] font-semibold text-primary" onClick={() => setMethod(null)}>← {fr ? "Changer de moyen de paiement" : "Change payment method"}</button>
          {method === "crypto" ? <Crypto /> : <MobileMoney fr={fr} />}
        </>
      )}
      <Section title={fr ? "Mes dépôts" : "My deposits"}><DepositList limit={5} /></Section>
    </div>
  );
}

function MobileMoney({ fr }: { fr: boolean }) {
  const [country, setCountry] = useState<Country | null>(null);
  const [operator, setOperator] = useState("");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const rates = useQuery({ queryKey: ["momo-rates"], queryFn: api.wallet.momoRates });
  const currency = currencyOf(country?.code ?? "");
  const unit = currencyLabel(currency);
  const rate = rates.data?.deposit[currency] ?? 0;
  const feeRate = rates.data?.feeRate ?? 0.03;
  const value = Number(amount);
  const number = phone.replace(/[\s().-]/g, "");
  const ready = !!country && !!operator && /^\d{7,12}$/.test(number) && name.trim().length >= 2 && Number.isInteger(value) && rate > 0 && value >= rate;
  // Arrondi à 6 décimales avant ceil, comme le calcul exact du serveur.
  const total = Math.ceil(Number((value * (1 + feeRate)).toFixed(6)));
  const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : fr ? "Paiement indisponible." : "Payment unavailable.");
  const check = useCallback(async (silent: boolean) => {
    try {
      const { credited } = await api.wallet.momoCheck();
      if (credited > 0) toast.success(fr ? "Paiement crédité." : "Payment credited.");
      else if (!silent) toast(fr ? "Pas encore de paiement confirmé." : "No confirmed payment yet.");
    } catch (e) {
      if (!silent) toast.error(e instanceof Error ? e.message : "Error");
    }
  }, [fr]);
  // Au retour de MoneyFusion, on vérifie tout de suite.
  useEffect(() => { if (window.location.search.includes("momo")) void check(true); }, [check]);
  const pay = async () => {
    if (!country) return;
    setBusy(true);
    try {
      const { payment_url } = await api.wallet.momoCheckout({ amount: value, country: country.code, operator, phone: number, name: name.trim() });
      window.location.assign(payment_url);
    } catch (e) {
      fail(e);
      setBusy(false);
    }
  };
  return (
    <div className={`${card} space-y-3`}>
      <CountrySelect countries={PAYIN_COUNTRIES} value={country} lang={fr ? "fr" : "en"} onChange={(c) => { setCountry(c); setOperator(c.ops.length === 1 ? c.ops[0] ?? "" : ""); }} />
      {country && (
        <div className="grid grid-cols-2 gap-2">
          {country.ops.map((o) => (
            <button key={o} onClick={() => setOperator(o)} className={`pressable flex items-center gap-2 rounded-xl border p-2 text-left text-[13px] font-semibold ${operator === o ? "border-primary bg-primary/10" : "border-transparent bg-background"}`}>
              <Logo src={operatorLogo(o)} fallback={<span className="flex h-7 w-7 items-center justify-center rounded-md bg-card">{o[0]}</span>} />{o}
            </button>
          ))}
        </div>
      )}
      <input className={inputCls} inputMode="tel" aria-label="Phone" placeholder={country ? `${fr ? "Numéro sans" : "Number without"} +${country.dial}` : fr ? "Numéro de téléphone" : "Phone number"} value={phone} onChange={(e) => setPhone(e.target.value)} />
      <input className={inputCls} aria-label="Name" placeholder={fr ? "Nom du titulaire" : "Account holder name"} value={name} onChange={(e) => setName(e.target.value)} />
      <input className={inputCls} inputMode="numeric" aria-label={unit} placeholder={`${fr ? "Montant en" : "Amount in"} ${unit}${rate ? ` (min. ${rate})` : ""}`} value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} />
      {rate > 0 && value > 0 && (
        <div className="space-y-1 rounded-xl bg-background p-3 text-[13px]">
          <p className="flex justify-between"><span>{fr ? "Frais (3 %)" : "Fee (3%)"}</span><b>{(total - value).toLocaleString("fr-FR")} {unit}</b></p>
          <p className="flex justify-between"><span>{fr ? "Total à payer" : "Total to pay"}</span><b>{total.toLocaleString("fr-FR")} {unit}</b></p>
          <p className="flex justify-between"><span>{fr ? "Tu recevras" : "You will receive"}</span><b>{(Math.floor((value / rate) * 100) / 100).toFixed(2)} $</b></p>
          {currency !== "XOF" && <p className="text-[11px] text-subtle">{fr ? "La page de paiement peut afficher l’équivalent en FCFA." : "The payment page may show the FCFA equivalent."}</p>}
        </div>
      )}
      <button disabled={!ready || busy} onClick={pay} className="pressable w-full rounded-xl bg-primary px-3 py-3 font-semibold text-primary-foreground disabled:opacity-50">{busy ? "..." : fr ? "Payer" : "Pay"}</button>
      <button onClick={() => void check(false)} className="pressable w-full rounded-xl bg-background px-3 py-2 text-[13px]">{fr ? "J’ai payé, vérifier" : "I paid, check now"}</button>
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

function Icon({ name }: { name: string }) {
  const file = name === "usdc_eth" || name === "usdt_eth" ? "eth" : name;
  return <Logo src={`/networks/${file}.png`} className="h-6 w-6" fallback={<span className="flex h-6 w-6 items-center justify-center rounded-full bg-card text-[10px] uppercase">{name[0]}</span>} />;
}

function Crypto() {
  const { lang } = useT();
  // La liste vient du serveur : un réseau configuré apparaît tout seul. Repli sur la liste locale si l'appel échoue.
  const nets = useQuery(q.depositNetworks);
  const options = nets.data?.items?.length ? nets.data.items : CRYPTO_NETWORKS.map((n) => ({ id: n.id as string, label: n.label as string, asset: n.asset as string, provider: undefined as string | undefined, min_deposit: undefined as number | undefined }));
  const [chosen, setChosen] = useState<string | null>(null);
  const [coin, setCoin] = useState<"usdt" | "btc" | null>(null);
  const net = chosen && options.some((o) => o.id === chosen) ? chosen : "";
  const current = options.find((o) => o.id === net);
  const hosted = current?.provider === "paymento";
  const addr = useQuery({ ...q.depositAddress(net), enabled: !!net && !hosted });
  const usdt = options.filter((o) => o.asset === "USDT" && o.provider !== "paymento");
  const hasBtc = options.some((o) => o.id === "btc");
  const tile = (active: boolean) => `pressable flex flex-1 items-center justify-center gap-2 rounded-xl border px-3 py-2 text-[13px] font-semibold ${active ? "border-primary bg-primary/10" : "border-transparent bg-background"}`;
  return (
    <div className={`${card} space-y-3`}>
      <div className="flex gap-2">
        <button className={tile(coin === "usdt")} onClick={() => { setCoin("usdt"); setChosen(null); }}><Icon name="usdt" />USDT</button>
        {hasBtc && <button className={tile(coin === "btc")} onClick={() => { setCoin("btc"); setChosen("btc"); }}><Icon name="btc" />Bitcoin</button>}
      </div>
      {coin === "usdt" && (
        <div aria-label={t("wallet.network")} className="grid grid-cols-2 gap-2">
          {usdt.map((n) => (
            <button key={n.id} className={tile(net === n.id)} onClick={() => setChosen(n.id)}><Icon name={n.id} />{NETWORK_NAMES[n.id] ?? n.label}</button>
          ))}
        </div>
      )}
      {!net ? (coin === "usdt" && <p className="text-center text-[12px] text-subtle">{lang === "fr" ? "Choisis le réseau" : "Choose the network"}</p>) : hosted ? <Hosted key={net} network={net} min={current?.min_deposit ?? 1} fr={lang === "fr"} /> : <Q q={addr}>{(a) => (
        <div className="space-y-3 text-center">
          <div className="mx-auto w-fit rounded-2xl bg-white p-3"><QRCodeSVG value={a.qr_payload || a.address} size={168} /></div>
          <button onClick={() => navigator.clipboard.writeText(a.address).then(() => toast.success(t("wallet.addressCopied")))} className="pressable flex w-full items-center gap-2 rounded-xl bg-background px-3 py-2 text-left font-mono text-[12px]">
            <span className="min-w-0 flex-1 break-all">{a.address}</span><Copy className="h-4 w-4 shrink-0" />
          </button>
          {a.memo && (
            <button onClick={() => navigator.clipboard.writeText(a.memo ?? "").then(() => toast.success(lang === "fr" ? "Mémo copié" : "Memo copied"))} className="pressable w-full rounded-xl border-2 border-dashed border-warning bg-warning/10 p-3">
              <span className="block text-[12px] font-bold uppercase text-warning">⚠️ {t(a.memo_required ? "wallet.memoRequired" : "wallet.memoOptional")}</span>
              <span className="mt-1 flex items-center justify-center gap-2 font-mono text-[15px] font-bold"><span className="break-all">{a.memo}</span><Copy className="h-5 w-5 shrink-0" /></span>
              <span className="mt-1 block text-[11px] text-subtle">{lang === "fr" ? "Touche pour copier" : "Tap to copy"}</span>
            </button>
          )}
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
