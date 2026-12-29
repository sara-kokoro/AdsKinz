import { useEffect, useRef, useState } from "react";
import { ChevronDown, Sparkles, Wand2, X } from "lucide-react";
import { apiFetch } from "@/lib/api/client";
import { getLang } from "@/i18n";

type Draft = { pourquoi: string[]; variantes: { nom: string; blocks: any[] }[]; lu: boolean; lien: string };
const clean = (s: string) => new DOMParser().parseFromString(s ?? "", "text/html").body.textContent ?? "";
const COLORS: Record<string, string> = { blue: "bg-sky-500", green: "bg-emerald-500", red: "bg-red-500" };

/** Aperçu d'une version ; `left` limite les caractères pour l'écriture animée. */
function Preview({ blocks, left, media }: { blocks: any[]; left: number; media: any[] }) {
  let budget = left;
  const take = (s: string) => { const t = clean(s).slice(0, Math.max(budget, 0)); budget -= clean(s).length; return t; };
  const draw = (k: any, i: number): React.ReactNode => {
    if (budget <= 0) return null;
    switch (k.type) {
      case "media": { const m = media[k.n]; return m?.url ? <figure key={i}>{m.type === "video" ? <video src={m.url} className="w-full rounded-lg" /> : <img src={m.url} alt="" className="w-full rounded-lg" />}<figcaption className="text-[12px] italic text-subtle">{take(k.caption ?? "")}</figcaption></figure> : null; }
      case "heading": return <p key={i} className="text-[18px] font-bold">{take(k.text)}</p>;
      case "quote": return <div key={i} className="space-y-2 border-l-4 border-primary pl-3">{k.blocks ? k.blocks.map(draw) : <p>{take(k.text)}</p>}</div>;
      case "pullquote": return <p key={i} className="text-center text-[18px] italic">{take(k.text)}</p>;
      case "footer": return <p key={i} className="text-[11px] text-subtle">{take(k.text)}</p>;
      case "code": return <p key={i} className="rounded-lg bg-surface p-2 font-mono text-[12px]">{take(k.text)}</p>;
      case "list": return <ul key={i}>{k.items.map((x: any, n: number) => <li key={n}>{k.style === "number" ? `${n + 1}.` : k.style === "check" ? "✓" : "•"} {take(x.text)}</li>)}</ul>;
      case "table": return <table key={i} className="w-full"><tbody>{k.rows.map((r: string[], n: number) => <tr key={n}>{r.map((c, m) => <td key={m} className="border border-border p-2">{take(c)}</td>)}</tr>)}</tbody></table>;
      case "details": return <p key={i} className="rounded-lg border border-border p-2 font-semibold">▸ {take(k.title)}</p>;
      case "divider": return <hr key={i} className="border-border" />;
      case "buttons": return <div key={i} className="flex gap-2 animate-in zoom-in">{k.buttons.map((b: any, n: number) => <span key={n} className={`flex-1 rounded-xl py-2 text-center font-bold text-white ${COLORS[b.color] ?? COLORS.blue}`}>{b.label}</span>)}</div>;
      default: return <p key={i}>{take(k.text)}</p>;
    }
  };
  return <div className="space-y-2 rounded-2xl bg-background p-4 text-[14px]">{blocks.map(draw)}</div>;
}

