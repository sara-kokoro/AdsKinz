import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BarChart3, Copy, Globe, Image, ImagePlus, PenLine, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { AiAnalysis } from "@/components/app/AiAnalysis";
import { RichEditor } from "@/components/app/RichEditor";
import { PageHeader, Section, btnGhost, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { card } from "@/components/app/Q";
import { apiFetch } from "@/lib/api/client";
import { api } from "@/lib/api/endpoints";
import { getLang } from "@/i18n";

export const Route = createFileRoute("/app/ia")({ component: Studio });

type Proposal = { titre: string; texte: string };
type Result = { conseils?: string[]; propositions: Proposal[] };
type Overview = {
  plan: "standard" | "pro"; eligible: boolean; min_budget: number;
  quotas: Record<string, { limit: number; used: number }>;
  history: { id: string; at: string; result: Result }[];
};

function Studio() {
  const en = getLang() === "en";
  const L = (fr: string, english: string) => (en ? english : fr);
  const client = useQueryClient();
  const overview = useQuery({ queryKey: ["ai"], queryFn: () => apiFetch<Overview>("/advertiser/ai/overview") });
  const campaigns = useQuery({ queryKey: ["campaigns"], queryFn: () => api.campaigns.list() });
  const list: any[] = (campaigns.data as any)?.items ?? [];
  const [text, setText] = useState("");
  const [details, setDetails] = useState("");
  const [format, setFormat] = useState("normal");
  const [length, setLength] = useState("short");
  const [tone, setTone] = useState("naturel");
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState("");
  const [campaignId, setCampaignId] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const data = overview.data;
  const campaign = list.find((c) => c.id === campaignId);

  const run = async (action: "improve" | "variants") => {
    setBusy(action);
    try {
      setResult(await apiFetch<Result>("/advertiser/ai/write", { method: "POST", json: { action, text, details, format, length, tone }, timeoutMs: 70000 }));
      await client.invalidateQueries({ queryKey: ["ai"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : L("Échec", "Failed"));
    } finally {
      setBusy("");
    }
  };

  const tools = [
    { icon: PenLine, name: L("Rédacteur", "Copywriter"), target: "writer", ready: true, color: "from-sky-500/30" },
    { icon: Image, name: L("Analyse d'image", "Image analysis"), target: "analysis", ready: true, color: "from-emerald-500/30" },
    { icon: ImagePlus, name: L("Affiches", "Posters"), color: "from-fuchsia-500/30" },
    { icon: BarChart3, name: L("Analyse de campagne", "Campaign analysis"), target: "analysis", ready: true, color: "from-orange-500/30" },
    { icon: Globe, name: L("Recherche web", "Web research"), color: "from-cyan-500/30" },
  ];
  const select = (value: string, set: (v: string) => void, label: string, options: [string, string][]) => (
    <label className="block text-[12px] font-semibold">{label}
      <select className={`${inputCls} mt-1`} value={value} onChange={(e) => set(e.target.value)}>
        {options.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
      </select>
    </label>
  );

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader title="AdsKinz AI" backTo="/app" />
      <div className="rounded-3xl border border-primary/30 bg-linear-to-br from-primary/25 via-fuchsia-500/15 to-transparent p-5">
        <Sparkles className="h-7 w-7 text-primary" />
        <p className="mt-2 text-[20px] font-bold">{L("Crée de meilleures publicités", "Create better ads")}</p>
        {data && <p className="mt-1 text-[13px] text-subtle">{data.plan === "pro" ? "Pro" : "Standard"}</p>}
        {data && Object.entries(data.quotas).map(([key, q]) => (
          <div key={key} className="mt-3">
            <div className="flex justify-between text-[12px]"><span>{({ improve: L("Améliorations", "Improvements"), variants: L("Variantes", "Variants"), image: L("Analyses d'image", "Image analyses"), campaign: L("Analyses de campagne", "Campaign analyses") } as Record<string, string>)[key] ?? key}</span><span className="num">{Math.max(q.limit - q.used, 0)} / {q.limit}</span></div>
            <div className="mt-1 h-1.5 rounded-full bg-background"><div className="h-1.5 rounded-full bg-primary" style={{ width: `${Math.max(100 - (q.used / q.limit) * 100, 0)}%` }} /></div>
          </div>
        ))}
      </div>
      {overview.isError && <p className="text-[13px] text-warning">{(overview.error as Error).message}</p>}
      {data && !data.eligible && <p className={`${card} text-[13px] text-warning`}>{L(`Il faut une campagne avec au moins ${data.min_budget} $ de budget disponible. Cet argent sert à diffuser ta pub, pas à payer l'IA.`, `You need a campaign with at least $${data.min_budget} of available budget. That money runs your ad, it does not pay for the AI.`)}</p>}

      <div className="grid grid-cols-2 gap-3">
        {tools.map((tool) => (
          <button type="button" key={tool.name} disabled={!tool.ready} onClick={() => document.getElementById(tool.target ?? "")?.scrollIntoView({ behavior: "smooth" })} className={`pressable text-left rounded-2xl border border-border bg-linear-to-br ${tool.color} to-transparent p-4 ${tool.ready ? "" : "opacity-60"}`}>
            <tool.icon className="h-6 w-6" />
            <p className="mt-2 text-[14px] font-semibold">{tool.name}</p>
            {!tool.ready && <p className="text-[11px] text-subtle">{L("Bientôt", "Coming soon")}</p>}
          </button>
        ))}
      </div>

      <div id="writer" />
      <Section title={L("Rédacteur publicitaire", "Ad copywriter")}>
        <div className={`${card} space-y-3`}>
          <textarea className={`${inputCls} min-h-32 py-3`} value={text} maxLength={4500} onChange={(e) => setText(e.target.value)} placeholder={L("Colle ton texte ou décris ton offre", "Paste your text or describe your offer")} />
          <input className={inputCls} value={details} maxLength={600} onChange={(e) => setDetails(e.target.value)} placeholder={L("Marque, public visé, produit (facultatif)", "Brand, audience, product (optional)")} />
          <div className="grid grid-cols-3 gap-2">
            {select(format, setFormat, "Format", [["normal", "Normal"], ["rich", L("Riche", "Rich")]])}
            {select(length, setLength, L("Longueur", "Length"), [["short", L("Court", "Short")], ["medium", L("Moyen", "Medium")], ["long", "Long"]])}
            {select(tone, setTone, L("Ton", "Tone"), [["naturel", L("Naturel", "Natural")], ["professionnel", L("Pro", "Formal")], ["convaincant", L("Vendeur", "Salesy")], ["urgent", "Urgent"], ["premium", "Premium"]])}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(["improve", "variants"] as const).map((action) => (
              <button key={action} type="button" className={action === "improve" ? btnPrimary : btnGhost} disabled={!!busy || text.trim().length < 10 || !data?.eligible} onClick={() => run(action)}>
                {busy === action ? "..." : action === "improve" ? L("Améliorer", "Improve") : L("3 variantes", "3 variants")}
              </button>
            ))}
          </div>
        </div>
      </Section>

      {result && (
        <Section title={L("Propositions", "Suggestions")}>
          {!!result.conseils?.length && <ul className={`${card} mb-3 list-inside list-disc text-[13px]`}>{result.conseils.map((c) => <li key={c}>{c}</li>)}</ul>}
          <select className={`${inputCls} mb-3`} value={campaignId} onChange={(e) => setCampaignId(e.target.value)} aria-label={L("Campagne", "Campaign")}>
            <option value="">{L("Choisis la campagne pour l'éditeur", "Pick a campaign for the editor")}</option>
            {list.filter((c) => c.status !== "rejected").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {result.propositions.map((p, i) => (
            <div key={i} className={`${card} mb-3 space-y-3`}>
              <p className="text-[13px] font-semibold text-primary">{p.titre}</p>
              <p className="whitespace-pre-line text-[14px]">{p.texte}</p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className={btnGhost} onClick={() => navigator.clipboard.writeText(p.texte).then(() => toast.success(L("Copié", "Copied")))}><Copy className="h-4 w-4" />{L("Copier", "Copy")}</button>
                <button type="button" className={btnPrimary} disabled={!campaign} onClick={() => setEditing(p.texte)}>{L("Ouvrir dans l'éditeur", "Open in editor")}</button>
              </div>
            </div>
          ))}
        </Section>
      )}

      <div id="analysis" />
      {data && <AiAnalysis campaigns={list} pro={data.plan === "pro"} onDone={() => client.invalidateQueries({ queryKey: ["ai"] })} />}

      {!!data?.history.length && (
        <Section title={L("Historique", "History")}>
          {data.history.map((h) => (
            <button key={h.id} type="button" className={`${card} mb-2 block w-full text-left`} onClick={() => setResult(h.result)}>
              <span className="block truncate text-[13px] font-semibold">{h.result.propositions[0]?.texte}</span>
              <span className="text-[11px] text-subtle">{new Date(h.at).toLocaleString(en ? "en" : "fr")}</span>
            </button>
          ))}
        </Section>
      )}

      {editing !== null && campaign && (
        <RichEditor campaignId={campaign.id} creativeId={null} fallbackUrl={campaign.destinationUrl ?? ""}
          legacy={{ copy: editing, buttonLabel: L("Découvrir", "Discover"), destinationUrl: campaign.destinationUrl, imageUrl: null }}
          onClose={() => setEditing(null)} />
      )}
    </div>
  );
}
