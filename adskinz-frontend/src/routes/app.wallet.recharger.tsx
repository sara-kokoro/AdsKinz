import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Copy } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { api } from "@/lib/api/endpoints";
import { q, useApiMutation } from "@/hooks/use-api";
import { PageHeader, btnGhost, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { Q, card } from "@/components/app/Q";
import { CRYPTO_NETWORKS } from "@/lib/constants";
import { fmtFcfa } from "@/lib/format";

export const Route = createFileRoute("/app/wallet/recharger")({ component: TopUp });

function TopUp() {
  const [tab, setTab] = useState<"crypto" | "mm">("crypto");
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageHeader title="Recharger" backTo="/app/wallet" />
      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => setTab("crypto")} className={tab === "crypto" ? btnPrimary : btnGhost}>Crypto</button>
        <button onClick={() => setTab("mm")} className={tab === "mm" ? btnPrimary : btnGhost}>Mobile Money</button>
      </div>
      {tab === "crypto" ? <Crypto /> : <MobileMoney />}
    </div>
  );
}

function Crypto() {
  const [net, setNet] = useState<string>(CRYPTO_NETWORKS[0].id);
  const addr = useQuery(q.depositAddress(net));
  return (
    <div className={`${card} space-y-3`}>
      <select aria-label="Réseau" className={inputCls} value={net} onChange={(e) => setNet(e.target.value)}>
        {CRYPTO_NETWORKS.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
      </select>
      <Q q={addr}>{(a) => (
        <div className="space-y-3 text-center">
          <div className="mx-auto w-fit rounded-2xl bg-white p-3"><QRCodeSVG value={a.qr_payload || a.address} size={168} /></div>
          <button onClick={() => navigator.clipboard.writeText(a.address).then(() => toast.success("Adresse copiée"))} className="pressable flex w-full items-center gap-2 rounded-xl bg-background px-3 py-2 text-left font-mono text-[12px]">
            <span className="min-w-0 flex-1 break-all">{a.address}</span><Copy className="h-4 w-4 shrink-0" />
          </button>
          {a.memo && <p className="text-[13px]">Mémo {a.memo_required ? "obligatoire" : ""} : <b className="font-mono">{a.memo}</b></p>}
          <p className="text-[12px] text-subtle">Minimum {a.min_deposit} $. Ton solde est crédité après {a.confirmations_required} confirmation{a.confirmations_required > 1 ? "s" : ""} du réseau.</p>
          {a.warning && <p className="text-[12px] text-danger">{a.warning}</p>}
        </div>
      )}</Q>
    </div>
  );
}

function MobileMoney() {
  const [fcfa, setFcfa] = useState("6000");
  const [country, setCountry] = useState("CI");
  const [phone, setPhone] = useState("");
  const dep = useApiMutation(api.wallet.mobileMoneyDeposit, { invalidate: [["wallet"], ["deposits"]], success: "Confirme le paiement sur ton téléphone" });
  const n = Number(fcfa);
  return (
    <div className={`${card} space-y-3`}>
      <label className="block text-[13px] font-semibold">Montant (F CFA)<input type="number" className={`${inputCls} num mt-1`} value={fcfa} onChange={(e) => setFcfa(e.target.value)} /></label>
      <p className="num text-[12px] text-subtle">≈ {(n / 600).toFixed(2)} $ · {fmtFcfa(n)}</p>
      <select aria-label="Pays" className={inputCls} value={country} onChange={(e) => setCountry(e.target.value)}>
        {[["CI", "Côte d'Ivoire"], ["SN", "Sénégal"], ["CM", "Cameroun"], ["BF", "Burkina Faso"], ["ML", "Mali"], ["BJ", "Bénin"], ["TG", "Togo"]].map(([c, l]) => <option key={c} value={c}>{l}</option>)}
      </select>
      <input className={inputCls} inputMode="tel" placeholder="Numéro Mobile Money" value={phone} onChange={(e) => setPhone(e.target.value)} />
      <button className={`${btnPrimary} w-full`} disabled={n < 3000 || phone.replace(/\D/g, "").length < 8 || dep.isPending} onClick={() => dep.mutate({ amount_fcfa: n, country, phone })}>Payer</button>
      <p className="text-[12px] text-subtle">Minimum 3 000 F CFA.</p>
    </div>
  );
}
