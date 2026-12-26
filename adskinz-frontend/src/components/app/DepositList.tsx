import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api, type DepositEntry } from "@/lib/api/endpoints";
import { card } from "@/components/app/Q";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { currencyLabel, operatorLogo } from "@/lib/payins";
import { fmtDate, fmtUsd } from "@/lib/format";
import { getLang } from "@/i18n";

const L = (fr: string, en: string) => (getLang() === "en" ? en : fr);
const tone = { pending: "text-warning", credited: "text-primary", cancelled: "text-danger", expired: "text-subtle" };

function statusText(d: DepositEntry) {
  if (d.status === "credited") return L("Crédité", "Credited");
  if (d.status === "cancelled") return L("Annulé", "Cancelled");
  if (d.status === "expired") return L("Non confirmé", "Not confirmed");
  if (d.kind === "crypto")
    return L(`En attente : ${Math.min(d.confirmations ?? 0, d.required ?? 1)}/${d.required} confirmation(s)`, `Pending: ${Math.min(d.confirmations ?? 0, d.required ?? 1)}/${d.required} confirmation(s)`);
  return L("En attente", "Pending");
}

export function MethodLogo({ src, name }: { src: string | null; name: string }) {
  const [missing, setMissing] = useState(false);
  if (!src || missing) return <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-background text-[13px] font-bold uppercase">{name[0]}</span>;
  return <img src={src} alt="" onError={() => setMissing(true)} className="h-9 w-9 shrink-0 rounded-xl object-contain" />;
}

const logoOf = (d: DepositEntry) =>
  d.kind === "momo" ? operatorLogo(d.operator ?? "") : `/networks/${d.network.startsWith("usd") ? "eth" : d.network}.png`;
const nameOf = (d: DepositEntry) => (d.kind === "momo" ? (d.operator ?? "Mobile Money") : d.network.toUpperCase());

export function DepositList({ limit }: { limit?: number }) {
  const qc = useQueryClient();
  const [openId, setOpenId] = useState<string | null>(null);
  const list = useQuery({
    queryKey: ["deposit-history"],
    queryFn: api.wallet.depositHistory,
    refetchInterval: (q) => (q.state.data?.items.some((i) => i.status === "pending") ? 15000 : false),
  });
  const open = list.data?.items.find((i) => i.id === openId);
  // Détail d'un Mobile Money en attente : on interroge MoneyFusion toutes les 30 s.
  const check = useQuery({
    queryKey: ["momo-refresh", openId],
    queryFn: async () => {
      const result = await api.wallet.momoRefresh(openId!);
      if (result.status !== "pending") {
        void qc.invalidateQueries({ queryKey: ["deposit-history"] });
        void qc.invalidateQueries({ queryKey: ["wallet"] });
      }
      return result;
    },
    enabled: open?.kind === "momo" && open.status === "pending",
    refetchInterval: 30000,
    gcTime: 0,
  });
  const credited = list.data?.items.filter((i) => i.status === "credited").length;
  useEffect(() => { void qc.invalidateQueries({ queryKey: ["wallet"] }); }, [credited, qc]);

  if (list.isError) return <button className="text-[13px] text-primary" onClick={() => list.refetch()}>{L("Réessayer", "Retry")}</button>;
  if (!list.data) return <p className="text-[13px] text-subtle">…</p>;
  if (!list.data.items.length) return <p className="text-[13px] text-subtle">{L("Aucun dépôt.", "No deposits.")}</p>;
  const rows: [string, string | null][] = open ? [
    [L("Statut", "Status"), statusText(open)],
    [L("Montant crédité", "Credited amount"), fmtUsd(open.amountUsd)],
    [L("Montant à payer (frais inclus)", "Amount to pay (fees included)"), open.localTotal ? `${open.localTotal.toLocaleString("fr-FR")} ${currencyLabel(open.currency ?? "XOF")}` : null],
    [L("Moyen", "Method"), nameOf(open)],
    [L("Numéro", "Number"), open.phone],
    ["Date", fmtDate(open.createdAt)],
    ["Transaction", open.txHash],
  ] : [];
  return (
    <div className="space-y-2">
      {list.data.items.slice(0, limit).map((d) => (
        <button key={d.id} onClick={() => setOpenId(d.id)} className={`${card} pressable flex w-full items-center gap-3 text-left`}>
          <MethodLogo src={logoOf(d)} name={nameOf(d)} />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{nameOf(d)}</span>
            <span className={`block text-[12px] ${tone[d.status]}`}>{statusText(d)}</span>
          </span>
          <span className="num font-semibold">{fmtUsd(d.amountUsd)}</span>
        </button>
      ))}
      <Dialog open={!!open} onOpenChange={(v) => !v && setOpenId(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{L("Détails du dépôt", "Deposit details")}</DialogTitle></DialogHeader>
          {open && <MethodLogo key={open.id} src={logoOf(open)} name={nameOf(open)} />}
          <dl className="space-y-2 text-[13px]">
            {rows.filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3"><dt className="text-subtle">{k}</dt><dd className="break-all text-right font-semibold">{v}</dd></div>
            ))}
          </dl>
          {open?.status === "expired" && (
            <p className="text-[12px] text-subtle">{L("Aucune confirmation après 1 heure. Si tu as bien payé, écris au support.", "No confirmation after 1 hour. If you did pay, contact support.")}</p>
          )}
          {open?.status === "pending" && (
            <p className="text-[12px] text-subtle">
              {open.kind === "momo"
                ? check.isFetching ? L("Vérification auprès de MoneyFusion…", "Checking with MoneyFusion…") : L("Vérification automatique toutes les 30 secondes.", "Checked automatically every 30 seconds.")
                : L("Le solde sera crédité dès que la transaction ne pourra plus être annulée par le réseau.", "Your balance is credited once the network can no longer reverse the transaction.")}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
