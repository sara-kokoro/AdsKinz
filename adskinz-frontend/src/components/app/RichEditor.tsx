import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { btnGhost, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { apiFetch } from "@/lib/api/client";

type Block = Record<string, any>;
const area = inputCls.replace("h-12", "min-h-20 py-2.5");
const NAMES: Record<string, string> = {
  heading: "Titre", paragraph: "Paragraphe", quote: "Citation", pullquote: "Citation centrée",
  list: "Liste", table: "Tableau", details: "Bloc repliable", divider: "Séparateur", footer: "Pied",
  code: "Code", math: "Formule", anchor: "Ancre", image: "Image", video: "Vidéo ou GIF",
  audio: "Audio ou vocal", document: "Document", map: "Carte", collage: "Collage",
  slideshow: "Diaporama", buttons: "Boutons",
};

const make = (type: string): Block => ({
  type,
  ...(type === "list" ? { style: "bullet", items: [] } : {}),
  ...(type === "table" ? { rows: [] } : {}),
  ...(type === "details" ? { title: "En savoir plus", blocks: [] } : {}),
  ...(type === "collage" || type === "slideshow" ? { media: [] } : {}),
  ...(type === "buttons" ? { align: "", buttons: [{ label: "Découvrir", color: "blue", kind: "url", url: "" }] } : {}),
});
const b = (type: string, extra: Block = {}): Block => ({ ...make(type), ...extra });
const items = (style: string) => b("list", { style, items: [{ text: "Premier avantage", checked: true }] });
const TEMPLATES: Record<string, () => Block[]> = {
  Carte: () => [b("image"), b("paragraph", { text: "<b>Publicité</b>" }), b("heading", { text: "Nom de ta marque" }), b("paragraph", { text: "Ta description" }), b("divider"), b("buttons")],
  Titre: () => [b("heading", { level: 2, text: "Ton titre" }), b("image"), items("bullet"), b("buttons")],
  Tableau: () => [b("image"), b("heading", { text: "Ton titre" }), b("table", { rows: [["Avantage 1"], ["Avantage 2"]] }), b("details", { blocks: [b("paragraph", { text: "Les détails" })] }), b("buttons")],
  Liste: () => [b("heading", { text: "Nom de ta marque" }), b("image"), b("paragraph", { text: "Ta description" }), items("check"), b("buttons")],
  Citation: () => [b("image"), b("heading", { text: "Ton titre" }), b("quote", { text: "Ton argument fort" }), b("buttons")],
  "Page vide": () => [],
};
const plain = (s: unknown) => String(s ?? "").replace(/<[^>]*>/g, "");
const lines = (v: string) => v.split("\n");

export function RichEditor({ campaignId, creativeId }: { campaignId: string; creativeId: string }) {
  const base = `/advertiser/campaigns/${campaignId}/creatives/${creativeId}`;
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [card, setCard] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const focused = useRef<{ el: HTMLTextAreaElement; set: (v: string) => void } | null>(null);

  useEffect(() => {
    apiFetch<{ blocks: Block[] | null }>(`${base}/blocks`).then((r) => {
      const wrapped = r.blocks?.[0]?.type === "quote" && r.blocks[0].blocks;
      setCard(Boolean(wrapped));
      setBlocks(wrapped ? wrapped : (r.blocks ?? []));
    }).catch((e) => setMsg(e.message));
  }, [base]);

  const patch = (i: number, p: Block) => setBlocks((all) => all.map((x, n) => (n === i ? { ...x, ...p } : x)));
  const move = (i: number, d: number) => setBlocks((all) => {
    const next = [...all];
    const [x] = next.splice(i, 1);
    next.splice(i + d, 0, x);
    return next;
  });
  const format = (tag: string) => {
    const f = focused.current;
    if (!f) return;
    const { value, selectionStart: s, selectionEnd: e } = f.el;
    const open = tag === "a" ? `a href="${window.prompt("Adresse du lien (https://)") ?? ""}"` : tag;
    f.set(`${value.slice(0, s)}<${open}>${value.slice(s, e)}</${tag}>${value.slice(e)}`);
  };
  const payload = () => ({ blocks: card ? [{ type: "quote", blocks }] : blocks });
  const send = async (path: string, method: "PUT" | "POST", done: string) => {
    setBusy(true);
    setMsg("Vérification auprès de Telegram...");
    try {
      await apiFetch(`${base}/${path}`, { method, json: payload(), timeoutMs: 60000 });
      setMsg(done);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Échec");
    } finally {
      setBusy(false);
    }
  };

  const text = (value: string, set: (v: string) => void, hint: string) => (
    <textarea className={area} value={value} placeholder={hint}
      onFocus={(e) => (focused.current = { el: e.currentTarget, set })} onChange={(e) => set(e.target.value)} />
  );
  const input = (value: unknown, set: (v: string) => void, hint: string) => (
    <input className={inputCls} value={String(value ?? "")} placeholder={hint} onChange={(e) => set(e.target.value)} />
  );

  const fields = (k: Block, i: number) => {
    switch (k.type) {
      case "divider":
        return null;
      case "anchor":
        return input(k.name, (name) => patch(i, { name }), "Nom de l'ancre");
      case "list":
        return (<>
          <select className={inputCls} value={k.style} onChange={(e) => patch(i, { style: e.target.value })}>
            <option value="bullet">À puces</option><option value="number">Numérotée</option><option value="check">Cochée</option>
          </select>
          {text(k.items.map((x: Block) => x.text).join("\n"), (v) => patch(i, { items: lines(v).map((t) => ({ text: t, checked: true })) }), "Une ligne par élément")}
        </>);
      case "table":
        return text(k.rows.map((r: string[]) => r.join(" | ")).join("\n"), (v) => patch(i, { rows: lines(v).map((r) => r.split("|").map((c) => c.trim())) }), "Une ligne par rangée, colonnes séparées par |");
      case "details":
        return (<>
          {input(k.title, (title) => patch(i, { title }), "Titre du bloc")}
          {text(k.blocks[0]?.text ?? "", (v) => patch(i, { blocks: [{ type: "paragraph", text: v }] }), "Contenu replié")}
        </>);
      case "collage":
      case "slideshow":
        return text(k.media.map((m: Block) => m.url).join("\n"), (v) => patch(i, { media: lines(v).map((url) => ({ type: /\.(mp4|gif)$/i.test(url) ? "video" : "image", url })) }), "Une adresse de média par ligne");
      case "map":
        return (<>{input(k.lat, (lat) => patch(i, { lat }), "Latitude")}{input(k.long, (long) => patch(i, { long }), "Longitude")}</>);
      case "image": case "video": case "audio": case "document":
        return (<>{input(k.url, (url) => patch(i, { url }), "Adresse https://")}{input(k.caption, (caption) => patch(i, { caption }), "Légende (facultative)")}</>);
      case "buttons": {
        const set = (n: number, p: Block) => patch(i, { buttons: k.buttons.map((x: Block, m: number) => (m === n ? { ...x, ...p } : x)) });
        return (<>
          {k.buttons.map((x: Block, n: number) => (
            <div key={n} className="space-y-2">
              {input(x.label, (label) => set(n, { label }), "Nom du bouton")}
              <select className={inputCls} value={x.kind} onChange={(e) => set(n, { kind: e.target.value })}>
                <option value="url">Ouvre un lien</option><option value="copy">Copie un texte</option>
              </select>
              {x.kind === "copy" ? input(x.text, (t) => set(n, { text: t }), "Texte à copier") : input(x.url, (url) => set(n, { url }), "https://")}
              <div className="flex gap-3">
                {[["blue", "bg-sky-500"], ["green", "bg-emerald-500"], ["red", "bg-red-500"]].map(([c, bg]) => (
                  <button key={c} type="button" aria-label={c} onClick={() => set(n, { color: c })} className={`h-9 w-9 rounded-full ${bg} ${x.color === c ? "ring-2 ring-foreground" : ""}`} />
                ))}
              </div>
            </div>
          ))}
          <button type="button" className={btnGhost} onClick={() => patch(i, { buttons: [...k.buttons, make("buttons").buttons[0]] })}>Ajouter un bouton</button>
        </>);
      }
      default:
        return text(k.text ?? "", (v) => patch(i, { text: v }), "Ton texte");
    }
  };

  const view = (k: Block, i: number) => {
    if (k.type === "divider") return <hr key={i} className="border-border" />;
    if (k.type === "image") return k.url ? <img key={i} src={k.url} alt="" className="w-full rounded-lg" /> : null;
    if (k.type === "buttons") return (
      <div key={i} className="flex gap-2">
        {k.buttons.map((x: Block, n: number) => (
          <span key={n} className={`flex-1 rounded-lg py-2 text-center text-white ${x.color === "red" ? "bg-red-500" : x.color === "green" ? "bg-emerald-500" : "bg-sky-500"}`}>{x.label}</span>
        ))}
      </div>
    );
    if (k.type === "list") return <ul key={i} className="list-inside list-disc">{k.items.map((x: Block, n: number) => <li key={n}>{plain(x.text)}</li>)}</ul>;
    if (k.type === "table") return <table key={i} className="w-full"><tbody>{k.rows.map((r: string[], n: number) => <tr key={n}>{r.map((c, m) => <td key={m} className="border border-border p-2">{plain(c)}</td>)}</tr>)}</tbody></table>;
    const style = k.type === "heading" ? "text-[17px] font-bold" : k.type === "quote" ? "border-l-2 border-primary pl-3" : "";
    return <p key={i} className={style}>{plain(k.text || k.title || k.caption) || `[${NAMES[k.type]}]`}</p>;
  };

  return (
    <div className="mt-3 space-y-3">
      <div className="flex gap-2 overflow-x-auto">
        {Object.entries(TEMPLATES).map(([name, build]) => (
          <button key={name} type="button" className={`${btnGhost} shrink-0`}
            onClick={() => { if (!blocks.length || window.confirm("Remplacer le contenu actuel ?")) { setBlocks(build()); setCard(name === "Carte"); } }}>{name}</button>
        ))}
      </div>
      <div className="flex gap-1 overflow-x-auto">
        {[["b", "Gras"], ["i", "Italique"], ["u", "Souligné"], ["s", "Barré"], ["mark", "Surligné"], ["tg-spoiler", "Masqué"], ["code", "Code"], ["sup", "Exposant"], ["sub", "Indice"], ["a", "Lien"]].map(([tag, name]) => (
          <button key={tag} type="button" className={`${btnGhost} shrink-0`} onClick={() => format(tag)}>{name}</button>
        ))}
      </div>
      {blocks.map((k, i) => (
        <div key={i} className="space-y-2 rounded-xl border border-border p-3">
          <div className="flex items-center gap-3 text-[13px] font-semibold">
            <span className="mr-auto">{NAMES[k.type]}</span>
            <button type="button" aria-label="Monter" disabled={!i} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></button>
            <button type="button" aria-label="Descendre" disabled={i === blocks.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></button>
            <button type="button" aria-label="Supprimer" className="text-danger" onClick={() => setBlocks(blocks.filter((_, n) => n !== i))}><Trash2 className="h-4 w-4" /></button>
          </div>
          {fields(k, i)}
        </div>
      ))}
      <select className={inputCls} value="" onChange={(e) => setBlocks([...blocks, make(e.target.value)])}>
        <option value="" disabled>Ajouter un bloc</option>
        {Object.entries(NAMES).map(([type, name]) => <option key={type} value={type}>{name}</option>)}
      </select>
      <p className="text-[12px] text-subtle">Aperçu approximatif. Le vrai rendu arrive avec « Recevoir sur Telegram ».</p>
      <div className={`space-y-2 rounded-2xl bg-surface p-3 text-[14px] ${card ? "border-l-4 border-primary" : ""}`}>
        {blocks.map(view)}
        <p className="text-[12px] text-primary">Sponsorisé via AdsKinz</p>
      </div>
      {msg && <p role="status" className="text-[13px]">{msg}</p>}
      <div className="grid gap-2">
        <button type="button" disabled={busy || !blocks.length} className={btnGhost} onClick={() => send("preview", "POST", "Envoyé sur Telegram.")}>Recevoir sur Telegram</button>
        <button type="button" disabled={busy || !blocks.length} className={btnPrimary} onClick={() => send("blocks", "PUT", "Publication enregistrée.")}>Enregistrer</button>
      </div>
    </div>
  );
}
