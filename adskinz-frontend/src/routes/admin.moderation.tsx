import { categoryLabel } from "@/lib/constants";
import { AdminChannelDetails } from "@/components/app/ChannelDetails";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { api } from "@/lib/api/endpoints";
import { useApiMutation } from "@/hooks/use-api";
import { PageHeader, btnPrimary, btnGhost } from "@/components/app/PageHeader";
import { Empty, Q, card } from "@/components/app/Q";
import { Field, InlineForm, Pill, Tabs, when } from "@/components/admin/ui";
import { fmtInt, fmtUsd } from "@/lib/format";

export const Route = createFileRoute("/admin/moderation")({ component: Moderation });

type Kind = "campaigns" | "channels" | "mini-apps" | "withdrawals";
type Tab = "campaigns" | "channels" | "miniapps" | "withdrawals";
const KIND: Record<Tab, Kind> = { campaigns: "campaigns", channels: "channels", miniapps: "mini-apps", withdrawals: "withdrawals" };

function Moderation() {
  const [tab, setTab] = useState<Tab>("campaigns");
  const overview = useQuery({ queryKey: ["admin", "overview"], queryFn: api.admin.overview });
  const o = overview.data;
  return (
    <>
      <PageHeader title="Modération" subtitle="Valide ou refuse ce qui attend une décision" />
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { id: "campaigns", label: "Campagnes", count: o?.pendingCampaigns },
          { id: "channels", label: "Chaînes", count: o?.pendingChannels },
          { id: "miniapps", label: "Mini Apps", count: o?.pendingMiniApps },
          { id: "withdrawals", label: "Retraits", count: o?.pendingWithdrawals },
        ]}
      />
      {tab === "campaigns" && <Campaigns />}
      {tab === "channels" && <Channels />}
      {tab === "miniapps" && <MiniApps />}
      {tab === "withdrawals" && <Withdrawals />}
    </>
  );
}

/** Boutons Approuver / Refuser (avec motif) partagés par toutes les files. */
function Decision({ kind, id, approveLabel = "Approuver", extra }: { kind: Kind; id: string; approveLabel?: string; extra?: ReactNode }) {
  const [rejecting, setRejecting] = useState(false);
  const approve = useApiMutation(() => api.admin.approve(kind, id), { invalidate: [["admin"]], success: "Approuvé" });
  const reject = useApiMutation((reason: string) => api.admin.reject(kind, id, reason), { invalidate: [["admin"]], success: "Refusé", onSuccess: () => setRejecting(false) });
  const busy = approve.isPending || reject.isPending;
  return (
    <div className="mt-4">
      {extra}
      {rejecting ? (
        <InlineForm danger placeholder="Motif du refus (visible par l'utilisateur)" submitLabel="Confirmer le refus" busy={busy} onSubmit={(v) => reject.mutate(v)} onCancel={() => setRejecting(false)} />
      ) : (
        <div className="flex gap-2">
          <button disabled={busy} onClick={() => approve.mutate(undefined)} className={`${btnPrimary} flex-1`}>{approveLabel}</button>
          <button disabled={busy} onClick={() => setRejecting(true)} className={btnGhost}>Refuser</button>
        </div>
      )}
    </div>
  );
}

function Campaigns() {
  const q = useQuery({ queryKey: ["admin", "queue", "campaigns"], queryFn: () => api.admin.queueCampaigns() });
  return (
    <Q q={q}>
      {(d) =>
        d.items.length === 0 ? <Empty text="Aucune campagne en attente." /> : (
          <div className="space-y-3">
            {d.items.map((c) => (
              <div key={c.id} className={card}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><p className="truncate text-[16px] font-bold">{c.name}</p><p className="text-[12px] text-subtle">{c.advertiser} · {when(c.submittedAt)}</p></div>
                  {c.isEdit && <Pill tone="info">Modification</Pill>}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Field label="Format" value={c.format} />
                  <Field label="Langue" value={c.language} />
                  <Field label="CPM" value={fmtUsd(c.cpm)} />
                  <Field label="Budget" value={fmtUsd(c.budget)} />
                </div>
                <div className="mt-3 rounded-2xl bg-background/60 p-3">
                  {c.imageUrl && <img src={c.imageUrl} alt="" className="mb-3 max-h-48 rounded-xl object-cover" loading="lazy" />}
                  {/* Le texte de la pub est affiché tel quel (jamais interprété comme du HTML). */}
                  <p className="whitespace-pre-wrap text-[14px]">{c.copy}</p>
                  <p className="mt-2 text-[12px] text-subtle">Bouton : <b>{c.buttonLabel}</b></p>
                  <a href={c.destinationUrl} target="_blank" rel="noopener noreferrer nofollow" className="mt-1 block break-all text-[12px] text-primary underline">{c.destinationUrl}</a>
                </div>
                <Decision kind="campaigns" id={c.id} />
              </div>
            ))}
          </div>
        )
      }
    </Q>
  );
}

