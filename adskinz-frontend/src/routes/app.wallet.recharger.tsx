import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Copy } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { q } from "@/hooks/use-api";
import { PageHeader, inputCls } from "@/components/app/PageHeader";
import { Q, card } from "@/components/app/Q";
import { CRYPTO_NETWORKS } from "@/lib/constants";

export const Route = createFileRoute("/app/wallet/recharger")({ component: TopUp });

function TopUp() {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageHeader title="Recharger" backTo="/app/wallet" />
      <Crypto />
      <p className="text-center text-[12px] text-subtle">Le Mobile Money arrive bientôt.</p>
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
