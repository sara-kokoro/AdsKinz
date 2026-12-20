import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/lib/api/endpoints";
import { useApiMutation } from "@/hooks/use-api";
import { PageHeader, btnGhost } from "@/components/app/PageHeader";
import { Empty, Q, card } from "@/components/app/Q";
import { Field, InlineForm, Pill, SearchBar, Tabs, when } from "@/components/admin/ui";
import { fmtInt, fmtUsd } from "@/lib/format";
import type { AdminUser } from "@/lib/api/admin-types";

export const Route = createFileRoute("/admin/utilisateurs")({ component: Users });

function Users() {
  const [role, setRole] = useState<"advertiser" | "publisher">("advertiser");
  const [search, setSearch] = useState("");
  const q = useQuery({ queryKey: ["admin", "users", role, search], queryFn: () => api.admin.users({ role, search }) });
  return (
    <>
      <PageHeader title="Utilisateurs" subtitle="Comptes annonceurs et éditeurs" />
      <Tabs value={role} onChange={setRole} items={[{ id: "advertiser", label: "Annonceurs" }, { id: "publisher", label: "Éditeurs" }]} />
      <SearchBar placeholder="Email ou nom" onSearch={setSearch} />
      <Q q={q}>
        {(d) =>
          d.items.length === 0 ? <Empty text="Aucun compte trouvé." /> : (
            <div className="space-y-3">
              <p className="text-[12px] text-subtle">{fmtInt(d.total)} compte{d.total > 1 ? "s" : ""}</p>
              {d.items.map((u) => <UserCard key={u.id} u={u} />)}
            </div>
          )
        }
      </Q>
    </>
  );
}

function UserCard({ u }: { u: AdminUser }) {
  const [open, setOpen] = useState(false);
  const block = useApiMutation((reason: string) => api.admin.blockAccount(u.role, u.id, { blocked: !u.isBlocked, reason }), {
    invalidate: [["admin"]], success: u.isBlocked ? "Compte débloqué" : "Compte bloqué", onSuccess: () => setOpen(false),
  });
  return (
    <div className={card}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[16px] font-bold">{u.displayName ?? u.email ?? "Sans nom"}</p>
          <p className="truncate text-[12px] text-subtle">{u.email ?? (u.telegramUsername ? `@${u.telegramUsername}` : "—")}</p>
        </div>
        {u.isBlocked ? <Pill tone="bad">Bloqué</Pill> : <Pill tone="ok">Actif</Pill>}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-3">
        <Field label="Solde" value={fmtUsd(u.balance)} />
        <Field label={u.role === "publisher" ? "Gains cumulés" : "Dépenses cumulées"} value={fmtUsd(u.lifetimeValue)} />
        <Field label="Inscrit" value={when(u.createdAt)} />
      </div>
      {u.isBlocked && u.blockedReason && <p className="mt-3 text-[12px] text-danger">Motif : {u.blockedReason}</p>}
      {open ? (
        <InlineForm danger={!u.isBlocked} placeholder="Motif (obligatoire)" submitLabel={u.isBlocked ? "Débloquer" : "Bloquer le compte"} busy={block.isPending} onSubmit={(v) => block.mutate(v)} onCancel={() => setOpen(false)} />
      ) : (
        <button onClick={() => setOpen(true)} className={`${btnGhost} mt-4 w-full`}>{u.isBlocked ? "Débloquer" : "Bloquer"}</button>
      )}
    </div>
  );
}
