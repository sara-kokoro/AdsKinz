import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Radio, Smartphone, Users } from "lucide-react";
import { q } from "@/hooks/use-api";
import { PageHeader, btnGhost, btnPrimary } from "@/components/app/PageHeader";
import { Q, Empty, card } from "@/components/app/Q";
import { StatusBadge } from "@/components/app/StatusBadge";
import { fmtInt, fmtUsd } from "@/lib/format";
import { seo } from "@/components/public/PublicShell";

export const Route = createFileRoute("/app/gere/")({
  head: () => seo("Mes supports — AdsKinz", "Gère tes chaînes Telegram et Mini Apps monétisées avec AdsKinz."),
  component: List,
});

function List() {
  const [tab, setTab] = useState<"channels" | "apps">("channels");
  const chans = useQuery(q.channels);
  const apps = useQuery(q.miniapps);
  const addTo = tab === "channels" ? "/app/gere/chaine/nouvelle" : "/app/gere/miniapp/nouvelle";
  return (
    <div className="mx-auto max-w-5xl animate-fade-in-up">
      <PageHeader eyebrow="Monétisation" title="Mes supports" subtitle="Tes chaînes et Mini Apps réunies dans un même studio." action={<Link to={addTo} className={btnPrimary}><Plus className="h-4 w-4" /><span className="hidden sm:inline">Ajouter</span></Link>} />
      <div className="mb-6 grid grid-cols-2 rounded-2xl border border-border bg-surface p-1.5">
        <button onClick={() => setTab("channels")} className={`flex min-h-11 items-center justify-center gap-2 rounded-xl text-[13px] font-semibold ${tab === "channels" ? "gradient-brand text-primary-foreground" : "text-muted-foreground"}`}><Radio className="h-4 w-4" />Chaînes <span className="num opacity-70">{chans.data?.length ?? "…"}</span></button>
        <button onClick={() => setTab("apps")} className={`flex min-h-11 items-center justify-center gap-2 rounded-xl text-[13px] font-semibold ${tab === "apps" ? "gradient-brand text-primary-foreground" : "text-muted-foreground"}`}><Smartphone className="h-4 w-4" />Mini Apps <span className="num opacity-70">{apps.data?.length ?? "…"}</span></button>
      </div>
      {tab === "channels" ? <Q q={chans} empty={<Empty text="Tu n'as pas encore de chaîne. Il te faut 500 abonnés, un lien public et @adskinzbot administrateur." action={<Link to="/app/gere/chaine/nouvelle" className={btnPrimary}><Plus className="h-4 w-4" />Ajouter ma première chaîne</Link>} />}>{(cs) => <div className="grid gap-4 md:grid-cols-2">{cs.map((c) => <Link key={c.id} to="/app/gere/chaine/$channelId" params={{ channelId: c.id }} className={`${card} card-hover pressable block`}>
        <div className="flex items-start gap-3"><span className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl gradient-brand font-display text-[20px] font-bold text-primary-foreground">{c.title.charAt(0)}</span><div className="min-w-0 flex-1"><p className="truncate text-[16px] font-semibold">{c.title}</p><p className="mt-1 flex items-center gap-1 text-[12px] text-subtle"><Users className="h-3.5 w-3.5" />{fmtInt(c.subscribers)} abonnés</p></div><StatusBadge status={c.status} /></div>
        <div className="mt-5 grid grid-cols-3 gap-2 border-t border-border pt-4"><div><p className="text-[10px] uppercase text-subtle">Gagné</p><p className="num mt-1 text-[14px] font-bold text-success">{fmtUsd(c.earned)}</p></div><div><p className="text-[10px] uppercase text-subtle">Vues</p><p className="num mt-1 text-[14px] font-bold">{fmtInt(c.views)}</p></div><div><p className="text-[10px] uppercase text-subtle">Pubs / jour</p><p className="num mt-1 text-[14px] font-bold">{c.adsPerDay}</p></div></div>
      </Link>)}</div>}</Q> : <Q q={apps} empty={<Empty text="Monétise ta Mini App avec des interstitiels via le SDK Kinz-ID." action={<Link to="/app/gere/miniapp/nouvelle" className={btnPrimary}><Plus className="h-4 w-4" />Ajouter une Mini App</Link>} />}>{(ms) => <div className="grid gap-4 md:grid-cols-2">{ms.map((m) => <Link key={m.id} to="/app/gere/miniapp/$miniAppId" params={{ miniAppId: m.id }} className={`${card} card-hover pressable block`}><div className="flex items-start gap-3"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-magenta/15 text-magenta"><Smartphone className="h-5 w-5" /></span><div className="min-w-0 flex-1"><p className="truncate font-semibold">{m.name}</p><p className="mt-1 truncate text-[11px] text-subtle">{m.url}</p></div><StatusBadge status={m.status} /></div><div className="mt-5 flex justify-between border-t border-border pt-4 text-[12px]"><span className="num text-subtle">{fmtInt(m.impressions)} vues</span><span className="num font-bold text-success">{fmtUsd(m.earned)}</span></div></Link>)}</div>}</Q>}
      <div className="mt-6 flex flex-col items-start justify-between gap-3 rounded-3xl border border-border bg-surface/50 p-4 text-[12px] text-subtle sm:flex-row sm:items-center"><span>La diffusion commence après validation de ton support.</span><Link to="/docs/sdk" className={btnGhost}>Documentation Kinz-ID</Link></div>
    </div>
  );
}
