import { useEffect, useState } from "react";
import { Sparkles, Wand2, X } from "lucide-react";
import { apiFetch } from "@/lib/api/client";
import { getLang } from "@/i18n";

type Draft = { pourquoi: string[]; blocks: any[] };

/** Une ligne lisible par bloc, pour l'écriture animée. */
function outline(blocks: any[]): string {
  const clean = (s: string) => new DOMParser().parseFromString(s ?? "", "text/html").body.textContent ?? "";
  return blocks.map((k) => {
    if (k.type === "list") return k.items.map((i: any) => `✓ ${clean(i.text)}`).join("\n");
    if (k.type === "table") return k.rows.map((r: string[]) => r.map(clean).join("  |  ")).join("\n");
    if (k.type === "buttons") return `[ ${k.buttons[0]?.label} ]`;
    if (k.type === "details") return `${k.title} ▾`;
    return clean(k.text);
  }).filter(Boolean).join("\n\n");
}

export function AiAssist({ current, onUse, onClose }: { current: string; onUse: (blocks: any[]) => void; onClose: () => void }) {
  const en = getLang() === "en";
  const L = (fr: string, english: string) => (en ? english : fr);
  const [brief, setBrief] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [typed, setTyped] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const full = draft ? outline(draft.blocks) : "";
  const done = !!draft && typed >= full.length;

  useEffect(() => {
    if (!draft || done) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setTyped(still ? full.length : typed + 3), 16);
    return () => window.clearTimeout(timer);
  }, [draft, typed, done, full.length]);

  const generate = async () => {
    setBusy(true);
    setError("");
    setDraft(null);
    setTyped(0);
    try {
      setDraft(await apiFetch<Draft>("/advertiser/ai/compose", { method: "POST", json: { brief, current: current.slice(0, 4500), lang: en ? "en" : "fr" }, timeoutMs: 70000 }));
    } catch (e) {
      setError(e instanceof Error ? e.message : L("Échec", "Failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="absolute inset-x-0 bottom-0 z-10 max-h-[85%] overflow-y-auto rounded-t-3xl border-t border-primary/40 bg-surface p-4 shadow-2xl animate-in slide-in-from-bottom duration-300">
      <div className="mb-3 flex items-center gap-2">
        <span className="rounded-xl bg-linear-to-br from-sky-500 to-fuchsia-500 p-2 text-white"><Sparkles className={`h-5 w-5 ${busy ? "animate-spin" : ""}`} /></span>
        <b className="mr-auto">AdsKinz AI</b>
        <button type="button" aria-label={L("Fermer", "Close")} className="p-2" onClick={onClose}><X className="h-5 w-5" /></button>
      </div>
      <textarea className="min-h-24 w-full rounded-2xl border border-border bg-background p-3 text-[14px] outline-hidden focus:border-primary" value={brief} maxLength={1500} onChange={(e) => setBrief(e.target.value)}
        placeholder={L("Que veux-tu promouvoir ? Pour qui ? Quel est son avantage ?", "What do you promote? For whom? Why is it good?")} />
      <button type="button" disabled={busy || brief.trim().length < 5} onClick={generate} className="mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-linear-to-r from-sky-500 to-fuchsia-500 font-bold text-white disabled:opacity-40">
        <Wand2 className="h-5 w-5" />{busy ? L("Je réfléchis à ta pub...", "Designing your ad...") : draft ? L("Proposer autre chose", "Try another") : L("Créer ma publication", "Create my post")}
      </button>
      {busy && <div className="mt-3 space-y-2">{["w-3/4", "w-full", "w-2/3"].map((w) => <div key={w} className={`h-3 animate-pulse rounded-full bg-primary/25 ${w}`} />)}</div>}
      {error && <p role="alert" className="mt-3 text-[13px] text-danger">{error}</p>}
      {draft && (
        <div className="mt-3 space-y-3">
          <div className="whitespace-pre-line rounded-2xl bg-background p-4 text-[14px]">{full.slice(0, typed)}{!done && <span className="animate-pulse text-primary">▍</span>}</div>
          {done && (
            <>
              <div className="rounded-2xl border border-primary/30 p-3 text-[13px] animate-in fade-in">
                <p className="mb-1 font-semibold text-primary">{L("Pourquoi ces choix", "Why these choices")}</p>
                <ul className="list-inside list-disc space-y-1">{draft.pourquoi.map((w) => <li key={w}>{w}</li>)}</ul>
              </div>
              <button type="button" onClick={() => onUse(draft.blocks)} className="min-h-12 w-full rounded-2xl bg-primary font-bold text-white">{L("Mettre dans l'éditeur", "Put it in the editor")}</button>
              <p className="text-[11px] text-subtle">{L("Tu pourras tout modifier, et annuler avec la flèche.", "You can edit everything, and undo with the arrow.")}</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