export function AiAssist({ current, link, brief: initial, onUse, onClose }: { current: any[]; link: string; brief?: string; onUse: (blocks: any[]) => void; onClose: () => void }) {
  const en = getLang() === "en";
  const L = (fr: string, english: string) => (en ? english : fr);
  const [brief, setBrief] = useState(initial ?? "");
  const [length, setLength] = useState("short");
  const [goal, setGoal] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [pick, setPick] = useState(0);
  const [typed, setTyped] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const started = useRef(false);

  useEffect(() => {
    if (!draft || typed > 1500) return;
    const timer = window.setTimeout(() => setTyped(typed + 4), 16);
    return () => window.clearTimeout(timer);
  }, [draft, typed]);

  const media = current.filter((k) => ["image", "video"].includes(k.type) && k.url);
  const generate = async (text = brief) => {
    setBusy(true);
    setError("");
    setDraft(null);
    setTyped(0);
    setPick(0);
    try {
      setDraft(await apiFetch<Draft>("/advertiser/ai/compose", { method: "POST", json: { brief: text.slice(0, 1500), current: JSON.stringify([...current.filter((k) => !["image", "video"].includes(k.type)).map(({ _k, ...k }) => k), ...media.map((m, n) => ({ type: "media", n, kind: m.type }))]).slice(0, 6000), link, length, goal, lang: en ? "en" : "fr" }, timeoutMs: 90000 }));
    } catch (e) {
      setError(e instanceof Error ? e.message : L("Échec", "Failed"));
    } finally {
      setBusy(false);
    }
  };
  // Venu d'une analyse : l'IA applique les recommandations sans rien demander de plus.
  useEffect(() => {
    if (initial && !started.current) { started.current = true; generate(initial); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const chip = (value: string, on: boolean, set: () => void) => (
    <button key={value} type="button" onClick={set} className={`min-h-10 shrink-0 rounded-full border px-4 text-[13px] font-semibold transition ${on ? "border-primary bg-primary/20" : "border-border"}`}>{value}</button>
  );
  const choose = () => {
    if (!draft) return;
    const used = new Set<number>();
    const place = (list: any[]): any[] => list.flatMap((k) => {
      if (k.type === "media") {
        const m = media[k.n];
        if (!m || used.has(k.n)) return [];
        used.add(k.n);
        const { _k, ...rest } = m;
        return [{ ...rest, caption: k.caption ?? rest.caption }];
      }
      return [k.blocks && k.type === "quote" ? { ...k, blocks: place(k.blocks) } : k];
    });
    const next = place(draft.variantes[pick].blocks);
    // Aucune image de l'annonceur n'est perdue : les oubliées vont en tête.
    const left = media.filter((_, n) => !used.has(n)).map(({ _k, ...m }) => m);
    const card = next[0]?.type === "quote" && next[0].blocks;
    onUse(card ? [{ ...next[0], blocks: [...left, ...next[0].blocks] }] : [...left, ...next]);
  };

  return (
    <div className="absolute inset-x-0 bottom-0 z-10 max-h-[90%] space-y-3 overflow-y-auto rounded-t-3xl border-t border-primary/40 bg-surface p-4 shadow-2xl animate-in slide-in-from-bottom duration-300">
      <div className="flex items-center gap-2">
        <span className="rounded-xl bg-linear-to-br from-sky-500 to-fuchsia-500 p-2 text-white"><Sparkles className={`h-5 w-5 ${busy ? "animate-spin" : ""}`} /></span>
        <b className="mr-auto">AdsKinz AI</b>
        <button type="button" aria-label={L("Fermer", "Close")} className="p-2" onClick={onClose}><X className="h-5 w-5" /></button>
      </div>
      <textarea className="min-h-20 w-full rounded-2xl border border-border bg-background p-3 text-[14px] outline-hidden focus:border-primary" value={brief} maxLength={1500} onChange={(e) => setBrief(e.target.value)} placeholder={L("Que veux-tu promouvoir ? Ajoute ton lien, je le lirai.", "What do you promote? Add your link, I will read it.")} />
      <div className="flex gap-2 overflow-x-auto">{([["short", L("Courte", "Short")], ["medium", L("Moyenne", "Medium")], ["long", L("Longue", "Long")]] as const).map(([v, name]) => chip(name, length === v, () => setLength(v)))}</div>
      <div className="flex gap-2 overflow-x-auto">{[L("Des visiteurs", "Visitors"), L("Des abonnés", "Subscribers"), L("Des ventes", "Sales"), L("Des téléchargements", "Downloads")].map((g) => chip(g, goal === g, () => setGoal(goal === g ? "" : g)))}</div>
      <button type="button" disabled={busy || brief.trim().length < 5} onClick={() => generate()} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-linear-to-r from-sky-500 to-fuchsia-500 font-bold text-white disabled:opacity-40">
        <Wand2 className="h-5 w-5" />{busy ? L("Je lis ton lien et je compose...", "Reading your link and writing...") : L("Créer 3 versions", "Create 3 versions")}
      </button>
      {busy && ["w-3/4", "w-full", "w-2/3"].map((w) => <div key={w} className={`h-3 animate-pulse rounded-full bg-primary/25 ${w}`} />)}
      {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
      {draft && (
        <>
          {draft.lien && <p className="text-[12px] text-subtle">{draft.lu ? L("Page lue : ", "Page read: ") : L("Page illisible : ", "Page unreadable: ")}{draft.lien}</p>}
          <div className="flex gap-2 overflow-x-auto">{draft.variantes.map((v, i) => chip(v.nom || `${i + 1}`, pick === i, () => { setPick(i); setTyped(0); }))}</div>
          <Preview key={pick} blocks={draft.variantes[pick].blocks} left={typed} media={media} />
          <button type="button" onClick={choose} className="min-h-12 w-full rounded-2xl bg-primary font-bold text-white">{L("Appliquer cette version", "Apply this version")}</button>
          <details className="rounded-2xl border border-border p-3 text-[13px]"><summary className="flex items-center gap-1 font-semibold"><ChevronDown className="h-4 w-4" />{L("Pourquoi", "Why")}</summary><ul className="mt-2 list-inside list-disc">{draft.pourquoi.map((w) => <li key={w}>{w}</li>)}</ul></details>
        </>
      )}
    </div>
  );
}