function Channels() {
  const q = useQuery({ queryKey: ["admin", "queue", "channels"], queryFn: () => api.admin.queueChannels() });
  return (
    <Q q={q}>
      {(d) =>
        d.items.length === 0 ? <Empty text="Aucune chaîne en attente." /> : (
          <div className="space-y-3">
            {d.items.map((c) => (
              <div key={c.id} className={card}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><p className="truncate text-[16px] font-bold">{c.name}</p><p className="text-[12px] text-subtle">{c.publisher} · {when(c.submittedAt)}</p></div>
                  <Pill tone={c.botAdminVerified ? "ok" : "warn"}>{c.botAdminVerified ? "Bot admin ✓" : "Bot non vérifié"}</Pill>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Field label="Abonnés" value={fmtInt(c.subscribers)} />
                  <Field label="Langue" value={c.language} />
                  <Field label="Catégorie" value={c.category ? `${categoryLabel(c.category)} (${c.categorySource === "manual" ? "manuelle" : c.categorySource ? "auto" : "non classée"})` : "—"} />
                  <Field label="Pubs / jour" value={c.maxAdsPerDay} />
                </div>
                {c.publicLink && <a href={c.publicLink} target="_blank" rel="noopener noreferrer" className="mt-3 block break-all text-[12px] text-primary underline">{c.publicLink}</a>}
                <div className="mt-3"><AdminChannelDetails id={c.id} /></div>
                <Decision kind="channels" id={c.id} />
              </div>
            ))}
          </div>
        )
      }
    </Q>
  );
}

function MiniApps() {
  const q = useQuery({ queryKey: ["admin", "queue", "mini-apps"], queryFn: () => api.admin.queueMiniApps() });
  return (
    <Q q={q}>
      {(d) =>
        d.items.length === 0 ? <Empty text="Aucune Mini App en attente." /> : (
          <div className="space-y-3">
            {d.items.map((m) => (
              <div key={m.id} className={card}>
                <p className="truncate text-[16px] font-bold">{m.name}</p>
                <p className="text-[12px] text-subtle">{m.publisher} · {when(m.submittedAt)}</p>
                <a href={m.url} target="_blank" rel="noopener noreferrer nofollow" className="mt-3 block break-all text-[12px] text-primary underline">{m.url}</a>
                {m.formats.length > 0 && <p className="mt-2 text-[12px] text-subtle">Formats : {m.formats.join(", ")}</p>}
                <Decision kind="mini-apps" id={m.id} />
              </div>
            ))}
          </div>
        )
      }
    </Q>
  );
}

function Withdrawals() {
  const [view, setView] = useState<"pending" | "approved">("pending");
  const q = useQuery({ queryKey: ["admin", "queue", "withdrawals", view], queryFn: () => api.admin.queueWithdrawals(view) });
  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-2">
        <button onClick={() => setView("pending")} className={view === "pending" ? btnPrimary : btnGhost}>À valider</button>
        <button onClick={() => setView("approved")} className={view === "approved" ? btnPrimary : btnGhost}>Validés, à payer</button>
      </div>
      <Q q={q}>
        {(d) =>
          d.items.length === 0 ? <Empty text={view === "pending" ? "Aucun retrait à valider." : "Aucun retrait en attente de paiement."} /> : (
            <div className="space-y-3">
              {d.items.map((w) => (
                <div key={w.id} className={card}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0"><p className="truncate text-[16px] font-bold">{w.publisher}</p><p className="text-[12px] text-subtle">{w.method} · {when(w.requestedAt)}</p></div>
                    <p className="num font-display text-[22px] font-bold">{fmtUsd(w.amount)}</p>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <Field label="Solde disponible" value={fmtUsd(w.availableBalance)} />
                    <Field label="Gains cumulés" value={fmtUsd(w.lifetimeEarnings)} />
                  </div>
                  <p className="mt-3 break-all rounded-xl bg-background/60 px-3 py-2 font-mono text-[12px]">{w.address}</p>
                  {w.memo && <p className="mt-2 text-[12px]">Mémo : <b className="font-mono">{w.memo}</b></p>}
                  {view === "pending" ? <Decision kind="withdrawals" id={w.id} approveLabel="Approuver et payer" /> : <MarkPaid id={w.id} />}
                </div>
              ))}
            </div>
          )
        }
      </Q>
    </>
  );
}

function MarkPaid({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const paid = useApiMutation((tx: string) => api.admin.markPaid(id, tx), { invalidate: [["admin"]], success: "Marqué comme payé" });
  if (!open) return <button onClick={() => setOpen(true)} className={`${btnPrimary} mt-4 w-full`}>J'ai envoyé le paiement</button>;
  return <InlineForm minLength={8} placeholder="Hash de la transaction" submitLabel="Marquer payé" busy={paid.isPending} onSubmit={(v) => paid.mutate(v)} onCancel={() => setOpen(false)} />;
}
