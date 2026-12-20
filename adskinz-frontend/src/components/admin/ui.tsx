import { useState, type ReactNode } from "react";
import { btnGhost, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { fmtDate } from "@/lib/format";

export const when = (iso: string | null | undefined) => (iso ? fmtDate(iso) : "—");

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { id: T; label: string; count?: number }[] }) {
  return (
    <div className="no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:px-0">
      {items.map((it) => (
        <button
          key={it.id}
          onClick={() => onChange(it.id)}
          className={`pressable inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl px-4 text-[13px] font-semibold ${value === it.id ? "gradient-brand text-primary-foreground" : "border border-border bg-surface text-muted-foreground"}`}
        >
          {it.label}
          {it.count !== undefined && it.count > 0 && (
            <span className={`rounded-full px-1.5 text-[11px] ${value === it.id ? "bg-white/25" : "bg-primary/15 text-primary"}`}>{it.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}

const TONES: Record<string, string> = {
  ok: "bg-success/15 text-success",
  warn: "bg-warning/15 text-warning",
  bad: "bg-danger/15 text-danger",
  info: "bg-info/15 text-info",
  muted: "bg-surface-hover text-muted-foreground",
};
export function Pill({ tone = "muted", children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${TONES[tone]}`}>{children}</span>;
}

const CHANNEL_STATUS: Record<string, [string, keyof typeof TONES]> = {
  active: ["Active", "ok"],
  approved_not_started: ["Approuvée, pas démarrée", "info"],
  building_trust: ["Période de confiance", "info"],
  pending_moderation: ["En attente", "warn"],
  suspended: ["Suspendue", "bad"],
  rejected: ["Refusée", "bad"],
  archived: ["Archivée", "muted"],
};
export function ChannelStatusPill({ status }: { status: string }) {
  const [label, tone] = CHANNEL_STATUS[status] ?? [status, "muted" as const];
  return <Pill tone={tone}>{label}</Pill>;
}

export function Field({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-[0.13em] text-subtle">{label}</p>
      <p className="mt-0.5 break-words text-[13px]">{value}</p>
    </div>
  );
}

/** Champ de texte + boutons : sert aux refus (motif obligatoire, 3 caractères min.) et au hash de paiement. */
export function InlineForm({ placeholder, submitLabel, minLength = 3, busy, onSubmit, onCancel, danger }: {
  placeholder: string; submitLabel: string; minLength?: number; busy?: boolean; danger?: boolean;
  onSubmit: (v: string) => void; onCancel: () => void;
}) {
  const [v, setV] = useState("");
  const ok = v.trim().length >= minLength;
  return (
    <div className="mt-3 space-y-2">
      <input className={inputCls} placeholder={placeholder} value={v} onChange={(e) => setV(e.target.value)} autoFocus />
      <div className="flex gap-2">
        <button disabled={!ok || busy} onClick={() => onSubmit(v.trim())} className={`${danger ? "pressable inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-danger px-4 text-[14px] font-semibold text-white disabled:opacity-50" : `${btnPrimary} flex-1`}`}>{submitLabel}</button>
        <button onClick={onCancel} className={btnGhost}>Annuler</button>
      </div>
    </div>
  );
}

export function SearchBar({ placeholder, onSearch }: { placeholder: string; onSearch: (v: string) => void }) {
  const [v, setV] = useState("");
  return (
    <form className="mb-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); onSearch(v.trim()); }}>
      <input className={inputCls} placeholder={placeholder} value={v} onChange={(e) => setV(e.target.value)} />
      <button className={btnPrimary}>Chercher</button>
    </form>
  );
}
